<script lang="ts">
  import { nameOf, tierLabel } from '../core/game.ts';
  import { bestDeals, OVERHEAD_H } from '../core/deals.ts';
  import { ctx, settings, t, ui } from '../lib/state.svelte.ts';
  import { compact, money, one, pct, tone } from '../lib/format.ts';
  import Seg from './Seg.svelte';
  import { openInCalculator } from './open.ts';

  let showAll = $state(false);
  const deals = $derived(bestDeals(ctx(), ui.dealSort, 10));
  const shown = $derived(showAll ? deals : deals.slice(0, 3));
  const hop = (n: number) => t(n === 1 ? 'nextDoor' : 'farSide');
</script>

<section class="card">
  <div class="head">
    <h2>{t('tab.deals')}</h2>
    <Seg label={t('rankBy')} bind:value={ui.dealSort} options={[['profit', t('totalProfit')], ['hour', t('perHour')], ['day', t('perDayReturn')]]} />
  </div>
  <p class="hint">{t('dealsNote', { budget: compact(settings.budget), focus: settings.focus ? money(settings.focusAvail) : '0', min: settings.stepMin })}</p>
  {#if settings.maxLoad <= 0}<p class="warn">{t('setMaxLoad')}</p>{/if}
</section>

{#if !deals.length}
  <p class="card hint">{t('noDeals')}</p>
{/if}

<div class="cards">
  {#each shown as d, i (d.u.r.out + d.u.r.raw)}
    {@const r = d.u.r}
    <article class="card deal">
      <div class="deal-top"><span class="rank">#{i + 1}</span><span>{tierLabel(r.t, r.e)}</span></div>
      <h3>{nameOf(r.out, ui.lang)}{r.amount > 1 ? ` ← ${nameOf(r.raw, ui.lang)}` : ''}</h3>
      <div class="eyebrow">{t('totalProfit')}</div>
      <div class="deal-profit {tone(d.profit)}">{money(d.profit)}</div>
      {#if ui.dealSort !== 'profit'}
        <div class="hint"><b>{t('rankedBy', ui.dealSort === 'hour'
          ? { what: t('perHour'), v: money(d.perHour) }
          : { what: t('perDayReturn'), v: pct(d.time.perDay) })}</b></div>
      {/if}
      <div class="hint">{t('onInvested', { inv: money(d.invest), roi: pct(d.profit / d.invest) })}</div>
      <div class="hint">{t('dailyVolume', { vol: money(d.u.out.perDay), city: d.u.out.city })}</div>
      <div class="hint">{t('cycle', { days: one(d.time.days), sell: one(d.time.sellDays), r: pct(d.time.perDay) })}</div>
      <ol>
        <li>{t('stepBuy', { n: money(d.h.nRaw), item: nameOf(r.raw, ui.lang), city: d.u.raw.city, p: money(d.u.raw.p) })}</li>
        {#if r.low && d.u.low}<li>{t('stepBuy', { n: money(d.h.nLow), item: nameOf(r.low, ui.lang), city: d.u.low.city, p: money(d.u.low.p) })}</li>{/if}
        {#if d.h.buyFar}<li>{t('stepHaul', { city: d.u.refine, n: d.h.tIn, kg: money(d.h.inKg) })} <span class="hop" class:far={d.h.sIn > 1}>{hop(d.h.sIn)}</span></li>{/if}
        <li>{t('stepRefine', { n: money(d.b.qty), city: d.u.refine })}{d.b.fq ? ' ' + t('withFocus', { n: money(d.b.fq) }) : ''}</li>
        {#if d.h.sellFar}<li>{t('stepHaul', { city: d.u.out.city, n: d.h.tOut, kg: money(d.h.outKg) })} <span class="hop" class:far={d.h.sOut > 1}>{hop(d.h.sOut)}</span></li>{/if}
        <li>{t('stepSell', { p: money(d.u.out.p), city: d.u.out.city })}</li>
      </ol>
      <p class="hint">{t('timeLine', { h: one(OVERHEAD_H + d.h.hours), ph: money(d.perHour) })}{d.h.pies ? ' · ' + t('piesCounted', { n: d.h.pies }) : ''}{d.h.tpCost ? ' · ' + t('tpBackCost', { n: d.h.tIn + d.h.tOut }) : ''}</p>
      <button type="button" class="btn ghost" onclick={() => openInCalculator(d.u, d.b.qty)}>{t('openCalc')}</button>
    </article>
  {/each}
</div>

{#if deals.length > 3}
  <button type="button" class="btn ghost more" onclick={() => (showAll = !showAll)}>{showAll ? t('showLess') : t('showMore', { n: deals.length })}</button>
{/if}
