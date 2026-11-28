import { describe, expect, it } from 'vitest';
import { findRecipe, steps } from '../src/core/game.ts';
import { MAX_IMPACT, batch, breakEven, haul, haulWith, inLine, marketImpact, quote, trustworthy, unit, type Ctx } from '../src/core/calc.ts';
import { bestDeals, buyHere } from '../src/core/deals.ts';
import { emptyMarket, mergeHistory, type Market, type PricePoint } from '../src/core/market.ts';
import { DEFAULT_SETTINGS, type Settings } from '../src/core/settings.ts';

const now = Math.round(Date.now() / 60000);
const pp = (sell: number, buy = 0): PricePoint => ({ sell, sellTs: now, buy, buyTs: now });
function ctx(prices: Record<string, Record<string, PricePoint>>, s: Partial<Settings> = {}, volume: Market['volume'] = {}): Ctx {
  return { m: { ...emptyMarket(), prices, volume }, s: { ...DEFAULT_SETTINGS, ...s }, ovr: {} };
}

describe('worked example from the Albion Online Grind refining guide', () => {
  // 100 Steel Bars in Thetford, usage fee 960, Iron Ore 150, Bronze Bar 100, sold at 250 with a premium sell order
  const c = ctx(
    { T4_ORE: { Thetford: pp(150) }, T3_METALBAR: { Thetford: pp(100) }, T4_METALBAR: { Thetford: pp(250) } },
    { fees: { Thetford: 960 }, daily: 0 },
  );
  const u = unit(c, findRecipe('ore', 4, 0)!, 'Thetford', 'Thetford', 'Thetford');

  it('matches the return rates', () => {
    expect(u.rrrN).toBeCloseTo(0.3671, 4);
    expect(u.rrrF).toBeCloseTo(0.5392, 4);
  });
  it('charges 1,728 silver of station fee for 100 bars', () => expect(u.fee * 100).toBeCloseTo(1728, 6));
  it('loses 3,669 without focus and makes 3,215 with it', () => {
    expect((u.net - u.costN) * 100).toBeCloseTo(-3669, 0);
    expect((u.net - u.costF) * 100).toBeCloseTo(3214, 0);
  });
  it('breaks even at 290 without focus and 216 with it', () => {
    expect(breakEven(u.costN, u.sellCut)).toBe(290);
    expect(breakEven(u.costF, u.sellCut)).toBe(216);
  });
});

describe('enchanted stone', () => {
  it('makes 4 plain blocks per craft at .2, so a quarter of the raw and focus per block', () => {
    const c = ctx({ 'T4_ROCK_LEVEL2@2': { Bridgewatch: pp(10) } });
    const r = findRecipe('rock', 4, 2)!;
    const u = unit(c, r, 'Bridgewatch', 'Bridgewatch', 'Bridgewatch');
    expect(r.out).toBe('T4_STONEBLOCK');
    expect(u.rawQ).toBe(0.5);
    expect(u.lowQ).toBe(1);
    expect(u.focusU).toBe(13.5);
  });
});

describe('hauling', () => {
  it('measures the safe ring', () => {
    expect(steps('Martlock', 'Bridgewatch')).toBe(1);
    expect(steps('Martlock', 'Lymhurst')).toBe(2);
    expect(steps('Fort Sterling', 'Thetford')).toBe(1);
    expect(steps('Caerleon', 'Lymhurst')).toBeNull();
  });
  it('needs two Pork Pies for a 30-minute loaded leg', () => {
    const c = ctx(
      { T3_FIBER: { Martlock: pp(77) }, T2_CLOTH: { Martlock: pp(10) }, T3_CLOTH: { Lymhurst: pp(160) } },
      { maxLoad: 4041, pie: true, stepMin: 15 },
    );
    const u = unit(c, findRecipe('fiber', 3, 0)!, 'Lymhurst', 'Martlock', 'Lymhurst');
    const h = haul(c, u, batch(u, 1000));
    expect(h.sIn).toBe(2);
    expect(h.tIn).toBe(1);
    expect(h.pies).toBe(2);
    expect(h.longLeg).toBe(true);
  });
  it('trades fewer trips for a slower loaded leg when overloaded', () => {
    const c = ctx(
      { T3_FIBER: { Martlock: pp(77) }, T2_CLOTH: { Martlock: pp(10) }, T3_CLOTH: { Lymhurst: pp(160) } },
      { maxLoad: 4041, pie: false, stepMin: 15 },
    );
    const u = unit(c, findRecipe('fiber', 3, 0)!, 'Lymhurst', 'Martlock', 'Lymhurst');
    const b = batch(u, 1000);
    const normal = haulWith(c, u, b, false), over = haulWith(c, u, b, true);
    expect(over.cap).toBeGreaterThan(normal.cap);
    expect(over.tIn).toBeLessThanOrEqual(normal.tIn);
    expect(over.hours).toBeGreaterThan(normal.hours);   // same trip count here, but the loaded leg is slower
  });
  it('trades the walk back for a Travel Planner trip when tpBack is on', () => {
    const c = ctx(
      { T3_FIBER: { Martlock: pp(77) }, T2_CLOTH: { Martlock: pp(10) }, T3_CLOTH: { Lymhurst: pp(160) } },
      { maxLoad: 4041, pie: false, stepMin: 15, tpBack: true, tpCost: 50_000 },
    );
    const u = unit(c, findRecipe('fiber', 3, 0)!, 'Lymhurst', 'Martlock', 'Lymhurst');
    const h = haul(c, u, batch(u, 1000));
    expect(h.tIn).toBe(1);
    expect(h.tpCost).toBe(h.tIn * 50_000);               // one teleport back for the one loaded leg in
    expect(h.hours).toBeCloseTo(h.tIn * h.sIn * 15 / 60, 6);   // loaded one way only, no walk back
  });
});

