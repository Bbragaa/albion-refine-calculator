// App state shared by every tab. Settings, the calculator's inputs and your typed prices are saved in this browser.
import type { Lang, ResKey } from '../core/game.ts';
import { DEFAULT_SETTINGS, type Settings } from '../core/settings.ts';
import type { Ctx, Prices } from '../core/calc.ts';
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

export type Tab = 'calc' | 'settings';
export const TABS: Tab[] = ['calc', 'settings'];
const hashTab = location.hash.slice(1) as Tab;

export const ui = $state(load('ar.ui', {
  lang: (navigator.language.toLowerCase().startsWith('pt') ? 'pt' : 'en') as Lang,
  tab: 'calc' as Tab,
}));
if (TABS.includes(hashTab)) ui.tab = hashTab;
persist('ar.ui', () => ui);

export const settings = $state<Settings>(load('ar.settings', structuredClone(DEFAULT_SETTINGS)));
persist('ar.settings', () => settings);

/** What the calculator shows. buy/sell: a city, '=' for the refining city, or 'best'. refine: a city, or 'best' for the resource's bonus city. */
export const calc = $state(load('ar.calc', { res: 'fiber' as ResKey, t: 4, e: 0, qty: 100, buy: '=', refine: 'best', sell: '=' }));
persist('ar.calc', () => calc);

export const prices = $state<Prices>(load('ar.ovr', {}));
persist('ar.ovr', () => prices);

/** Translated text; {name} placeholders are filled from vars. */
export function t(key: Key, vars?: Record<string, string | number>) {
  let s: string = (ui.lang === 'pt' ? PT : EN)[key] ?? EN[key];
  if (vars) for (const k in vars) s = s.replaceAll(`{${k}}`, String(vars[k]));
  return s;
}

export const ctx = (): Ctx => ({ s: settings, prices });
