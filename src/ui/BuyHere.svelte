<script lang="ts">
  import { RING, nameOf, tierLabel } from '../core/game.ts';
  import { buyHere } from '../core/deals.ts';
  import { ctx, settings, t, ui } from '../lib/state.svelte.ts';
  import { compact, money, one, tone } from '../lib/format.ts';
  import Num from './Num.svelte';
  import { openInCalculator } from './open.ts';

  const ideas = $derived(buyHere(ctx(), ui.here, 10));
  const hop = (n: number) => t(n === 0 ? 'sameCity' : n === 1 ? 'nextDoor' : 'farSide');
  const fill = (hours: number) => hours < 1 ? t('fillSoon') : hours < 48 ? t('fillHours', { n: Math.round(hours) }) : t('fillDays', { n: one(hours / 24) });
</script>

<section class="card">
  <h2>{t('tab.buy')}</h2>
  <div class="fields">
    <label class="field">{t('imIn')}
      <select bind:value={ui.here}>{#each RING as c (c)}<option value={c}>{c}</option>{/each}</select>
    </label>
    <div class="field"><Num label={t('minMargin')} bind:value={settings.minMargin} max={90} /></div>
  </div>
  <p class="hint">{t('buyNote', { budget: compact(settings.budget) })}</p>
  {#if settings.maxLoad <= 0}<p class="warn">{t('setMaxLoad')}</p>{/if}
</section>

{#if !ideas.length}
  <p class="card hint">{t('noIdeas')}</p>
{/if}

<div class="cards list">
  {#each ideas as i (i.u.r.out + i.u.r.raw)}
    {@const r = i.u.r}
    <article class="card idea">
      <div class="idea-main">
        <div>
          <div class="eyebrow">{tierLabel(r.t, r.e)} → {nameOf(r.out, ui.lang)}</div>
          <h3>{t('placeOrder', { n: money(i.h.nRaw), item: nameOf(r.raw, ui.lang), p: money(i.order) })}</h3>
          <p class="hint">
            {t('maxPrice', { p: money(i.maxPrice) })} · {fill(i.fillHours)}
          </p>
        </div>
        <div class="idea-profit">
          <div class="deal-profit {tone(i.profit)}">{money(i.profit)}</div>
          <div class="hint">{t('perTrip', { p: money(i.perTrip) })}</div>
        </div>
      </div>
      <ul class="route">
        {#if r.low && i.u.low}<li>{t('lowFrom', { n: money(i.h.nLow), item: nameOf(r.low, ui.lang), city: i.u.low.city, p: money(i.u.low.p) })}</li>{/if}
        <li>{t('refineIn', { city: i.u.refine })} <span class="hop" class:far={i.h.sIn > 1}>{hop(i.h.sIn)}</span></li>
        <li>{t('sellAt', { n: money(i.b.qty), p: money(i.u.out.p), city: i.u.out.city })} <span class="hop" class:far={i.h.sOut > 1}>{hop(i.h.sOut)}</span></li>
      </ul>
      <button type="button" class="btn ghost" onclick={() => openInCalculator(i.u, i.b.qty, i.order)}>{t('openCalc')}</button>
    </article>
  {/each}
</div>
