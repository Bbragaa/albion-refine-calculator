import { ui } from './state.svelte.ts';

const locale = () => (ui.lang === 'pt' ? 'pt-BR' : 'en-US');
export const money = (n: number) => Math.round(n).toLocaleString(locale());
export const signed = (n: number) => (n > 0 ? '+' : '') + money(n);
export const compact = (n: number) => Math.abs(n) >= 1e6 ? (n / 1e6).toLocaleString(locale(), { maximumFractionDigits: 2 }) + 'M'
  : Math.abs(n) >= 1e4 ? Math.round(n / 1e3) + 'k' : money(n);
export const pct = (n: number) => (n * 100).toLocaleString(locale(), { minimumFractionDigits: 1, maximumFractionDigits: 1 }) + '%';
export const one = (n: number) => n.toLocaleString(locale(), { maximumFractionDigits: 1 });
export const tone = (n: number) => (n >= 0 ? 'pos' : 'neg');

/** How old a price is, and whether that's worth a warning (over 6 h) or an alarm (over a day). */
export function age(tsMinutes: number | null) {
  if (!tsMinutes) return { txt: '', cls: 'muted' };
  const m = Date.now() / 60000 - tsMinutes;
  const txt = m < 60 ? Math.max(1, Math.round(m)) + ' min' : m < 1440 ? Math.round(m / 60) + ' h' : Math.round(m / 1440) + ' d';
  return { txt, cls: m > 1440 ? 'old' : m > 360 ? 'stale' : 'muted' };
}
