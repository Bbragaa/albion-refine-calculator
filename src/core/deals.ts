// Rankings built on calc.ts: the best deals across the map, and what to buy in the city you're standing in.
import { BONUS_CITY, RECIPES, RING, weightOf } from './game.ts';
import {
  MIN_DAYS, affordable, batch, capacity, economics, haul, priceKey, quote, steady, trustworthy, unit,
  type Batch, type Ctx, type Haul, type Quote, type Unit,
} from './calc.ts';

export const OVERHEAD_H = 0.25;   // ponytail: flat 15 min to buy, refine and sell; make it a setting if it ever matters

export interface Timing {
  buyDays: number;    // waiting for buy orders to fill (0 when buying instantly)
  sellDays: number;   // selling at your share of daily volume
  days: number;       // the whole cycle: fill, haul, refine, sell
  perDay: number;     // profit per silver you have per day of the cycle (at least a day): your silver's daily return
}

/** How long a batch ties your silver up, if you can take `share`% of each market's daily trading. */
export function timing(ctx: Ctx, u: Unit, b: Batch, h: Haul, invest: number, profit: number): Timing {
  const share = Math.max(ctx.s.share, 1) / 100;
  const days = (units: number, perDay: number) => units <= 0 ? 0 : perDay > 0 ? units / (share * perDay) : Infinity;
  const buyDays = ctx.s.buyMode === 'order' ? Math.max(days(h.nRaw, u.raw.perDay), days(h.nLow, u.low?.perDay ?? 0)) : 0;
  const sellDays = days(b.qty, u.out.perDay);
  const total = buyDays + sellDays + (OVERHEAD_H + h.hours) / 24;
  // over all the silver you have (what a deal leaves idle earns nothing) and at least one day (you don't redeploy
  // capital every few minutes): otherwise a tiny deal that cycles in 15 minutes "returns" 1,000% a day
  const capital = Math.max(invest, ctx.s.budget);
  return { buyDays, sellDays, days: total, perDay: capital > 0 && isFinite(total) ? profit / capital / Math.max(total, 1) : 0 };
}

/** Most units your share of a market trades within the days you're willing to wait. */
export const sellable = (ctx: Ctx, perDay: number) => Math.floor(Math.max(ctx.s.share, 1) / 100 * perDay * Math.max(ctx.s.maxDays, 0));

/**
 * The batch `at(qty)` builds, shrunk until it costs no more than your budget. affordable() leaves out Pork Pies and
 * Travel Planners, so the real batch can cost a bit more than you have; shrinking in proportion fits it in a step
 * or two (those costs only fall with fewer trips).
 */
export function withinBudget<T extends { invest: number }>(budget: number, qty: number, at: (qty: number) => T | null): T | null {
  for (let i = 0; i < 5 && qty > 0; i++) {
    const d = at(qty);
    if (!d || d.invest <= budget) return d;
    qty = Math.floor(qty * budget / d.invest);
  }
  return null;
}

export type DealSort = 'profit' | 'hour' | 'day';
export interface Deal { u: Unit; b: Batch; h: Haul; profit: number; invest: number; perHour: number; time: Timing }

/** Every recipe, refined in its bonus city, tried with every buy city × sell city on the safe ring; each recipe keeps its best route. */
export function bestDeals(ctx: Ctx, sortBy: DealSort, limit = 3): Deal[] {
  const score = (d: Deal) => sortBy === 'profit' ? d.profit : sortBy === 'hour' ? d.perHour : d.time.perDay;
  const deals: Deal[] = [];
  for (const r of RECIPES) {
    let top: Deal | null = null;
    for (const bc of RING) for (const sc of RING) {
      const u = unit(ctx, r, BONUS_CITY[r.res], bc, sc);
      if (u.missing || u.costN <= 0 || ![u.raw, u.low, u.out].every(q => !q || trustworthy(q))) continue;
      // you need buyers on most days to sell, and sellers on most days if you wait for buy orders to fill
      const waitsOnFills = ctx.s.buyMode === 'order';
      if (!steady(u.out) || (waitsOnFills && ![u.raw, u.low].every(q => !q || steady(q)))) continue;
      // as big as your budget allows, but no bigger than what your share of the market sells in the days you'll wait
      const qmax = Math.min(affordable(u, ctx.s.budget), sellable(ctx, u.out.perDay));
      const route = withinBudget(ctx.s.budget, qmax, (qty): Deal | null => {
        const b = batch(u, qty), h = haul(ctx, u, b);
        if (isNaN(h.hours)) return null;   // route leaves the safe ring
        const profit = b.profit - h.pieCost - h.tpCost, invest = b.invest + h.pieCost + h.tpCost;
        return { u, b, h, profit, invest, perHour: profit / (OVERHEAD_H + h.hours), time: timing(ctx, u, b, h, invest, profit) };
      });
      if (route && route.profit > 0 && (!top || score(route) > score(top))) top = route;
    }
    if (top) deals.push(top);
  }
  return deals.sort((a, b) => score(b) - score(a)).slice(0, limit);
}

