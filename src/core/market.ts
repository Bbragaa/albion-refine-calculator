// Market data from the Albion Online Data Project (albion-online-data.com): prices and 7-day sales volume.
// Pure helpers shared by the browser and scripts/build-prices.ts.

export type Server = 'west' | 'europe' | 'east';
export const SERVERS: Server[] = ['west', 'europe', 'east'];

/** Lowest sell order and highest buy order, each with the time it was seen (epoch minutes). */
export interface PricePoint { sell: number; sellTs: number; buy: number; buyTs: number }
/** Units traded per day and their average price, over the last 7 full days. */
export interface VolumePoint { perDay: number; avg: number }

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
  `${host(server)}history/${ids.join(',')}.json?locations=${loc(cities)}&time-scale=24&date=${day(now - 7 * 864e5)}&end_date=${day(now + 864e5)}`;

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

/** Keeps the last 7 full days (today is partial, so it's left out). */
export function mergeHistory(m: Market, rows: HistoryRow[], now = Date.now()) {
  const from = day(now - 7 * 864e5), today = day(now);
  for (const r of rows) {
    let n = 0, sum = 0;
    for (const p of r.data) {
      const d = p.timestamp.slice(0, 10);
      if (d >= from && d < today) { n += p.item_count; sum += p.item_count * p.avg_price; }
    }
    if (n) (m.volume[r.item_id] ??= {})[r.location] = { perDay: Math.round(n / 7), avg: Math.round(sum / n) };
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
