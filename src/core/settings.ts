import { RING, type ResKey } from './game.ts';

/** Everything about the player that the math needs. The UI saves it in the browser. */
export interface Settings {
  premium: boolean;
  focus: boolean;
  focusAvail: number;
  focusRed: number;              // % focus cost reduction from refining specialization
  daily: number;                 // today's daily production bonus, in points (0, 10 or 20)
  dailyRes: ResKey;              // which resource line the daily bonus is for
  buyMode: 'direct' | 'order';   // instant buy from sell orders, or place buy orders (+2.5%)
  sellMode: 'order' | 'direct';  // place sell orders (+2.5% setup), or sell instantly into buy orders
  basis: 'live' | 'safe';        // safe: a live order out of line with its recent prices is replaced by the 7-day average
  fees: Record<string, number>;  // station usage fee per city, silver per 100 nutrition
  budget: number;
  minMargin: number;             // % margin a buy order must keep in "Buy here"
  share: number;                 // % of an item's daily trading you can expect to take, buying or selling
  maxDays: number;               // days you're willing to wait for a batch to sell (or a buy order to fill)
  maxLoad: number;               // kg, as the game shows it with mount and gear, before food
  gearKg: number;                // kg already used by your own gear
  pie: boolean;                  // Pork Pie: +30% max load for 30 minutes
  pieCost: number;
  over: boolean;                 // allow up to 130% load (80% speed)
  stepMin: number;               // minutes between neighboring cities, loaded
  backpacks: Record<ResKey, number>;   // harvester backpack tier owned per resource (0 = none)
  tpBack: boolean;                // Travel Planner back empty after every loaded leg, instead of walking
  tpCost: number;                 // silver per Travel Planner trip, empty inventory
}

export const DEFAULT_FEE = 960;   // one Thetford smelter's fee, seen in game; every station sets its own

export const DEFAULT_SETTINGS: Settings = {
  premium: true, focus: true, focusAvail: 10000, focusRed: 0,
  daily: 0, dailyRes: 'fiber',
  buyMode: 'direct', sellMode: 'order', basis: 'live',
  fees: Object.fromEntries(RING.map(c => [c, DEFAULT_FEE])),
  budget: 1_000_000, minMargin: 15, share: 15, maxDays: 3,
  maxLoad: 0, gearKg: 0, pie: true, pieCost: 4100, over: false, stepMin: 15,
  backpacks: { ore: 0, wood: 0, fiber: 0, hide: 0, rock: 0 },
  tpBack: false, tpCost: 50_000,
};
