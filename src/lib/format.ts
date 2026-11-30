import { ui } from './state.svelte.ts';

const locale = () => (ui.lang === 'pt' ? 'pt-BR' : 'en-US');
export const money = (n: number) => Math.round(n).toLocaleString(locale());
export const signed = (n: number) => (n > 0 ? '+' : '') + money(n);
export const compact = (n: number) => Math.abs(n) >= 1e6 ? (n / 1e6).toLocaleString(locale(), { maximumFractionDigits: 2 }) + 'M'
  : Math.abs(n) >= 1e4 ? Math.round(n / 1e3) + 'k' : money(n);
export const pct = (n: number) => (n * 100).toLocaleString(locale(), { minimumFractionDigits: 1, maximumFractionDigits: 1 }) + '%';
export const one = (n: number) => n.toLocaleString(locale(), { maximumFractionDigits: 1 });
export const tone = (n: number) => (n >= 0 ? 'pos' : 'neg');
