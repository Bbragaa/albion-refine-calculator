// The refining math. Pure functions: market + settings + your typed prices in, numbers out.
import { BONUS_CITY, RING, steps, weightOf, type Recipe } from './game.ts';
import type { Market, VolumePoint } from './market.ts';
import { DEFAULT_FEE, type Settings } from './settings.ts';

export type Side = 'buy' | 'sell';
/** Prices you typed, keyed by priceKey(); they win over the market. */
export type Overrides = Record<string, number>;
export interface Ctx { m: Market; s: Settings; ovr: Overrides }

export interface Quote {
  p: number; city: string; key: string;
  ts: number | null;            // epoch minutes the price was seen; null when you typed it
  perDay: number; avg: number;  // 7-day sales volume and average price in that city
  days?: number;                // how many of the last 7 days it traded there (unknown in older cached data)
  manual?: boolean; missing?: boolean;
  avgFallback?: boolean;        // no live order to read right now; p is the 7-day average instead
  trusted?: boolean;            // the price as read, before any batch-size adjustment, looks like the real market
  capped?: boolean;             // a sell order priced above where the item trades; p starts from the 7-day average or the top buy order
}

/**
 * Does a live price look like this market's own history? Within 3 robust standard deviations (1.4826 × the
 * 28-day MAD) of the 7-day average, never tighter than ±10%; ±30% for prices cached without a MAD. Centred on
 * the 7-day average, not the 28-day median: the median lags a market that has moved and flagged one real price
 * in five after a ±10% move (docs/STUDY.md §2).
 */
export function inLine(p: number, v?: VolumePoint): boolean {
  if (!v?.avg) return false;
  const width = v.mad === undefined ? 0.3 * v.avg : Math.max(3 * 1.4826 * v.mad, 0.1 * v.avg);
  return Math.abs(p - v.avg) <= width;
}

export const BEST = 'best';
export const priceKey = (id: string, city: string, side: Side) => `${id}@${city}:${side}`;
const none = (id: string, city: string, side: Side): Quote =>
  ({ p: 0, city, key: priceKey(id, city, side), ts: null, perDay: 0, avg: 0, missing: true });

/**
 * The price you'd pay (buy) or get (sell) for one unit in a city. `qty`, when known, is this item's own
 * physical quantity in the trade (not the recipe's batch size) — leave it out while that size isn't known yet.
 */
export function quote(ctx: Ctx, id: string, city: string, side: Side, qty?: number): Quote | null {
  const v = ctx.m.volume[id]?.[city];
  const base = { city, key: priceKey(id, city, side), perDay: v?.perDay ?? 0, avg: v?.avg ?? 0, days: v?.days };
  if (base.key in ctx.ovr) return { ...base, p: ctx.ovr[base.key], ts: null, manual: true };
  const d = ctx.m.prices[id]?.[city];
  const fromSellOrders = side === 'buy' ? ctx.s.buyMode === 'direct' : ctx.s.sellMode === 'order';
  const raw = d ? (fromSellOrders ? d.sell : d.buy) : 0;
  const rawTs = d ? (fromSellOrders ? d.sellTs : d.buyTs) : null;
  const instant = side === 'buy' ? ctx.s.buyMode === 'direct' : ctx.s.sellMode === 'direct';
  let anchor: number, trusted: boolean, avgFallback = false;
  if (raw > 0) {
    // trust is a property of the price you read, decided before sizing: an adjusted price must not vouch for itself.
    // "safe" never anchors on a single order that's out of line with the item's history.
    trusted = inLine(raw, v);
    anchor = ctx.s.basis === 'safe' && !trusted ? (base.avg || raw) : raw;
  } else if (!instant && base.avg > 0) {
    // no live order right now (common for buy orders): when you place your own order, the 7-day average is a
    // fair guess at where it fills; an instant trade has nothing to trade against
    anchor = base.avg; trusted = base.perDay > 0; avgFallback = true;
  } else return null;
  // a sell order fills where the item actually trades, not at the lowest ask: a thin top of the book can sit far
  // above the trades and still pass inLine() on a volatile item, so never start a sell order above the 7-day
  // average (the anchor with the least bias after a move, docs/STUDY.md §1). But never below the top buy order
  // either (when it's in line): you could sell to it right now
  const bid = d?.buy && inLine(d.buy, v) ? d.buy : 0;
  const cap = side === 'sell' && !instant ? Math.max(base.avg, bid) : 0;
  const capped = cap > 0 && anchor > cap;
  if (capped) anchor = cap;
  const impact = marketImpact(qty, base.perDay, v?.sigma);
  const p = anchor * (side === 'buy' ? 1 + impact : 1 - impact);
  const ts = !avgFallback && anchor === raw && impact === 0 ? rawTs : null;   // "this exact number was seen live at this time"
  return { ...base, p, ts, trusted, ...(avgFallback ? { avgFallback } : {}), ...(capped ? { capped } : {}) };
}

export const DEFAULT_SIGMA = 0.06;   // median daily volatility on the Americas market; used when an item has no history yet
export const MAX_IMPACT = 0.5;

