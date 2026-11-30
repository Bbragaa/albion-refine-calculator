<script lang="ts">
  import { RECIPES, nameOf, tierLabel } from '../core/wood.ts';
  import { batch, breakEven, rounds, unit, type Quote } from '../core/calc.ts';
  import { calc, ctx, prices, settings, t, ui } from '../lib/state.svelte.ts';
  import { money, one, pct, signed, tone } from '../lib/format.ts';
  import NumInput from './NumInput.svelte';
  import Settings from './Settings.svelte';

  const r = $derived(RECIPES.find(x => x.t === calc.t && x.e === calc.e) ?? RECIPES[0]);
  const qty = $derived(Math.max(0, Math.floor(calc.qty || 0)));
  const u = $derived(unit(ctx(), r));
  const b = $derived(batch(u, qty));
  const nRaw = $derived(Math.ceil(b.used * u.rawQ));
  const nLow = $derived(Math.ceil(b.used * u.lowQ));

  function pickItem(value: string) {
    const [tt, ee] = value.split('.').map(Number);
    calc.t = tt; calc.e = ee;
  }
  function setPrice(q: Quote, v: number | null) {
    if (v === null) delete prices[q.key]; else prices[q.key] = v;
  }
  const useAllFocus = () => { settings.focus = true; calc.qty = Math.floor(settings.focusAvail / u.focusU); };
</script>

{#snippet priceRow(id: string, q: Quote, side: 'buy' | 'sell')}
  <div class="row price">
    <label for={q.key}>{nameOf(id, ui.lang)}<small>{t(side === 'buy' ? 'buyIn' : 'sellIn')}</small></label>
    <div class="pricebox">
      <NumInput id={q.key} min="0" value={q.missing ? null : q.p} onvalue={v => setPrice(q, v)} />
      {#if q.missing}<small class="old">{t('noData')}</small>{/if}
    </div>
  </div>
{/snippet}

<section class="card">
  <div class="fields">
    <label class="field wide">{t('item')}
      <select value={`${r.t}.${r.e}`} onchange={e => pickItem(e.currentTarget.value)}>
        {#each RECIPES as x (x.out)}<option value={`${x.t}.${x.e}`}>{tierLabel(x.t, x.e)} · {nameOf(x.out, ui.lang)}</option>{/each}
      </select>
    </label>
    <label class="field">{t('howMany')}
      <NumInput min="0" value={calc.qty} onvalue={v => (calc.qty = v ?? 0)} />
    </label>
  </div>
  <p class="hint">
    {#if settings.fortSterling}<span class="chip pos">{t('cityBonus')}</span>{/if}
    {#if settings.daily}<span class="chip pos">{t('dailyChip', { n: settings.daily })}</span>{/if}
    <button type="button" class="link" onclick={useAllFocus}>{t('useAllFocus', { n: money(Math.floor(settings.focusAvail / u.focusU)) })}</button>
  </p>
  <div class="prices">
    {@render priceRow(r.raw, u.raw, 'buy')}
    {#if r.low && u.low}{@render priceRow(r.low, u.low, 'buy')}{/if}
    {@render priceRow(r.out, u.out, 'sell')}
  </div>
</section>

<section class="card result" aria-live="polite">
  <div class="result-head">
    <div>
      <div class="eyebrow">{t('refineN', { n: money(qty) })}</div>
      <h2>{tierLabel(r.t, r.e)} {nameOf(r.out, ui.lang)}</h2>
    </div>
    <div class="big">
      <span class="lbl">{t('profit')}</span>
      <span class="v {u.missing ? 'muted' : tone(b.profit)}">{u.missing ? '—' : signed(b.profit)}</span>
      <span class="sub">{u.missing ? t('fillMissing') : t('onInvested', { inv: money(b.invest), roi: b.invest ? pct(b.profit / b.invest) : '—' })}</span>
    </div>
  </div>
  <ul class="shop">
    <li>{t('buyLine', { n: money(nRaw), item: nameOf(r.raw, ui.lang) })}</li>
    {#if r.low}<li>{t('buyLine', { n: money(nLow), item: nameOf(r.low, ui.lang) })}</li>{/if}
    <li>{t('stepRefine', { n: money(qty) })}</li>
    <li>{t('sellLine', { n: money(qty), item: nameOf(r.out, ui.lang) })}</li>
    <li class="muted">{t('roundsLine', { n: rounds(b), out: nameOf(r.out, ui.lang), q: money(qty) })}</li>
  </ul>
  {#if settings.focus && b.nq > 0}<p class="warn">{t('focusShort', { f: money(b.fq), n: money(b.nq), rrr: pct(u.rrrN) })}</p>{/if}
</section>

<details class="card math">
  <summary>{t('showMath')}</summary>
  <div class="math-grid">
    <dl>
      <dt>{t('returnRate')}</dt><dd>{settings.focus ? pct(u.rrrF) + ' / ' : ''}{pct(u.rrrN)}</dd>
      <dt>{t('materials')}</dt><dd>{money(b.used * u.matGross)}</dd>
      <dt>{t('stationFee', { fee: money(settings.fee) })}</dt><dd>{money(qty * u.fee)}</dd>
      <dt><b>{t('youSpend')}</b></dt><dd><b>{money(b.invest)}</b></dd>
      <dt>{t('saleValue')}</dt><dd>{money(qty * u.out.p)}</dd>
      <dt>{t('marketFees', { p: pct(u.sellCut) })}</dt><dd>−{money(qty * u.out.p * u.sellCut)}</dd>
      <dt><b>{t('youReceive')}</b></dt><dd><b>{money(qty * u.net)}</b></dd>
      <dt><b>{t('profit')}</b></dt><dd class={tone(b.profit)}><b>{u.missing ? '—' : money(b.profit)}</b></dd>
      <dt>{t('perUnit')}</dt><dd>{qty && !u.missing ? money(b.profit / qty) : '—'}</dd>
      <dt>{t('breakEven')}</dt><dd>{u.missing ? '—' : (settings.focus ? money(breakEven(u.costF, u.sellCut)) + ' / ' : '') + money(breakEven(u.costN, u.sellCut))}</dd>
      <dt>{t('focusPerPlank', { base: money(r.focus) })}</dt><dd>{one(u.focusU)}</dd>
      <dt>{t('focusUsed')}</dt><dd>{settings.focus ? `${money(b.fq * u.focusU)} / ${money(settings.focusAvail)}` : t('none')}</dd>
      <dt>{t('silverPerFocus')}</dt><dd>{one((u.costN - u.costF) / u.focusU)}</dd>
    </dl>
  </div>
</details>

<Settings />