describe('price falls back to the 7-day average', () => {
  const noOrders = (s: Partial<Settings>) => ctx(
    { T3_METALBAR: { Thetford: pp(0, 0) } },
    s,
    { T3_METALBAR: { Thetford: { perDay: 500, avg: 245 } } },
  );
  it('uses the average when you place your own order and nobody else has one', () => {
    const q = quote(noOrders({ buyMode: 'order' }), 'T3_METALBAR', 'Thetford', 'buy');
    expect(q?.p).toBe(245);
    expect(q?.avgFallback).toBe(true);
    expect(q?.missing).toBeUndefined();
  });
  it('has no price for an instant trade when the other side has no orders', () => {
    expect(quote(noOrders({ buyMode: 'direct' }), 'T3_METALBAR', 'Thetford', 'buy')).toBeNull();
    expect(quote(noOrders({ sellMode: 'direct' }), 'T3_METALBAR', 'Thetford', 'sell')).toBeNull();
  });
  it('still reports missing when there is no price and no average either', () => {
    expect(quote(ctx({}), 'T3_METALBAR', 'Thetford', 'buy')).toBeNull();
  });
});

describe('big-batch pricing: impact always goes against you', () => {
  // default buyMode is 'direct', so a 'buy' quote reads the sell-order price (pp's first argument);
  // no sigma in these volume points, so DEFAULT_SIGMA (6% a day) applies
  const marketOf = (live: number, avg: number, perDay: number) => ctx(
    { T4_ORE: { Thetford: pp(live) } },
    {},
    { T4_ORE: { Thetford: { perDay, avg } } },
  );

  it('barely moves a small batch, live or safe', () => {
    const c = marketOf(105, 100, 10000);   // in line with its average: trusted
    expect(quote({ ...c, s: { ...c.s, basis: 'live' } }, 'T4_ORE', 'Thetford', 'buy', 10)?.p).toBeCloseTo(105, 0);
    expect(quote({ ...c, s: { ...c.s, basis: 'safe' } }, 'T4_ORE', 'Thetford', 'buy', 10)?.p).toBeCloseTo(105, 0);
  });

  it('live trusts an outlier price for a small batch; safe swaps it for the history', () => {
    const c = marketOf(50, 100, 10000);   // 50% off: not trusted
    expect(quote({ ...c, s: { ...c.s, basis: 'live' } }, 'T4_ORE', 'Thetford', 'buy', 10)?.p).toBeCloseTo(50, 0);
    expect(quote({ ...c, s: { ...c.s, basis: 'safe' } }, 'T4_ORE', 'Thetford', 'buy', 10)?.p).toBeCloseTo(100, 0);
  });

  it('buying a full day of volume costs about one daily volatility more, and 4× that size twice as much', () => {
    const c = marketOf(100, 100, 1000);
    expect(quote(c, 'T4_ORE', 'Thetford', 'buy', 1000)?.p).toBeCloseTo(106, 6);
    expect(quote(c, 'T4_ORE', 'Thetford', 'buy', 4000)?.p).toBeCloseTo(112, 6);
  });

  it('selling more lowers the price, never raises it, even when the average is higher', () => {
    const c = marketOf(100, 200, 1000);   // the old blend toward the average would have priced this at 150
    expect(quote(c, 'T4_ORE', 'Thetford', 'sell', 1000)?.p).toBeCloseTo(94, 6);
    expect(quote(c, 'T4_ORE', 'Thetford', 'buy', 1000)?.p).toBeCloseTo(106, 6);
  });

  it('keeps an outlier untrusted however big the batch', () => {
    const c = marketOf(50, 100, 1000);
    const q = quote({ ...c, s: { ...c.s, basis: 'live' } }, 'T4_ORE', 'Thetford', 'buy', 1000);
    expect(q?.p).toBeCloseTo(53, 6);
    expect(trustworthy(q!)).toBe(false);
  });

  it('applies no size adjustment when qty is not given yet', () => {
    const c = marketOf(100, 200, 1000);
    expect(quote(c, 'T4_ORE', 'Thetford', 'buy')?.p).toBeCloseTo(100, 6);
  });

  it('caps the impact, and gives the cap to a batch in a market with no trades this week', () => {
    expect(marketImpact(1e9, 10)).toBe(MAX_IMPACT);
    expect(marketImpact(10, 0)).toBe(MAX_IMPACT);
    expect(marketImpact(0, 0)).toBe(0);
  });

  it('unit() threads qty all the way to the raw material price it quotes', () => {
    const c = ctx(
      { T4_ORE: { Thetford: pp(150) }, T3_METALBAR: { Thetford: pp(100) }, T4_METALBAR: { Thetford: pp(250) } },
      { fees: { Thetford: 960 } },
      { T4_ORE: { Thetford: { perDay: 1, avg: 300 } } },   // perDay of 1: any real batch hits the impact cap
    );
    const r = findRecipe('ore', 4, 0)!;
    const seed = unit(c, r, 'Thetford', 'Thetford', 'Thetford');            // no qty: size never enters the picture
    const real = unit(c, r, 'Thetford', 'Thetford', 'Thetford', 100);
    expect(seed.raw.p).toBe(150);
    expect(real.raw.p).toBe(225);
  });
});

