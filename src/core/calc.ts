// The refining math. Pure functions: settings + the prices you typed, numbers out.
import { BONUS_CITY, type Recipe } from './game.ts';
import { DEFAULT_FEE, type Settings } from './settings.ts';

export type Side = 'buy' | 'sell';
/** Prices you typed, keyed by priceKey(). */
export type Prices = Record<string, number>;
export interface Ctx { s: Settings; prices: Prices }

export interface Quote { p: number; city: string; key: string; missing?: boolean }

export const BEST = 'best';
export const priceKey = (id: string, city: string, side: Side) => `${id}@${city}:${side}`;

/** The price you typed for one unit of an item in a city, or missing until you type it. */
export function quote(ctx: Ctx, id: string, city: string, side: Side): Quote {
  const key = priceKey(id, city, side), p = ctx.prices[key];
  return p === undefined ? { p: 0, city, key, missing: true } : { p, city, key };
}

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

/** Per-unit economics with the prices you typed. */
export function unit(ctx: Ctx, r: Recipe, refine: string, buyCity: string, sellCity: string): Unit {
  const fee = ctx.s.buyMode === 'order' ? 0.025 : 0;
  return economics(ctx, r, refine,
    quote(ctx, r.raw, buyCity, 'buy'), r.low ? quote(ctx, r.low, buyCity, 'buy') : null, quote(ctx, r.out, sellCity, 'sell'), fee, fee);
}

export interface Batch { qty: number; fq: number; nq: number; invest: number; profit: number; used: number }

/** qty units: the first ones get focus while it lasts. used = recipe sets you actually buy, since returns get refined again. */
export function batch(u: Unit, qty: number): Batch {
  const fq = Math.min(qty, u.focusQty), nq = qty - fq;
  const invest = fq * u.costF + nq * u.costN;
  return { qty, fq, nq, invest, profit: qty * u.net - invest, used: fq * (1 - u.rrrF) + nq * (1 - u.rrrN) };
}

/** Lowest sell price that doesn't lose money. */
export const breakEven = (cost: number, sellCut: number) => Math.ceil(cost / (1 - sellCut));

/** Queue rounds: queue everything, refine the returns again, until less than one set is left. */
export function rounds(b: Batch) {
  const keep = b.qty ? b.used / b.qty : 1;
  return b.used >= 1 && keep < 1 ? Math.max(1, Math.ceil(Math.log(b.used) / Math.log(1 / (1 - keep)))) : 1;
}
