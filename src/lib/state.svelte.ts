// App state shared by every tab. Settings, the calculator's inputs and your typed prices are saved in this browser.
import { ALL_IDS, CITIES, type Lang, type ResKey } from '../core/game.ts';
import { emptyMarket, fetchMarket, type Market, type Server } from '../core/market.ts';
import { DEFAULT_SETTINGS, type Settings } from '../core/settings.ts';
import type { Ctx, Overrides } from '../core/calc.ts';
import { EN, PT, type Key } from './i18n.ts';

function load<T extends object>(key: string, fallback: T): T {
  try {
    const saved = localStorage.getItem(key);
    return saved ? { ...fallback, ...JSON.parse(saved) } : fallback;
  } catch { return fallback; }   // private window or blocked storage: start fresh
}
function persist(key: string, value: () => unknown) {
  $effect.root(() => {
    $effect(() => {
      const json = JSON.stringify(value());
      try { localStorage.setItem(key, json); } catch { /* storage full or blocked: keep working in memory */ }
    });
  });
}

export type Tab = 'calc' | 'deals' | 'buy' | 'settings';
export const TABS: Tab[] = ['calc', 'deals', 'buy', 'settings'];
const hashTab = location.hash.slice(1) as Tab;

export const ui = $state(load('ar.ui', {
  lang: (navigator.language.toLowerCase().startsWith('pt') ? 'pt' : 'en') as Lang,
  server: 'west' as Server,
  tab: 'calc' as Tab,
  here: 'Martlock',               // "Buy here" city
  dealSort: 'profit' as 'profit' | 'hour' | 'day',
}));
if (TABS.includes(hashTab)) ui.tab = hashTab;
persist('ar.ui', () => ui);

export const settings = $state<Settings>(load('ar.settings', structuredClone(DEFAULT_SETTINGS)));
persist('ar.settings', () => settings);

/** What the calculator shows. buy/sell: a city, '=' for the refining city, or 'best'. refine: a city, or 'best' for the resource's bonus city. */
export const calc = $state(load('ar.calc', { res: 'fiber' as ResKey, t: 4, e: 0, qty: 100, buy: '=', refine: 'best', sell: '=' }));
persist('ar.calc', () => calc);

export const overrides = $state<Overrides>(load('ar.ovr', {}));
persist('ar.ovr', () => overrides);

/** Translated text; {name} placeholders are filled from vars. */
export function t(key: Key, vars?: Record<string, string | number>) {
  let s: string = (ui.lang === 'pt' ? PT : EN)[key] ?? EN[key];
  if (vars) for (const k in vars) s = s.replaceAll(`{${k}}`, String(vars[k]));
  return s;
}

class MarketStore {
  m = $state.raw<Market>(emptyMarket());   // replaced whole on every update, never mutated
  busy = $state(false);
  error = $state<'' | 'rateLimited' | 'fetchFailed'>('');
}
export const market = new MarketStore();

export const ctx = (): Ctx => ({ m: market.m, s: settings, ovr: overrides });

const cacheKey = (server: Server) => 'ar.market.' + server;
const STALE_MS = 30 * 60_000;

/** Show cached or bundled prices right away, then fetch live ones if they're older than 30 minutes. */
export async function loadMarket() {
  const server = ui.server;
  let m: Market | null = null;
  try { m = JSON.parse(localStorage.getItem(cacheKey(server)) ?? 'null'); } catch { /* ignore */ }
  if (!m) {
    try { m = await (await fetch(`${import.meta.env.BASE_URL}data/prices-${server}.json`)).json(); } catch { /* no snapshot */ }
  }
  if (server !== ui.server) return;
  market.m = m ?? emptyMarket();
  if (!m || Date.now() - m.at > STALE_MS) await refresh();
}

export async function refresh() {
  if (market.busy) return;
  const server = ui.server;
  market.busy = true;
  market.error = '';
  try {
    const m = await fetchMarket(server, ALL_IDS, CITIES);
    if (server !== ui.server) return;   // the player switched servers meanwhile
    market.m = m;
    try { localStorage.setItem(cacheKey(server), JSON.stringify(m)); } catch { /* too big for storage: keep in memory */ }
  } catch (err) {
    market.error = (err as Error).message === 'rate-limited' ? 'rateLimited' : 'fetchFailed';
  } finally {
    market.busy = false;
  }
}