export interface BuyIdea {
  u: Unit; b: Batch; h: Haul;
  order: number;      // buy order price to place for the raw material
  maxPrice: number;   // highest raw price that still keeps your minimum margin
  fillHours: number;  // rough time to fill, at your share of what this city trades per day
  profit: number; invest: number; perTrip: number; time: Timing;
}

/**
 * What to buy (with buy orders) in the city you're in: raw material here, lower tier here or in the refining city,
 * refine in the bonus city, sell wherever pays best on the safe ring. Sized to your budget, one load home, and what
 * your share of the market fills here and sells at the destination in the days you wait. Ranked by profit per trip.
 */
export function buyHere(ctx: Ctx, here: string, limit = 10): BuyIdea[] {
  const s = ctx.s, lowFee = s.buyMode === 'order' ? 0.025 : 0, cap = capacity(s);
  const ideas: BuyIdea[] = [];
  for (const r of RECIPES) {
    const refine = BONUS_CITY[r.res];
    const vol = ctx.m.volume[r.raw]?.[here], top = ctx.m.prices[r.raw]?.[here];
    if (!vol?.perDay || (vol.days ?? MIN_DAYS) < MIN_DAYS) continue;   // not traded here on most days: an order would sit
    let low: Quote | null = null;
    if (r.low) {
      const lowId = r.low;
      low = [here, refine].map(c => quote(ctx, lowId, c, 'buy')).filter((q): q is Quote => !!q && trustworthy(q) && steady(q))
        .sort((a, b) => a.p - b.p)[0] ?? null;
      if (!low) continue;
    }
    // top of the queue, unless the best order is stale or far below what actually trades
    const topOk = !!top?.buy && top.buy >= vol.avg * 0.5 && Date.now() / 60000 - top.buyTs < 1440;
    const wanted = topOk ? top!.buy + 1 : vol.avg;
    let best: BuyIdea | null = null;
    for (const sell of RING) {
      const out = quote(ctx, r.out, sell, 'sell');
      if (!out || !trustworthy(out) || !steady(out) || !out.perDay) continue;
      const rawAt = (p: number): Quote => ({ p, city: here, key: priceKey(r.raw, here, 'buy'), ts: null, perDay: vol.perDay, avg: vol.avg });
      const probe = economics(ctx, r, refine, rawAt(0), low, out, 0.025, lowFee);
      const keep = 1 - probe.rrrN;   // returns without focus, so focus is a bonus on top
      const maxPrice = (probe.net * (1 - s.minMargin / 100) - probe.fee - (low ? probe.lowQ * low.p * (1 + lowFee) * keep : 0))
        / (probe.rawQ * 1.025 * keep);
      if (wanted > maxPrice) continue;   // the queue is already above your limit: the order would never fill
      const order = Math.floor(wanted);
      if (order <= 0) continue;
      const u = economics(ctx, r, refine, rawAt(order), low, out, 0.025, lowFee);
      const rawKg = weightOf(r.raw) * ((s.backpacks[r.res] ?? 0) >= r.t ? 0.7 : 1);
      const loadPerUnit = keep * (u.rawQ * rawKg + (r.low && low?.city === here ? u.lowQ * weightOf(r.low) : 0));
      let qty = Math.min(affordable(u, s.budget), Math.floor(sellable(ctx, vol.perDay) / (u.rawQ * keep)), sellable(ctx, out.perDay));
      if (here !== refine && cap > 0) qty = Math.min(qty, Math.floor(cap / loadPerUnit));
      const idea = withinBudget(s.budget, qty, (qty): BuyIdea | null => {
        const b = batch(u, qty), h = haul(ctx, u, b);
        if (isNaN(h.hours)) return null;
        const profit = b.profit - h.pieCost - h.tpCost, invest = b.invest + h.pieCost + h.tpCost;
        return {
          u, b, h, order, maxPrice, fillHours: (h.nRaw / (Math.max(s.share, 1) / 100 * vol.perDay)) * 24,
          profit, invest, perTrip: profit / Math.max(1, h.trips), time: timing(ctx, u, b, h, invest, profit),
        };
      });
      if (idea && idea.profit > 0 && (!best || idea.perTrip > best.perTrip)) best = idea;
    }
    if (best) ideas.push(best);
  }
  return ideas.sort((a, b) => b.perTrip - a.perTrip).slice(0, limit);
}