describe('best deals re-quotes at the real batch size', () => {
  const c = ctx(
    { T4_ORE: { Thetford: pp(250) }, T3_METALBAR: { Thetford: pp(100) }, T4_METALBAR: { Thetford: pp(1000) } },
    { budget: 1_000_000, basis: 'live' },
    {
      T4_ORE: { Thetford: { perDay: 1, avg: 300 } },         // perDay of 1: any real batch hits the impact cap
      T3_METALBAR: { Thetford: { perDay: 100000, avg: 100 } },
      T4_METALBAR: { Thetford: { perDay: 100000, avg: 1000 } },
    },
  );
  it('does not let the seed price used to size the batch leak into the final deal', () => {
    const [deal] = bestDeals(c, 'profit', 1);
    expect(deal).toBeDefined();
    expect(deal.u.raw.p).toBe(375);   // not 250: the seed only sized the batch, the final quote re-priced it
  });
  it('shrinks the batch to the budget once the real prices are in', () => {
    const [deal] = bestDeals(c, 'profit', 1);
    expect(deal.invest).toBeLessThanOrEqual(1_000_000);   // sized at 250 a unit, it would cost far more at 375
    expect(deal.invest).toBeGreaterThan(950_000);         // shrunk to fit, not cut down a size step
  });
});

