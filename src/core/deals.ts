// Rankings built on calc.ts: the best deals across the map, and what to buy in the city you're standing in.
import { BONUS_CITY, RECIPES, RING, weightOf } from './game.ts';
import {
  affordable, batch, capacity, economics, haul, priceKey, quote, trustworthy, unit,
  type Batch, type Ctx, type Haul, type Quote, type Unit,
} from './calc.ts';

export const OVERHEAD_H = 0.25;   // ponytail: flat 15 min to buy, refine and sell; make it a setting if it ever matters

export interface Deal { u: Unit; b: Batch; h: Haul; profit: number; invest: number; perHour: number }

/** Every recipe, refined in its bonus city, tried with every buy city × sell city on the safe ring; each recipe keeps its best route. */
export function bestDeals(ctx: Ctx, sortBy: 'profit' | 'hour', limit = 3): Deal[] {
  const score = (d: Deal) => sortBy === 'profit' ? d.profit : d.perHour;
  const deals: Deal[] = [];
  for (const r of RECIPES) {
    let top: Deal | null = null;
    for (const bc of RING) for (const sc of RING) {
      const seed = unit(ctx, r, BONUS_CITY[r.res], bc, sc);   // worst case, just to size the batch
      if (seed.missing || seed.costN <= 0) continue;
      // ponytail: stop at one day of market volume; the API has no order book depth to do better
      const qty = Math.min(affordable(seed, ctx.s.budget), seed.out.perDay);
      if (qty <= 0) continue;
      const u = unit(ctx, r, BONUS_CITY[r.res], bc, sc, qty);   // re-quote at the real batch size
      if (u.missing || u.costN <= 0 || ![u.raw, u.low, u.out].every(q => !q || trustworthy(q))) continue;
      const b = batch(u, qty), h = haul(ctx, u, b);
      if (isNaN(h.hours)) continue;   // route leaves the safe ring
      const profit = b.profit - h.pieCost - h.tpCost;
      if (profit <= 0) continue;
      const d = { u, b, h, profit, invest: b.invest + h.pieCost + h.tpCost, perHour: profit / (OVERHEAD_H + h.hours) };
      if (!top || score(d) > score(top)) top = d;
    }
    if (top) deals.push(top);
  }
  return deals.sort((a, b) => score(b) - score(a)).slice(0, limit);
}

export interface BuyIdea {
  u: Unit; b: Batch; h: Haul;
  order: number;      // buy order price to place for the raw material
  maxPrice: number;   // highest raw price that still keeps your minimum margin
  fillHours: number;  // rough time to fill, from what this city trades per day
  profit: number; invest: number; perTrip: number;
}

/**
 * What to buy (with buy orders) in the city you're in: raw material here, lower tier here or in the refining city,
 * refine in the bonus city, sell wherever pays best on the safe ring. Sized to one load home, a day of fills here,
 * and a day of sales at the destination. Ranked by profit per trip.
 */
export function buyHere(ctx: Ctx, here: string, limit = 10): BuyIdea[] {
  const s = ctx.s, lowFee = s.buyMode === 'order' ? 0.025 : 0, cap = capacity(s);
  const ideas: BuyIdea[] = [];
  for (const r of RECIPES) {
    const refine = BONUS_CITY[r.res];
    const vol = ctx.m.volume[r.raw]?.[here], top = ctx.m.prices[r.raw]?.[here];
    if (!vol?.perDay) continue;   // nobody trades it here: an order would sit forever
    let low: Quote | null = null;
    if (r.low) {
      const lowId = r.low;
      low = [here, refine].map(c => quote(ctx, lowId, c, 'buy')).filter((q): q is Quote => !!q && trustworthy(q))
        .sort((a, b) => a.p - b.p)[0] ?? null;
      if (!low) continue;
    }
    // top of the queue, unless the best order is stale or far below what actually trades
    const topOk = !!top?.buy && top.buy >= vol.avg * 0.5 && Date.now() / 60000 - top.buyTs < 1440;
    const wanted = topOk ? top!.buy + 1 : vol.avg;
    let best: BuyIdea | null = null;
    for (const sell of RING) {
      const out = quote(ctx, r.out, sell, 'sell');
      if (!out || !trustworthy(out) || !out.perDay) continue;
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
      let qty = Math.min(affordable(u, s.budget), Math.floor(vol.perDay / (u.rawQ * keep)), out.perDay);
      if (here !== refine && cap > 0) qty = Math.min(qty, Math.floor(cap / loadPerUnit));
      if (qty <= 0) continue;
      // re-quote low/out at the real physical size now that qty is known — the buy order price itself
      // (rawAt(order)) is one you set yourself, never read from the market, so it's never re-quoted
      const used = batch(u, qty).used;
      const finalLow = r.low ? (quote(ctx, r.low, low!.city, 'buy', used * u.lowQ) ?? low) : null;
      const finalOut = quote(ctx, r.out, out.city, 'sell', qty) ?? out;
      const finalU = economics(ctx, r, refine, rawAt(order), finalLow, finalOut, 0.025, lowFee);
      const b = batch(finalU, qty), h = haul(ctx, finalU, b);
      if (isNaN(h.hours)) continue;
      const profit = b.profit - h.pieCost - h.tpCost;
      if (profit <= 0) continue;
      const idea: BuyIdea = {
        u: finalU, b, h, order, maxPrice, fillHours: (h.nRaw / vol.perDay) * 24,
        profit, invest: b.invest + h.pieCost + h.tpCost, perTrip: profit / Math.max(1, h.trips),
      };
      if (!best || idea.perTrip > best.perTrip) best = idea;
    }
    if (best) ideas.push(best);
  }
  return ideas.sort((a, b) => b.perTrip - a.perTrip).slice(0, limit);
}