/**
 * How far a batch moves the price against you, as a fraction: square-root law, σ × √(qty / daily volume).
 * The first units are cheap, each further block costs a bit more; a day's volume costs about one day's
 * volatility. With no trades this week there's nothing to absorb a batch, so it gets the cap.
 */
export function marketImpact(qty: number | undefined, perDay: number, sigma?: number): number {
  if (!qty || qty <= 0) return 0;
  if (perDay <= 0) return MAX_IMPACT;
  return Math.min((sigma || DEFAULT_SIGMA) * Math.sqrt(qty / perDay), MAX_IMPACT);
}

/** Like quote(), but never null, and city BEST picks the best price on the safe ring. */
export function pick(ctx: Ctx, id: string, city: string, side: Side, qty?: number): Quote {
  if (city !== BEST) return quote(ctx, id, city, side, qty) ?? none(id, city, side);
  let best: Quote | null = null;
  for (const c of RING) {
    const q = quote(ctx, id, c, side, qty);
    if (q && (!best || (side === 'buy' ? q.p < best.p : q.p > best.p))) best = q;
  }
  return best ?? none(id, RING[0], side);
}

/** Trades on most days: at least 5 of the last 7. Unknown (older cached data) counts as steady. */
export const MIN_DAYS = 5;
export const steady = (q: Quote) => !!q.manual || (q.days ?? MIN_DAYS) >= MIN_DAYS;

/** A price you typed, or one that looked like the real market when it was read (see quote()). */
export const trustworthy = (q: Quote) => !!q.manual || !!q.trusted;

/** Per-unit economics of one recipe. */
export interface Unit {
  r: Recipe; refine: string;
  raw: Quote; low: Quote | null; out: Quote;
  rawQ: number; lowQ: number;   // inputs per output unit
  rrrF: number; rrrN: number;   // resource return rate with / without focus
  matGross: number;             // materials per unit before returns, buy order fees included
  fee: number;                  // station fee per unit
  sellCut: number;              // market fees as a fraction of the sale
  net: number;                  // what you receive per unit sold
  costF: number; costN: number; // cost per unit with / without focus
  focusU: number;               // focus per unit
  focusQty: number;             // units your focus covers (0 with focus off)
  missing: boolean;
}

export function economics(ctx: Ctx, r: Recipe, refine: string, raw: Quote, low: Quote | null, out: Quote, rawFee: number, lowFee: number): Unit {
  const s = ctx.s;
  // production bonus: 18 base, +40 in the resource's city, +59 with focus, + the daily bonus; return rate = 1 − 1/(1 + bonus)
  const pb = 18 + (BONUS_CITY[r.res] === refine ? 40 : 0) + (s.dailyRes === r.res ? s.daily : 0);
  const rrr = (focus: boolean) => 1 - 1 / (1 + (pb + (focus ? 59 : 0)) / 100);
  const rawQ = r.rawN / r.amount, lowQ = r.lowN / r.amount;
  const matGross = rawQ * raw.p * (1 + rawFee) + (low ? lowQ * low.p * (1 + lowFee) : 0);
  const fee = r.value * 0.1125 * (s.fees[refine] ?? DEFAULT_FEE) / 100;   // nutrition = item value × 0.1125
  const sellCut = (s.premium ? 0.04 : 0.08) + (s.sellMode === 'order' ? 0.025 : 0);
  const net = out.p * (1 - sellCut);
  const rrrF = rrr(true), rrrN = rrr(false);
  const focusU = Math.max(0.01, (r.focus / r.amount) * (1 - s.focusRed / 100));
  return {
    r, refine, raw, low, out, rawQ, lowQ, rrrF, rrrN, matGross, fee, sellCut, net,
    costF: matGross * (1 - rrrF) + fee, costN: matGross * (1 - rrrN) + fee,
    focusU, focusQty: s.focus ? Math.floor(s.focusAvail / focusU) : 0,
    missing: !!(raw.missing || low?.missing || out.missing),
  };
}

/**
 * Per-unit economics with prices from the market (or your overrides). Without `qty`, every price is
 * quoted with no batch-size adjustment. With it, a first pass sizes the batch (RRR and focus don't
 * depend on price), then raw/low/out are re-quoted at the batch's actual physical size.
 */
export function unit(ctx: Ctx, r: Recipe, refine: string, buyCity: string, sellCity: string, qty?: number): Unit {
  const fee = ctx.s.buyMode === 'order' ? 0.025 : 0;
  const seed = economics(ctx, r, refine,
    pick(ctx, r.raw, buyCity, 'buy'), r.low ? pick(ctx, r.low, buyCity, 'buy') : null, pick(ctx, r.out, sellCity, 'sell'), fee, fee);
  if (qty === undefined) return seed;
  const used = batch(seed, qty).used;
  return economics(ctx, r, refine,
    pick(ctx, r.raw, buyCity, 'buy', used * seed.rawQ),
    r.low ? pick(ctx, r.low, buyCity, 'buy', used * seed.lowQ) : null,
    pick(ctx, r.out, sellCity, 'sell', qty), fee, fee);
}

export interface Batch { qty: number; fq: number; nq: number; invest: number; profit: number; used: number }

