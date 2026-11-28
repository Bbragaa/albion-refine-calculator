// Market data from the Albion Online Data Project (albion-online-data.com): prices and 7-day sales volume.
// Pure helpers shared by the browser and scripts/build-prices.ts.

export type Server = 'west' | 'europe' | 'east';
export const SERVERS: Server[] = ['west', 'europe', 'east'];

/** Lowest sell order and highest buy order, each with the time it was seen (epoch minutes). */
export interface PricePoint { sell: number; sellTs: number; buy: number; buyTs: number }
/** What the market history says about one item in one city. Today is partial, so it's always left out. */
export interface VolumePoint {
  perDay: number;   // units traded per day, last 7 full days
  avg: number;      // volume-weighted average price, last 7 full days
  // optional: prices cached by earlier versions don't have them
  days?: number;    // how many of the last 7 days had any trade
  median?: number;  // median of the daily average prices, last 28 days: one odd day can't move it
  mad?: number;     // median absolute deviation of those daily prices: what "normal" variation looks like
  sigma?: number;   // daily volatility: standard deviation of day-to-day log price changes, last 28 days
}

export const HISTORY_DAYS = 28;

export interface Market {
  at: number;   // when it was fetched, epoch ms (0 = never)
  prices: Record<string, Record<string, PricePoint>>;   // item → city → price
  volume: Record<string, Record<string, VolumePoint>>;  // item → city → volume
}

export const emptyMarket = (): Market => ({ at: 0, prices: {}, volume: {} });

const host = (server: Server) => `https://${server}.albion-online-data.com/api/v2/stats/`;
const loc = (cities: string[]) => encodeURIComponent(cities.join(','));
const day = (ms: number) => new Date(ms).toISOString().slice(0, 10);

export const pricesUrl = (server: Server, ids: string[], cities: string[]) =>
  `${host(server)}prices/${ids.join(',')}.json?locations=${loc(cities)}&qualities=1`;
export const historyUrl = (server: Server, ids: string[], cities: string[], now = Date.now()) =>
  `${host(server)}history/${ids.join(',')}.json?locations=${loc(cities)}&time-scale=24&date=${day(now - HISTORY_DAYS * 864e5)}&end_date=${day(now + 864e5)}`;

/** Split item ids so each request URL stays well under common server limits. */
export function chunkIds(ids: string[], maxChars = 2500): string[][] {
  const out: string[][] = [];
  let cur: string[] = [], len = 0;
  for (const id of ids) {
    if (len + id.length + 1 > maxChars && cur.length) { out.push(cur); cur = []; len = 0; }
    cur.push(id); len += id.length + 1;
  }
  if (cur.length) out.push(cur);
  return out;
}

interface PriceRow { item_id: string; city: string; sell_price_min: number; sell_price_min_date: string; buy_price_max: number; buy_price_max_date: string }
interface HistoryRow { item_id: string; location: string; data: { item_count: number; avg_price: number; timestamp: string }[] }

const minutes = (iso: string) => { const v = Date.parse(iso + 'Z'); return v > 0 ? Math.round(v / 60000) : 0; };

export function mergePrices(m: Market, rows: PriceRow[]) {
  for (const r of rows) {
    if (!r.sell_price_min && !r.buy_price_max) continue;
    (m.prices[r.item_id] ??= {})[r.city] = {
      sell: r.sell_price_min, sellTs: minutes(r.sell_price_min_date),
      buy: r.buy_price_max, buyTs: minutes(r.buy_price_max_date),
    };
  }
}

const median = (xs: number[]) => {
  const s = [...xs].sort((a, b) => a - b), i = s.length >> 1;
  return s.length ? (s.length % 2 ? s[i] : (s[i - 1] + s[i]) / 2) : 0;
};

/** Daily trades (summed over qualities) → the VolumePoint stats for each item and city. */
export function mergeHistory(m: Market, rows: HistoryRow[], now = Date.now()) {
  const today = day(now), from7 = day(now - 7 * 864e5), from28 = day(now - HISTORY_DAYS * 864e5);
  const daily = new Map<string, Map<string, { n: number; sum: number }>>();   // "item|city" → date → trades
  for (const r of rows) {
    const key = r.item_id + '|' + r.location;
    const days = daily.get(key) ?? new Map();
    daily.set(key, days);
    for (const p of r.data) {
      const d = p.timestamp.slice(0, 10);
      if (d < from28 || d >= today || !p.item_count) continue;
      const x = days.get(d) ?? { n: 0, sum: 0 };
      x.n += p.item_count; x.sum += p.item_count * p.avg_price;
      days.set(d, x);
    }
  }
  for (const [key, days] of daily) {
    if (!days.size) continue;
    const [id, city] = key.split('|');
    const series = [...days].sort(([a], [b]) => a.localeCompare(b)).map(([d, x]) => ({ d, n: x.n, p: x.sum / x.n }));
    const week = series.filter(x => x.d >= from7);
    const n7 = week.reduce((a, x) => a + x.n, 0), sum7 = week.reduce((a, x) => a + x.n * x.p, 0);
    const prices = series.map(x => x.p), med = median(prices);
    const changes = series.slice(1).map((x, i) => Math.log(x.p / series[i].p));
    const mean = changes.reduce((a, x) => a + x, 0) / (changes.length || 1);
    const sigma = changes.length >= 3 ? Math.sqrt(changes.reduce((a, x) => a + (x - mean) ** 2, 0) / (changes.length - 1)) : 0;
    (m.volume[id] ??= {})[city] = {
      perDay: Math.round(n7 / 7), avg: n7 ? Math.round(sum7 / n7) : 0, days: week.length,
      median: Math.round(med), mad: Math.round(median(prices.map(p => Math.abs(p - med))) * 10) / 10,
      sigma: Math.round(sigma * 1e4) / 1e4,
    };
  }
}

/** Fetches prices and volume for every id in every city. The browser asks for gzip on its own; the API throttles requests without it. */
export async function fetchMarket(server: Server, ids: string[], cities: string[], get: (url: string) => Promise<unknown> = getJson): Promise<Market> {
  const m = emptyMarket();
  for (const part of chunkIds(ids)) {
    mergePrices(m, await get(pricesUrl(server, part, cities)) as PriceRow[]);
    mergeHistory(m, await get(historyUrl(server, part, cities)) as HistoryRow[]);
  }
  m.at = Date.now();
  return m;
}

async function getJson(url: string): Promise<unknown> {
  const res = await fetch(url);
  if (res.status === 429) throw new Error('rate-limited');
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  return res.json();
}
