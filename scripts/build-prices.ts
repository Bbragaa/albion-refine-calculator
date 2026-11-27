// Saves a price + volume snapshot per server into public/data/, so the site opens with recent numbers
// even before the browser fetches live ones. The deploy workflow runs this on a schedule.
// Run: node scripts/build-prices.ts
import { mkdirSync, writeFileSync } from 'node:fs';
import { ALL_IDS, CITIES } from '../src/core/game.ts';
import { fetchMarket, SERVERS } from '../src/core/market.ts';

const dir = new URL('../public/data/', import.meta.url);
mkdirSync(dir, { recursive: true });

async function get(url: string): Promise<unknown> {
  for (let attempt = 0; ; attempt++) {
    const res = await fetch(url, { headers: { 'Accept-Encoding': 'gzip' } });   // the API throttles requests without gzip
    if (res.ok) return res.json();
    if (res.status !== 429 || attempt === 3) throw new Error(`HTTP ${res.status} for ${url.slice(0, 80)}…`);
    await new Promise(r => setTimeout(r, 20_000));
  }
}

let failed = 0;
for (const server of SERVERS) {
  try {
    const m = await fetchMarket(server, ALL_IDS, CITIES, get);
    writeFileSync(new URL(`prices-${server}.json`, dir), JSON.stringify(m));
    console.log(`${server}: ${Object.keys(m.prices).length} items priced`);
  } catch (err) {
    failed++;
    console.warn(`${server}: skipped (${(err as Error).message})`);   // the site still fetches live prices
  }
}
if (failed === SERVERS.length) process.exitCode = 1;
