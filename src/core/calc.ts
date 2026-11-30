// The refining math. Pure functions: your settings and the prices you typed in, numbers out.
import type { Recipe } from './wood.ts';
import type { Settings } from './settings.ts';

export type Side = 'buy' | 'sell';
/** Prices you typed, keyed by priceKey(). */
export type Prices = Record<string, number>;
export interface Ctx { s: Settings; prices: Prices }

export interface Quote { p: number; key: string; missing?: boolean }

export const priceKey = (id: string, side: Side) => `${id}:${side}`;

/** The price you typed for one unit of an item, or missing until you type it. */
export function quote(ctx: Ctx, id: string, side: Side): Quote {
  const key = priceKey(id, side), p = ctx.prices[key];
  return p === undefined ? { p: 0, key, missing: true } : { p, key };
}

/** Per-unit economics of one recipe. */
export interface Unit {
  r: Recipe;
  raw: Quote; low: Quote | null; out: Quote;
  rawQ: number; lowQ: number;   // inputs per plank
  rrrF: number; rrrN: number;   // resource return rate with / without focus
  matGross: number;             // materials per plank before returns, buy order fees included
  fee: number;                  // station fee per plank
  sellCut: number;              // market fees as a fraction of the sale
  net: number;                  // what you receive per plank sold
  costF: number; costN: number; // cost per plank with / without focus
  focusU: number;               // focus per plank
  focusQty: number;             // planks your focus covers (0 with focus off)
  missing: boolean;
}

export function unit(ctx: Ctx, r: Recipe): Unit {
  const s = ctx.s;
  const raw = quote(ctx, r.raw, 'buy'), low = r.low ? quote(ctx, r.low, 'buy') : null, out = quote(ctx, r.out, 'sell');
  // production bonus: 18 base, +40 in Fort Sterling (wood's city), + the daily bonus, +59 with focus;
  // return rate = 1 − 1/(1 + bonus)
  const pb = 18 + (s.fortSterling ? 40 : 0) + s.daily;
  const rrr = (focus: boolean) => 1 - 1 / (1 + (pb + (focus ? 59 : 0)) / 100);
  const buyFee = s.buyMode === 'order' ? 0.025 : 0;
  const matGross = (r.rawN * raw.p + (low ? r.lowN * low.p : 0)) * (1 + buyFee);
  const fee = r.value * 0.1125 * s.fee / 100;   // nutrition = item value × 0.1125; the station charges `fee` per 100
  const sellCut = (s.premium ? 0.04 : 0.08) + (s.sellMode === 'order' ? 0.025 : 0);
  const net = out.p * (1 - sellCut);
  const rrrF = rrr(true), rrrN = rrr(false);
  const focusU = Math.max(0.01, r.focus * (1 - s.focusRed / 100));
  return {
    r, raw, low, out, rawQ: r.rawN, lowQ: r.lowN, rrrF, rrrN, matGross, fee, sellCut, net,
    costF: matGross * (1 - rrrF) + fee, costN: matGross * (1 - rrrN) + fee,
    focusU, focusQty: s.focus ? Math.floor(s.focusAvail / focusU) : 0,
    missing: !!(raw.missing || low?.missing || out.missing),
  };
}

export interface Batch { qty: number; fq: number; nq: number; invest: number; profit: number; used: number }

/** qty planks: the first ones get focus while it lasts. used = recipe sets you actually buy, since returns get refined again. */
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
