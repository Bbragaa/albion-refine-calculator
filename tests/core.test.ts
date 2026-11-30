import { describe, expect, it } from 'vitest';
import { RECIPES, findRecipe, nameOf } from '../src/core/wood.ts';
import { batch, breakEven, unit, type Ctx, type Prices } from '../src/core/calc.ts';
import { DEFAULT_SETTINGS, type Settings } from '../src/core/settings.ts';

const ctx = (prices: Prices, s: Partial<Settings> = {}): Ctx => ({ s: { ...DEFAULT_SETTINGS, ...s }, prices });

describe('worked example from the Albion Online Grind refining guide', () => {
  // The guide refines 100 T4 Steel Bars in the bonus city: 2 ore + 1 bar a tier down, item value 16, fee 960.
  // T4 Pine Planks are the same recipe (2 logs + 1 Chestnut Plank, value 16), so the numbers carry over:
  // logs 150, Chestnut Planks 100, sold at 250 with a premium sell order, refined in Fort Sterling.
  const u = unit(ctx({ 'T4_WOOD:buy': 150, 'T3_PLANKS:buy': 100, 'T4_PLANKS:sell': 250 }, { fee: 960, daily: 0 }), findRecipe(4, 0)!);

  it('matches the return rates', () => {
    expect(u.rrrN).toBeCloseTo(0.3671, 4);
    expect(u.rrrF).toBeCloseTo(0.5392, 4);
  });
  it('charges 1,728 silver of station fee for 100 planks', () => expect(u.fee * 100).toBeCloseTo(1728, 6));
  it('loses 3,669 without focus and makes 3,215 with it', () => {
    expect((u.net - u.costN) * 100).toBeCloseTo(-3669, 0);
    expect((u.net - u.costF) * 100).toBeCloseTo(3214, 0);
  });
  it('breaks even at 290 without focus and 216 with it', () => {
    expect(breakEven(u.costN, u.sellCut)).toBe(290);
    expect(breakEven(u.costF, u.sellCut)).toBe(216);
  });
});

describe('wood recipes', () => {
  it('covers T2, T3 and T4–T8 at .0–.4', () => expect(RECIPES).toHaveLength(27));
  it('makes Uncommon Cedar Planks from 3 Uncommon Cedar Logs and 1 Uncommon Pine Plank', () => {
    const r = findRecipe(5, 1)!;
    expect([r.raw, r.rawN, r.low, r.lowN, r.focus, r.value]).toEqual(['T5_WOOD_LEVEL1@1', 3, 'T4_PLANKS_LEVEL1@1', 1, 164, 64]);
    expect(nameOf(r.out, 'en')).toBe('Uncommon Cedar Planks');
    expect(nameOf(r.low!, 'pt')).toBe('Tábuas de Pinho Incomuns');
  });
  it('feeds enchanted T4 with plain T3 planks, since T3 has no enchantments', () => {
    expect(findRecipe(4, 2)!.low).toBe('T3_PLANKS');
  });
});

describe('fees and bonuses', () => {
  const prices = { 'T5_WOOD:buy': 100, 'T4_PLANKS:buy': 200, 'T5_PLANKS:sell': 1000 };
  it('charges 4% sales tax with premium and 8% without, plus 2.5% for a sell order', () => {
    expect(unit(ctx(prices), findRecipe(5, 0)!).sellCut).toBeCloseTo(0.065, 9);
    expect(unit(ctx(prices, { premium: false, sellMode: 'direct' }), findRecipe(5, 0)!).sellCut).toBeCloseTo(0.08, 9);
  });
  it('adds 2.5% to materials bought with buy orders', () => {
    const direct = unit(ctx(prices), findRecipe(5, 0)!), order = unit(ctx(prices, { buyMode: 'order' }), findRecipe(5, 0)!);
    expect(direct.matGross).toBe(500);
    expect(order.matGross).toBeCloseTo(512.5, 9);
  });
  it('returns less outside Fort Sterling', () => {
    expect(unit(ctx(prices, { fortSterling: false }), findRecipe(5, 0)!).rrrN).toBeCloseTo(1 - 1 / 1.18, 9);
  });
});

describe('focus', () => {
  it('spends focus on the first planks and refines the rest without it', () => {
    const u = unit(ctx({}, { focusAvail: 940 }), findRecipe(5, 0)!);   // 94 focus a plank: 10 planks
    const b = batch(u, 25);
    expect([b.fq, b.nq]).toEqual([10, 15]);
  });
});

describe('typed prices', () => {
  it('leaves the deal missing until every price is typed', () => {
    const half = unit(ctx({ 'T4_WOOD:buy': 150 }), findRecipe(4, 0)!);
    expect(half.missing).toBe(true);
    expect(half.low?.missing).toBe(true);
  });
});
