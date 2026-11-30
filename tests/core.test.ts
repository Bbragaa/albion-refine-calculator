import { describe, expect, it } from 'vitest';
import { findRecipe } from '../src/core/game.ts';
import { batch, breakEven, unit, type Ctx, type Prices } from '../src/core/calc.ts';
import { DEFAULT_SETTINGS, type Settings } from '../src/core/settings.ts';

const ctx = (prices: Prices, s: Partial<Settings> = {}): Ctx => ({ s: { ...DEFAULT_SETTINGS, ...s }, prices });

describe('worked example from the Albion Online Grind refining guide', () => {
  // 100 Steel Bars in Thetford, usage fee 960, Iron Ore 150, Bronze Bar 100, sold at 250 with a premium sell order
  const c = ctx(
    { 'T4_ORE@Thetford:buy': 150, 'T3_METALBAR@Thetford:buy': 100, 'T4_METALBAR@Thetford:sell': 250 },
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
    const c = ctx({});
    const r = findRecipe('rock', 4, 2)!;
    const u = unit(c, r, 'Bridgewatch', 'Bridgewatch', 'Bridgewatch');
    expect(r.out).toBe('T4_STONEBLOCK');
    expect(u.rawQ).toBe(0.5);
    expect(u.lowQ).toBe(1);
    expect(u.focusU).toBe(13.5);
  });
});

describe('typed prices', () => {
  it('leaves the deal missing until every price is typed', () => {
    const r = findRecipe('ore', 4, 0)!;
    const half = unit(ctx({ 'T4_ORE@Thetford:buy': 150 }), r, 'Thetford', 'Thetford', 'Thetford');
    expect(half.missing).toBe(true);
    expect(half.low?.missing).toBe(true);
  });
});