describe('buy here', () => {
  // Flax in Martlock, Simple Cloth in Martlock, Neat Cloth sells at 160 in Lymhurst: 15% margin allows ~85 per Flax
  const vol = (perDay: number, avg: number) => ({ perDay, avg });
  const market = (topFlaxOrder: number) => ctx(
    { T3_FIBER: { Martlock: pp(110, topFlaxOrder) }, T2_CLOTH: { Martlock: pp(13, 12) }, T3_CLOTH: { Lymhurst: pp(160) } },
    { maxLoad: 4041, minMargin: 15 },
    { T3_FIBER: { Martlock: vol(100000, 105) }, T2_CLOTH: { Martlock: vol(200000, 12) }, T3_CLOTH: { Lymhurst: vol(300000, 156) } },
  );

  it('outbids the top order by 1 when that still keeps the margin', () => {
    const [idea] = buyHere(market(70), 'Martlock');
    expect(idea.u.r.out).toBe('T3_CLOTH');
    expect(idea.order).toBe(71);
    expect(idea.order).toBeLessThanOrEqual(idea.maxPrice);
    expect(idea.profit).toBeGreaterThan(0);
  });
  it('skips it when the queue is already above the margin limit', () => {
    expect(buyHere(market(98), 'Martlock').some(i => i.u.r.out === 'T3_CLOTH')).toBe(false);
  });
  it('re-quotes the sell price once the batch is sized, for a thin output market', () => {
    const thinOut = ctx(
      { T3_FIBER: { Martlock: pp(110, 70) }, T2_CLOTH: { Martlock: pp(13, 12) }, T3_CLOTH: { Lymhurst: pp(160) } },
      { maxLoad: 4041, minMargin: 15, pie: false },   // a 10-unit batch wouldn't cover a Pork Pie; not what this test is about
      { T3_FIBER: { Martlock: vol(100000, 105) }, T2_CLOTH: { Martlock: vol(200000, 12) }, T3_CLOTH: { Lymhurst: vol(10, 200) } },
    );
    const [idea] = buyHere(thinOut, 'Martlock');
    expect(idea.u.r.out).toBe('T3_CLOTH');
    expect(idea.b.qty).toBe(4);      // your 15% of a 10/day market, over the 3 days you'll wait
    expect(idea.u.out.p).toBeCloseTo(160 * (1 - 0.06 * Math.sqrt(0.4)), 6);  // 4 units are 40% of a day here
  });
});

describe('market history', () => {
  const now = Date.parse('2026-11-28T12:00:00Z');
  const day = (d: string, item_count: number, avg_price: number) => ({ timestamp: d + 'T00:00:00', item_count, avg_price });
  const rows = [
    { item_id: 'T4_ORE', location: 'Thetford', data: [
      day('2026-10-01', 50, 90),                                              // older than 28 days: ignored
      day('2026-11-20', 1, 1000),                                             // one odd day
      ...['21', '22', '23', '24', '25', '26', '27'].map(d => day('2026-11-' + d, 10, 100)),
      day('2026-11-28', 99, 500),                                             // today is partial: ignored
    ] },
    { item_id: 'T4_ORE', location: 'Thetford', data: [day('2026-11-27', 10, 120)] },   // another quality, same day
  ];
  const m = emptyMarket();
  mergeHistory(m, rows, now);
  const v = m.volume.T4_ORE.Thetford;

  it('sums qualities per day and keeps only full days in range', () => {
    expect(v.perDay).toBe(11);      // (6 × 10 + 20) / 7
    expect(v.avg).toBe(103);        // (6 × 10 × 100 + 20 × 110) / 80 = 102.5
    expect(v.days).toBe(7);
  });
  it('shrugs off one odd day in the median, but not in the volatility', () => {
    expect(v.median).toBe(100);
    expect(v.mad).toBe(0);
    expect(v.sigma).toBeGreaterThan(0.5);
  });
});

describe('outlier test adapts to each market', () => {
  const vp = (median: number, mad: number) => ({ perDay: 1000, avg: median, days: 7, median, mad, sigma: 0.05 });
  it('flags 15% off on a stable market but not on a volatile one', () => {
    expect(inLine(115, vp(100, 1))).toBe(false);    // band: max(3 × 1.4826 × 1, 10) = 10
    expect(inLine(115, vp(100, 5))).toBe(true);     // band: 3 × 1.4826 × 5 = 22.2
  });
  it('never gets tighter than ±10% of the average', () => {
    expect(inLine(109, vp(100, 0))).toBe(true);
    expect(inLine(111, vp(100, 0))).toBe(false);
  });
  it('falls back to ±30% of the 7-day average without 28-day stats', () => {
    expect(inLine(125, { perDay: 10, avg: 100 })).toBe(true);
    expect(inLine(135, { perDay: 10, avg: 100 })).toBe(false);
  });
  it('follows a market that has moved: centred on the 7-day average, not the 28-day median', () => {
    const moved = { perDay: 1000, avg: 120, days: 7, median: 100, mad: 3 };   // traded at ~100 for weeks, ~120 this week
    expect(inLine(118, moved)).toBe(true);
    expect(inLine(150, moved)).toBe(false);
  });
});

