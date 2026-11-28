// Checks the pricing model against the Albion Online Data Project's daily history (Americas, the safe ring).
// Not part of the app; the findings are written up in docs/STUDY.md.
// Run: node scripts/backtest.ts [cache.json]   (downloads once into the cache file, then reads it from there)
import assert from 'node:assert/strict';
import { existsSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { inLine } from '../src/core/calc.ts';
import { ALL_IDS, RING } from '../src/core/game.ts';
import { chunkIds, emptyMarket, mergeHistory } from '../src/core/market.ts';

type Rows = Parameters<typeof mergeHistory>[1];
const DAY = 864e5, H = 3, SHARES = [0.1, 0.15, 0.2];   // H: the days you wait to sell
const day = (ms: number) => new Date(ms).toISOString().slice(0, 10);
const sleep = (ms: number) => new Promise(r => setTimeout(r, ms));
const cache = process.argv[2] ?? join(tmpdir(), 'albion-backtest-history.json');

async function download(): Promise<Rows> {
  const rows: Rows = [], from = day(Date.now() - 400 * DAY), to = day(Date.now() + DAY);   // the API keeps ~180 days
  for (const ids of chunkIds(ALL_IDS, 600)) {
    const url = `https://west.albion-online-data.com/api/v2/stats/history/${ids.join(',')}.json` +
      `?locations=${encodeURIComponent(RING.join(','))}&time-scale=24&date=${from}&end_date=${to}`;
    for (let attempt = 0; ; attempt++) {
      const res = await fetch(url, { headers: { 'Accept-Encoding': 'gzip' } });   // without gzip: 1 request per 5 min
      if (res.ok) { rows.push(...await res.json() as Rows); break; }
      if (res.status !== 429 || attempt === 3) throw new Error(`HTTP ${res.status} for ${url.slice(0, 80)}…`);
      await sleep(30_000);
    }
    await sleep(1000);   // ~60 requests/min; the limit is 180
  }
  return rows;
}

if (!existsSync(cache)) writeFileSync(cache, JSON.stringify(await download()));
const rows = JSON.parse(readFileSync(cache, 'utf8')) as Rows;
const today = day(statSync(cache).mtimeMs);   // the day it was downloaded is partial, so it's left out like the app does

// ---- daily series per item and city, qualities summed, like mergeHistory()
const sums = new Map<string, Map<string, { n: number; s: number }>>();
let first = today;
for (const r of rows) {
  const key = r.item_id + '|' + r.location, days = sums.get(key) ?? new Map();
  sums.set(key, days);
  for (const p of r.data) {
    const d = p.timestamp.slice(0, 10);
    if (d >= today || !p.item_count) continue;
    if (d < first) first = d;
    const x = days.get(d) ?? { n: 0, s: 0 };
    x.n += p.item_count; x.s += p.item_count * p.avg_price;
    days.set(d, x);
  }
}
const t0 = Date.parse(first), D = (Date.parse(today) - t0) / DAY;
interface Series { key: string; n: number[]; p: number[] }   // per calendar day: units traded, average price (NaN: none)
const series: Series[] = [...sums].filter(([, d]) => d.size).map(([key, days]) => {
  const n: number[] = Array(D).fill(0), p: number[] = Array(D).fill(NaN);
  for (const [d, x] of days) { const i = (Date.parse(d) - t0) / DAY; n[i] = x.n; p[i] = x.s / x.n; }
  return { key, n, p };
});

// ---- small statistics
const sorted = (xs: number[]) => [...xs].sort((a, b) => a - b);
const quantile = (xs: number[], q: number) => { const s = sorted(xs); return s.length ? s[Math.round(q * (s.length - 1))] : NaN; };
const median = (xs: number[]) => {
  const s = sorted(xs), i = s.length >> 1;
  return s.length ? (s.length % 2 ? s[i] : (s[i - 1] + s[i]) / 2) : NaN;
};
const mean = (xs: number[]) => xs.reduce((a, x) => a + x, 0) / xs.length;
const stdev = (xs: number[]) => { const m = mean(xs); return Math.sqrt(xs.reduce((a, x) => a + (x - m) ** 2, 0) / (xs.length - 1)); };
const share = <T>(xs: T[], f: (x: T) => boolean) => xs.filter(f).length / xs.length;
function ranks(xs: number[]) {   // average ranks, so ties (common: prices are whole numbers) don't bias the correlation
  const o = xs.map((x, i) => [x, i]).sort((a, b) => a[0] - b[0]), r: number[] = Array(xs.length);
  for (let i = 0; i < o.length;) {
    let j = i;
    while (j + 1 < o.length && o[j + 1][0] === o[i][0]) j++;
    for (let k = i; k <= j; k++) r[o[k][1]] = (i + j) / 2;
    i = j + 1;
  }
  return r;
}
function spearman(a: number[], b: number[]) {
  const ra = ranks(a), rb = ranks(b), ma = mean(ra), mb = mean(rb);
  let num = 0, da = 0, db = 0;
  for (let i = 0; i < ra.length; i++) { num += (ra[i] - ma) * (rb[i] - mb); da += (ra[i] - ma) ** 2; db += (rb[i] - mb) ** 2; }
  return num / Math.sqrt(da * db);
}

// ---- what the app would know at the end of day t (28-day window, 7-day window)
function view(s: Series, t: number) {
  const idx: number[] = [];
  for (let i = Math.max(0, t - 27); i <= t; i++) if (s.n[i]) idx.push(i);
  const w7 = idx.filter(i => i > t - 7), n7 = w7.reduce((a, i) => a + s.n[i], 0);
  const prices = idx.map(i => s.p[i]), p7 = w7.map(i => s.p[i]), med = median(prices);
  const changes = idx.slice(1).map((i, k) => Math.log(s.p[i] / s.p[idx[k]]));   // between traded days, like mergeHistory
  const cm = median(changes);
  return {
    traded: idx.length, days7: w7.length, perDay: n7 / 7, lastI: idx.at(-1) ?? -1,
    last: idx.length ? s.p[idx.at(-1)!] : NaN,
    mean7: n7 ? w7.reduce((a, i) => a + s.n[i] * s.p[i], 0) / n7 : NaN,   // volume-weighted, the app's `avg`
    med, mad: median(prices.map(p => Math.abs(p - med))),
    med7: median(p7),
    clamp: Math.min(Math.max(med, Math.min(...p7)), Math.max(...p7)),
    sd: changes.length >= 3 ? stdev(changes) : NaN,                                     // the app's sigma
    rob: changes.length >= 3 ? 1.4826 * median(changes.map(c => Math.abs(c - cm))) : NaN, // robust alternative
    vol28: median(Array.from({ length: Math.min(28, t + 1) }, (_, k) => s.n[t - k])),   // median daily units, zeros included
    vol7med: median(Array.from({ length: Math.min(7, t + 1) }, (_, k) => s.n[t - k])),
  };
}
type View = ReturnType<typeof view>;

// the series above must give the app's own numbers: check against mergeHistory() on the last full day
{
  const m = emptyMarket();
  mergeHistory(m, rows, Date.parse(today) + DAY / 2);
  for (const s of series) {
    const [id, city] = s.key.split('|'), v = m.volume[id]?.[city], me = view(s, D - 1);
    assert.equal(!!v, me.traded > 0, s.key);
    if (!v) continue;
    assert.equal(v.median, Math.round(me.med), s.key);
    assert.equal(v.mad, Math.round(me.mad * 10) / 10, s.key);
    assert.equal(v.avg, Math.round(me.mean7) || 0, s.key);
    assert.equal(v.perDay, Math.round(me.perDay), s.key);
    assert.ok(Math.abs((v.sigma ?? 0) - (me.sd || 0)) < 1e-4, s.key);
  }
}

// ---- observations: every series and day with enough history, and what happened over the next H days
interface Obs extends View { key: string; fut: number; futN: number; next: number; rv: number }
const obs: Obs[] = [];
const spikes: { x: number; y: number }[] = [];   // a day's volume vs that day's price move, in units of σ
for (const s of series) {
  let prev: View | null = null;
  for (let t = 27; t < D; t++) {
    const v = view(s, t);
    if (prev && prev.traded >= 10 && prev.perDay > 0 && prev.rob > 0 && s.n[t] && prev.lastI >= 0)
      spikes.push({ x: s.n[t] / prev.perDay, y: Math.abs(Math.log(s.p[t] / s.p[prev.lastI])) / prev.rob });
    prev = v;
    if (t + H >= D || v.traded < 10 || !v.days7) continue;
    let futN = 0, futS = 0;
    const chain = [v.lastI];
    for (let i = t + 1; i <= t + H; i++) if (s.n[i]) { futN += s.n[i]; futS += s.n[i] * s.p[i]; chain.push(i); }
    const ch = chain.slice(1).map((i, k) => Math.log(s.p[i] / s.p[chain[k]]));
    obs.push({ ...v, key: s.key, fut: futN ? futS / futN : NaN, futN, next: s.p[chain[1]] ?? NaN, rv:ch.length ? Math.sqrt(mean(ch.map(c => c * c))) : NaN });
  }
}

// ---- report
const pct = (x: number, d = 1) => Number.isFinite(x) ? (x * 100).toFixed(d) + '%' : '–';
const num = (x: number) => Math.round(x).toLocaleString('en-US');
function table(head: string[], body: (string | number)[][]) {
  console.log(`| ${head.join(' | ')} |\n|${head.map(() => '---').join('|')}|`);
  for (const r of body) console.log(`| ${r.join(' | ')} |`);
  console.log();
}
const steady = (o: View) => o.days7 >= 5;
const BUCKETS: [string, number, number][] = [['< 10/day', 0, 10], ['10–100', 10, 100], ['100–1k', 100, 1e3], ['1k–10k', 1e3, 1e4], ['≥ 10k', 1e4, Infinity]];
const groups = (xs: Obs[]): [string, Obs[]][] => [
  ['All eligible', xs], ['Steady (≥ 5 of 7 days)', xs.filter(steady)],
  ...BUCKETS.map(([name, lo, hi]) => [`  volume ${name}`, xs.filter(o => o.perDay >= lo && o.perDay < hi)] as [string, Obs[]]),
];

console.log(`# Backtest output\n\nData: ${first} to ${day(Date.parse(today) - DAY)} (${D} days), ${series.length} item × city series, ` +
  `${obs.length.toLocaleString('en-US')} observations (≥ 10 traded days in the last 28, ≥ 1 in the last 7).\n`);

console.log(`## 1. Sell-price anchors → average price realized over the next ${H} days\n\nCells: median |error| / median signed error (bias; + = predicted too high).\n`);
const ANCHORS = { last: 'Last day', mean7: '7-day mean', med7: '7-day median', med: '28-day median', clamp: 'Median clamped to 7-day range' } as const;
const keys = Object.keys(ANCHORS) as (keyof typeof ANCHORS)[];
const priced = obs.filter(o => o.futN > 0);
const errCell = (xs: Obs[], k: keyof typeof ANCHORS) => {
  const e = xs.map(o => o[k] / o.fut - 1);
  return `${pct(median(e.map(Math.abs)))} / ${pct(median(e))}`;
};
table(['Group', 'N', ...keys.map(k => ANCHORS[k])], groups(priced).map(([g, xs]) => [g, num(xs.length), ...keys.map(k => errCell(xs, k))]));

console.log('By how far the last day sits from the 28-day median (steady markets only):\n');
const st = priced.filter(steady), gap = (o: Obs) => o.last / o.med - 1;
table(['Last day vs median', 'N', ...keys.map(k => ANCHORS[k])], ([
  ['below −10%', st.filter(o => gap(o) <= -0.1)], ['within ±10%', st.filter(o => Math.abs(gap(o)) < 0.1)], ['above +10%', st.filter(o => gap(o) >= 0.1)],
] as [string, Obs[]][]).map(([g, xs]) => [g, num(xs.length), ...keys.map(k => errCell(xs, k))]));

const bySeries = new Map<string, Obs[]>();
for (const o of st) bySeries.set(o.key, [...bySeries.get(o.key) ?? [], o]);
const wins = Object.fromEntries(keys.map(k => [k, 0]));
let nSeries = 0;
for (const xs of bySeries.values()) {
  if (xs.length < 30) continue;
  nSeries++;
  const best = keys.reduce((a, k) => median(xs.map(o => Math.abs(o[k] / o.fut - 1))) < median(xs.map(o => Math.abs(o[a] / o.fut - 1))) ? k : a);
  wins[best]++;
}
console.log(`Lowest median error per series (steady markets, ${nSeries} series with ≥ 30 observations): ` +
  keys.map(k => `${ANCHORS[k]} ${pct(wins[k] / nSeries, 0)}`).join(', ') + '.\n');

console.log('Trust test (inLine()): how often it would call the next traded day\'s real average price untrusted (steady markets):\n');
const flags = (xs: Obs[], center: (o: Obs) => number) =>
  pct(share(xs, o => !inLine(o.next, { perDay: o.perDay, avg: o.mean7, median: Math.round(center(o)), mad: Math.round(o.mad * 10) / 10 })));
table(['Last day vs median', 'N', 'flagged (band around the median, the app)', '… around the 7-day mean', '… around the 7-day median'], ([
  ['all', st], ['below −10%', st.filter(o => gap(o) <= -0.1)], ['within ±10%', st.filter(o => Math.abs(gap(o)) < 0.1)], ['above +10%', st.filter(o => gap(o) >= 0.1)],
] as [string, Obs[]][]).map(([g, xs]) => [g, num(xs.length), flags(xs, o => o.med), flags(xs, o => o.mean7), flags(xs, o => o.med7)]));

console.log(`## 2. Sizing → units actually traded over the next ${H} days\n\nPredicted market = ${H} × 7-day mean daily volume. ` +
  `ratio = actual / predicted. "Needs more than the share" = ratio < 1, the same for every share.\n`);
table(['Group', 'N', 'median ratio', '25th pct ratio', 'ratio < 1', 'ratio < 0.5', 'nothing traded'], groups(obs).map(([g, xs]) => {
  const r = xs.map(o => o.futN / (H * o.perDay));
  return [g, num(xs.length), r.length ? median(r).toFixed(2) : '–', r.length ? quantile(r, 0.25).toFixed(2) : '–',
    pct(share(r, x => x < 1)), pct(share(r, x => x < 0.5)), pct(share(xs, o => !o.futN))];
}));
console.log('Share of the next days\' real volume the batch needs (steady markets):\n');
const sty = obs.filter(steady);
table(['Share assumed', 'median needed', '90th pct needed', 'needs > 2× the share', 'needs > 50% of the market', 'needs > 100%'], SHARES.map(sh => {
  const need = sty.map(o => o.futN ? sh * H * o.perDay / o.futN : Infinity);
  return [pct(sh, 0), pct(median(need)), pct(quantile(need, 0.9)), pct(share(need, x => x > 2 * sh)), pct(share(need, x => x > 0.5)), pct(share(need, x => x > 1))];
}));
console.log('Which daily-volume estimate predicts the next days\' volume best (steady markets, days with trades):\n');
const traded = sty.filter(o => o.futN > 0);
table(['Estimate × ' + H, 'typical miss (× or ÷)', 'overshoots'], ([['7-day mean (the app)', 'perDay'], ['7-day median', 'vol7med'], ['28-day median', 'vol28']] as const).map(([name, k]) => {
  const l = traded.filter(o => o[k] > 0).map(o => Math.log(H * o[k] / o.futN));
  return [name, '×' + Math.exp(median(l.map(Math.abs))).toFixed(2), pct(share(l, x => x > 0))];
}));

console.log('## 3. Volatility: stdev of daily log changes (the app) vs 1.4826 × MAD of them\n');
const vo = obs.filter(o => Number.isFinite(o.sd)), vs = vo.filter(steady);
const off = (o: Obs) => o.rob === 0 || o.sd / o.rob > 3 || o.rob / o.sd > 3;
table(['Group', 'N', 'median σ sd', 'median σ MAD', 'differ > 3×', 'sd > 3× MAD', 'MAD > 3× sd', 'σ sd = 0', 'σ MAD = 0'],
  ([['All eligible', vo], ['Steady', vs]] as [string, Obs[]][]).map(([g, xs]) => [g, num(xs.length), pct(median(xs.map(o => o.sd))), pct(median(xs.map(o => o.rob))),
    pct(share(xs, off)), pct(share(xs, o => o.sd > 3 * o.rob)), pct(share(xs, o => o.rob > 3 * o.sd)), pct(share(xs, o => o.sd === 0)), pct(share(xs, o => o.rob === 0))]));
const vr = vs.filter(o => Number.isFinite(o.rv)), abserr = (o: Obs) => Math.abs(o.clamp / o.fut - 1);
const sdOff = vr.filter(o => o.rob > 0 && o.sd > 3 * o.rob);
console.log(`Does it predict what comes next? Steady markets, N = ${num(vr.length)}. Realized σ = RMS of the daily log changes from day t to t+${H}.\n`);
table(['', 'σ sd', 'σ MAD'], [
  ['Spearman ρ with realized σ', spearman(vr.map(o => o.sd), vr.map(o => o.rv)).toFixed(3), spearman(vr.map(o => o.rob), vr.map(o => o.rv)).toFixed(3)],
  ['Spearman ρ with the clamped anchor\'s |error|', spearman(vr.map(o => o.sd), vr.map(abserr)).toFixed(3), spearman(vr.map(o => o.rob), vr.map(abserr)).toFixed(3)],
  ['next move beyond 2σ (4.6% if σ were right and moves normal)', pct(share(vr, o => Math.abs(Math.log(o.next / o.last)) > 2 * o.sd)), pct(share(vr, o => Math.abs(Math.log(o.next / o.last)) > 2 * o.rob))],
  ['next move beyond 1σ (31.7% if normal)', pct(share(vr, o => Math.abs(Math.log(o.next / o.last)) > o.sd)), pct(share(vr, o => Math.abs(Math.log(o.next / o.last)) > o.rob))],
  ['median realized σ ÷ median σ',(median(vr.map(o => o.rv)) / median(vr.map(o => o.sd))).toFixed(2), (median(vr.map(o => o.rv)) / median(vr.map(o => o.rob))).toFixed(2)],
  [`where sd > 3× MAD (N = ${num(sdOff.length)}): median σ`, pct(median(sdOff.map(o => o.sd))), pct(median(sdOff.map(o => o.rob)))],
  ['…and the median realized σ there', pct(median(sdOff.map(o => o.rv))), ''],
]);

const capF = Math.sqrt(0.15 * H);   // q / V at the batch cap: share × days
console.log(`## 4. Square-root impact at the batch cap (15% × ${H} days → σ × ${capF.toFixed(3)}), steady markets\n`);
table(['σ used', 'median impact', '90th pct impact', 'share of obs ≥ 5%'], ([['sd (the app; 0 → 6% default)', 'sd'], ['MAD', 'rob']] as const).map(([name, k]) => {
  const imp = vs.map(o => (o[k] || 0.06) * capF);
  return [name, pct(median(imp)), pct(quantile(imp, 0.9)), pct(share(imp, x => x >= 0.05))];
}));
console.log(`For scale: the clamped anchor's median |error| on steady markets is ${pct(median(st.map(abserr)))}.\n`);
console.log('Does a big-volume day move that day\'s price more? |log change| from the previous traded day, in units of that market\'s σ MAD:\n');
const VB = [[0, 0.5], [0.5, 1], [1, 2], [2, 4], [4, Infinity]].map(([lo, hi]) => ({ lo, hi, xs: spikes.filter(s => s.x >= lo && s.x < hi) }));
const refX = median(VB[2].xs.map(s => s.x)), refY = median(VB[2].xs.map(s => s.y));   // the law's curve, pinned to the 1–2 row
table(['Day\'s volume ÷ 7-day mean', 'N', 'median |move| / σ', 'square-root law, pinned to the 1–2 row'], VB.map(({ lo, hi, xs }) =>
  [`${lo}–${hi === Infinity ? '∞' : hi}`, num(xs.length), median(xs.map(s => s.y)).toFixed(2), (refY * Math.sqrt(median(xs.map(s => s.x)) / refX)).toFixed(2)]));
console.log(`Spearman ρ (volume ratio, |move|): ${spearman(spikes.map(s => s.x), spikes.map(s => s.y)).toFixed(3)}, N = ${num(spikes.length)}.\n`);

console.log('## Cases from the checks\n');
for (const key of ['T4_PLANKS_LEVEL1@1|Lymhurst', 'T5_PLANKS_LEVEL1@1|Fort Sterling']) {
  const s = series.find(x => x.key === key);
  if (!s) continue;
  const v = view(s, D - 1);
  console.log(`- ${key}, last day: last ${num(v.last)}, 7-day mean ${num(v.mean7)}, median ${num(v.med)}, clamped ${num(v.clamp)}, MAD ${pct(v.mad / v.med)} of the median, σ sd ${pct(v.sd)}, σ MAD ${pct(v.rob)}, ${num(v.perDay)}/day`);
}
