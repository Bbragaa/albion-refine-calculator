import type { Spec } from './wood.ts';

/** Everything about you that the math needs. The page saves it in this browser. */
export interface Settings {
  premium: boolean;
  focus: boolean;
  focusAvail: number;
  spec: Spec;                    // your wood refining specialization level (0–100) per tier, T4–T8
  fortSterling: boolean;         // refining in Fort Sterling, wood's bonus city: +40 production bonus
  daily: number;                 // today's daily production bonus for wood, in points (0, 10 or 20)
  fee: number;                   // the station's usage fee, silver per 100 nutrition
  buyMode: 'direct' | 'order';   // instant buy from sell orders, or place buy orders (+2.5%)
  sellMode: 'order' | 'direct';  // place sell orders (+2.5% setup), or sell instantly into buy orders
}

export const DEFAULT_SETTINGS: Settings = {
  premium: true, focus: true, focusAvail: 10000, spec: { 4: 0, 5: 0, 6: 0, 7: 0, 8: 0 },
  fortSterling: true, daily: 0, fee: 960,   // 960: one station's fee seen in game; every station sets its own
  buyMode: 'direct', sellMode: 'order',
};