describe('time to sell', () => {
  it('sizes a batch to what your share of the market sells in the days you will wait, and says how long', () => {
    const c = ctx(
      { T4_ORE: { Thetford: pp(150) }, T3_METALBAR: { Thetford: pp(100) }, T4_METALBAR: { Thetford: pp(1000) } },
      { budget: 10_000_000, share: 15, maxDays: 3, focus: false },
      {
        T4_ORE: { Thetford: { perDay: 100000, avg: 150 } },
        T3_METALBAR: { Thetford: { perDay: 100000, avg: 100 } },
        T4_METALBAR: { Thetford: { perDay: 1000, avg: 1000 } },
      },
    );
    const [deal] = bestDeals(c, 'day', 1);
    expect(deal.b.qty).toBe(450);                       // 15% × 1,000 a day × 3 days
    expect(deal.time.sellDays).toBeCloseTo(3, 6);
    expect(deal.time.buyDays).toBe(0);                  // instant buy
    expect(deal.time.perDay).toBeCloseTo(deal.profit / 10_000_000 / Math.max(deal.time.days, 1), 9);   // over all your silver
  });
});

describe('best batch size', () => {
  it('stops short of the most you could sell when impact eats the margin', () => {
    // thin, volatile output market: 1,000/day at 40% daily volatility; margin ~25% at small size
    const c = ctx(
      { T4_ORE: { Thetford: pp(100) }, T3_METALBAR: { Thetford: pp(100) }, T4_METALBAR: { Thetford: pp(330) } },
      { budget: 100_000_000, share: 100, maxDays: 10, focus: false },
      {
        T4_ORE: { Thetford: { perDay: 1e6, avg: 100 } },
        T3_METALBAR: { Thetford: { perDay: 1e6, avg: 100 } },
        T4_METALBAR: { Thetford: { perDay: 1000, avg: 330, sigma: 0.4 } },
      },
    );
    const [deal] = bestDeals(c, 'profit', 1);
    expect(deal.b.qty).toBeLessThan(10000);              // could sell 10,000, but impact makes that a loss
    expect(deal.profit).toBeGreaterThan(0);
  });
});

describe('steady markets only', () => {
  it('leaves out an output market that traded on fewer than 5 of the last 7 days', () => {
    const market = (days: number) => ctx(
      { T4_ORE: { Thetford: pp(150) }, T3_METALBAR: { Thetford: pp(100) }, T4_METALBAR: { Thetford: pp(1000) } },
      { budget: 1_000_000 },
      {
        T4_ORE: { Thetford: { perDay: 1e5, avg: 150, days: 7 } },
        T3_METALBAR: { Thetford: { perDay: 1e5, avg: 100, days: 7 } },
        T4_METALBAR: { Thetford: { perDay: 1000, avg: 1000, days } },
      },
    );
    expect(bestDeals(market(5), 'profit', 1).length).toBe(1);
    expect(bestDeals(market(4), 'profit', 1).length).toBe(0);
  });
});

describe('sell orders start no higher than where the item trades', () => {
  // the Basalt case: the lowest ask (8,449) passes the outlier test on a volatile item, but trades sit lower (7-day avg 6,926)
  const v = { perDay: 500, avg: 6926, days: 7, median: 7204, mad: 389.5, sigma: 0.08 };
  const c = (s: Partial<Settings>) => ctx({ T7_ROCK: { Lymhurst: pp(8449, 6500) } }, s, { T7_ROCK: { Lymhurst: v } });

  it('caps a sell order at the 7-day average and says so', () => {
    const q = quote(c({ sellMode: 'order' }), 'T7_ROCK', 'Lymhurst', 'sell')!;
    expect(trustworthy(q)).toBe(true);
    expect(q.p).toBe(6926);
    expect(q.capped).toBe(true);
    expect(q.ts).toBeNull();
  });
  it('leaves instant sales at the buy order alone', () => {
    const q = quote(c({ sellMode: 'direct' }), 'T7_ROCK', 'Lymhurst', 'sell')!;
    expect(q.p).toBe(6500);
    expect(q.capped).toBeUndefined();
  });
  // the Cedar Planks case: someone pays 1,701 right now, above the 28-day median of 1,549
  const cedar = (bid: number) => quote(ctx(
    { T5_PLANKS: { 'Fort Sterling': pp(1770, bid) } }, { sellMode: 'order' },
    { T5_PLANKS: { 'Fort Sterling': { perDay: 26000, avg: 1534, days: 7, median: 1549, mad: 60, sigma: 0.08 } } },
  ), 'T5_PLANKS', 'Fort Sterling', 'sell')!;
  it('never caps a sell order below the top buy order', () => {
    expect(cedar(1701).p).toBe(1701);
    expect(cedar(1701).capped).toBe(true);
  });
  it('ignores a buy order that is out of line with the history', () => {
    expect(cedar(5000).p).toBe(1534);
  });
});