/** qty units: the first ones get focus while it lasts. used = recipe sets you actually buy, since returns get refined again. */
export function batch(u: Unit, qty: number): Batch {
  const fq = Math.min(qty, u.focusQty), nq = qty - fq;
  const invest = fq * u.costF + nq * u.costN;
  return { qty, fq, nq, invest, profit: qty * u.net - invest, used: fq * (1 - u.rrrF) + nq * (1 - u.rrrN) };
}

/** Most units the budget pays for, spending focus on the first ones. */
export const affordable = (u: Unit, budget: number) => budget <= u.focusQty * u.costF
  ? Math.floor(budget / u.costF)
  : u.focusQty + Math.floor((budget - u.focusQty * u.costF) / u.costN);

/** Lowest sell price that doesn't lose money. */
export const breakEven = (cost: number, sellCut: number) => Math.ceil(cost / (1 - sellCut));

/** Queue rounds: queue everything, refine the returns again, until less than one set is left. */
export function rounds(b: Batch) {
  const keep = b.qty ? b.used / b.qty : 1;
  return b.used >= 1 && keep < 1 ? Math.max(1, Math.ceil(Math.log(b.used) / Math.log(1 / (1 - keep)))) : 1;
}

/** kg free per trip. */
export const capacity = (s: Settings) => s.maxLoad * (s.pie ? 1.3 : 1) * (s.over ? 1.3 : 1) - s.gearKg;

export interface Haul {
  nRaw: number; nLow: number; inKg: number; outKg: number; cap: number;
  buyFar: boolean; sellFar: boolean; sIn: number; sOut: number; safe: boolean;
  tIn: number; tOut: number; trips: number; hours: number;
  sets: number;      // recipe sets that fit in one trip
  pies: number; pieCost: number; longLeg: boolean; backpack: boolean;
  tpCost: number;    // silver spent Travel-Plannering back empty; 0 unless settings.tpBack
}

/** Same haul, but with `over` forced one way or the other — lets the UI compare both load strategies. */
export const haulWith = (ctx: Ctx, u: Unit, b: Batch, over: boolean): Haul => haul({ ...ctx, s: { ...ctx.s, over } }, u, b);

export function haul(ctx: Ctx, u: Unit, b: Batch): Haul {
  const s = ctx.s, r = u.r;
  const rawKg = weightOf(r.raw) * ((s.backpacks[r.res] ?? 0) >= r.t ? 0.7 : 1);   // harvester backpack: raw 30% lighter
  const lowKg = r.low ? weightOf(r.low) : 0;
  const nRaw = Math.ceil(b.used * u.rawQ), nLow = Math.ceil(b.used * u.lowQ);
  const inKg = nRaw * rawKg + nLow * lowKg, outKg = b.qty * weightOf(r.out), cap = capacity(s);
  const buyFar = u.raw.city !== u.refine || (!!u.low && u.low.city !== u.refine), sellFar = u.out.city !== u.refine;
  const sRaw = steps(u.raw.city, u.refine), sLow = u.low ? steps(u.low.city, u.refine) : 0, sOutN = steps(u.refine, u.out.city);
  const safe = sRaw !== null && sLow !== null && sOutN !== null;
  const sIn = Math.max(sRaw ?? 0, sLow ?? 0), sOut = sOutN ?? 0;
  const tripsFor = (kg: number) => cap > 0 ? Math.ceil(kg / cap) : 1;   // max load not set yet: assume one trip per leg
  const tIn = buyFar ? tripsFor(inKg) : 0, tOut = sellFar ? tripsFor(outKg) : 0;
  const loadedStepMin = s.stepMin * (s.over ? 1.25 : 1);   // 80% speed while overloaded, only on the loaded leg
  // a Pork Pie lasts 30 min: each loaded leg needs ceil((leg + 5 min to load up) / 30) of them
  const legMin = (far: boolean, n: number) => far && safe ? n * loadedStepMin : 0;
  const pieLeg = (m: number) => m ? Math.ceil((m + 5) / 30) : 0;
  const pies = s.pie && safe ? tIn * pieLeg(legMin(buyFar, sIn)) + tOut * pieLeg(legMin(sellFar, sOut)) : 0;
  // Travel Planner back: the loaded leg still takes the walk, but the empty return is instant and costs silver instead
  const returnMin = s.tpBack ? 0 : s.stepMin;
  return {
    nRaw, nLow, inKg, outKg, cap, buyFar, sellFar, sIn, sOut, safe, tIn, tOut, trips: tIn + tOut,
    hours: safe ? (tIn * sIn + tOut * sOut) * (loadedStepMin + returnMin) / 60 : NaN,
    sets: cap > 0 ? Math.floor(cap / (u.rawQ * rawKg + u.lowQ * lowKg)) : 0,
    pies, pieCost: pies * s.pieCost,
    longLeg: s.pie && Math.max(legMin(buyFar, sIn), legMin(sellFar, sOut)) + 5 > 30,
    backpack: rawKg < weightOf(r.raw),
    tpCost: s.tpBack && safe ? (tIn + tOut) * s.tpCost : 0,
  };
}
