import type { Unit } from '../core/calc.ts';
import { calc, overrides, ui } from '../lib/state.svelte.ts';

/** Load a deal or buy idea into the calculator and switch to it. rawPrice: your buy order price, kept as a typed price. */
export function openInCalculator(u: Unit, qty: number, rawPrice?: number) {
  Object.assign(calc, {
    res: u.r.res, t: u.r.t, e: u.r.e, qty, refine: u.refine,
    buy: u.raw.city === u.refine ? '=' : u.raw.city,
    sell: u.out.city === u.refine ? '=' : u.out.city,
  });
  if (rawPrice) overrides[u.raw.key] = rawPrice;
  ui.tab = 'calc';
  scrollTo({ top: 0 });
}
