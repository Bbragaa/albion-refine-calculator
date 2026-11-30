/** Everything about you that the math needs. The page saves it in this browser. */
export interface Settings {
  premium: boolean;
  focus: boolean;
  focusAvail: number;
  focusRed: number;              // % focus cost reduction from refining specialization
  fortSterling: boolean;         // refining in Fort Sterling, wood's bonus city: +40 production bonus
  daily: number;                 // today's daily production bonus for wood, in points (0, 10 or 20)
  fee: number;                   // the station's usage fee, silver per 100 nutrition
  buyMode: 'direct' | 'order';   // instant buy from sell orders, or place buy orders (+2.5%)
  sellMode: 'order' | 'direct';  // place sell orders (+2.5% setup), or sell instantly into buy orders
}

export const DEFAULT_SETTINGS: Settings = {
  premium: true, focus: true, focusAvail: 10000, focusRed: 0,
  fortSterling: true, daily: 0, fee: 960,   // 960: one station's fee seen in game; every station sets its own
  buyMode: 'direct', sellMode: 'order',
};
