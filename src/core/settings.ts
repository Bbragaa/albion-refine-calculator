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
}

export const DEFAULT_FEE = 960;   // one Thetford smelter's fee, seen in game; every station sets its own

export const DEFAULT_SETTINGS: Settings = {
  premium: true, focus: true, focusAvail: 10000, focusRed: 0,
  daily: 0, dailyRes: 'fiber',
  buyMode: 'direct', sellMode: 'order', basis: 'live',
  fees: Object.fromEntries(RING.map(c => [c, DEFAULT_FEE])),
};
