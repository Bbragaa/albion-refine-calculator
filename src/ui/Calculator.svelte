<script lang="ts">
  import { BONUS_CITY, CITIES, RES_KEYS, nameOf, recipesOf, tierLabel, type Recipe, type ResKey } from '../core/game.ts';
  import { BEST, batch, breakEven, haul, haulWith, rounds, steady, trustworthy, unit, type Quote } from '../core/calc.ts';
  import { calc, ctx, overrides, settings, t, ui } from '../lib/state.svelte.ts';
  import { age, money, one, pct, signed, tone } from '../lib/format.ts';
  import Seg from './Seg.svelte';

  const recipes = $derived(recipesOf(calc.res));
  const r = $derived(recipes.find(x => x.t === calc.t && x.e === calc.e) ?? recipes[0]);
  const city = (opt: string) => (opt === '=' ? refineCity : opt);
  const refineCity = $derived(calc.refine === BEST ? BONUS_CITY[calc.res] : calc.refine);
  const qty = $derived(Math.max(0, Math.floor(calc.qty || 0)));
  const u = $derived(unit(ctx(), r, refineCity, city(calc.buy), city(calc.sell), qty));
  const b = $derived(batch(u, qty));
  const h = $derived(haul(ctx(), u, b));
  const profit = $derived(b.profit - h.pieCost - h.tpCost);
  const invest = $derived(b.invest + h.pieCost + h.tpCost);
  // is it worth loading past 100%? compare both ways regardless of the current setting
  const hNormal = $derived(haulWith(ctx(), u, b, false));
  const hOver = $derived(haulWith(ctx(), u, b, true));
  const perHour = (hh: typeof h) => (hh.hours > 0 ? `${money((b.profit - hh.pieCost - hh.tpCost) / hh.hours)}/h` : '—');
  // stacked refining: what the lower-tier input costs if you refine it yourself here
  const lowerRecipe = $derived(r.low ? recipes.find(x => x.out === r.low) : undefined);
  const make = $derived(lowerRecipe ? unit(ctx(), lowerRecipe, refineCity, city(calc.buy), city(calc.sell), b.used * u.lowQ) : null);
  const canMake = $derived(!!make && !make.raw.missing && !make.low?.missing && !!u.low && !u.low.missing);

  const outName = (x: Recipe) => x.amount > 1 ? `${nameOf(x.out, ui.lang)} ← ${nameOf(x.raw, ui.lang)}` : nameOf(x.out, ui.lang);
  const cityOptions = (side: 'buy' | 'sell'): [string, string][] =>
    [['=', t('sameAsRefine')], [BEST, side === 'buy' ? t('cheapestCity') : t('bestCity')], ...CITIES.map(c => [c, c] as [string, string])];

  function pickRes(res: ResKey) {
    calc.res = res;
    calc.refine = BEST;
    if (!recipesOf(res).some(x => x.t === calc.t && x.e === calc.e)) calc.e = 0;
  }
  function pickItem(value: string) {
    const [tt, ee] = value.split('.').map(Number);
    calc.t = tt; calc.e = ee;
  }
  function setPrice(q: Quote, value: string) {
    const v = parseFloat(value);
    if (isNaN(v)) delete overrides[q.key]; else overrides[q.key] = v;
  }
  const useAllFocus = () => { settings.focus = true; calc.qty = Math.floor(settings.focusAvail / u.focusU); };
  const tripTxt = (far: boolean, n: number, steps: number) => !far ? t('sameCity')
    : !h.safe ? t('offRing')
    : t('trips', { n, hop: t(steps === 1 ? 'nextDoor' : 'farSide'), min: steps * settings.stepMin });
</script>

{#snippet priceRow(label: string, q: Quote, side: 'buy' | 'sell')}
  <div class="row price">
    <label for={q.key}>{label}<small>{t(side === 'buy' ? 'buyIn' : 'sellIn', { city: q.city })}</small></label>
    <div class="pricebox">
      <input id={q.key} type="number" min="0" value={q.missing ? '' : Math.round(q.p)} oninput={e => setPrice(q, e.currentTarget.value)} />
      <small>
        {#if q.missing}<span class="old">{t('noData')}</span>
        {:else if q.avgFallback}<span class="old">{t('avgFallback')}</span>
        {:else if q.capped}<span class="stale">{t('capped')}</span>
        {:else if q.manual}{t('yourPrice')} · <button type="button" class="link" onclick={() => delete overrides[q.key]}>{t('useMarket')}</button>
        {:else}
          <span class={age(q.ts).cls}>{age(q.ts).txt}</span>
          {#if !trustworthy(q)} · <span class="old">{t('unreliable')}</span>{/if}
          {#if !steady(q)} · <span class="stale">{t('fewDays', { n: q.days ?? 0 })}</span>{/if}
        {/if}
        {#if q.avg && !q.avgFallback} · {t('avg7', { p: money(q.avg) })}{/if}
      </small>
    </div>
  </div>
{/snippet}

<section class="card">
  <Seg label={t('resource')} value={calc.res} onchange={pickRes} options={RES_KEYS.map(k => [k, t(`res.${k}`)] as [ResKey, string])} />
  <div class="fields">
    <label class="field wide">{t('item')}
      <select value={`${r.t}.${r.e}`} onchange={e => pickItem(e.currentTarget.value)}>
        {#each recipes as x (x.out + x.raw)}<option value={`${x.t}.${x.e}`}>{tierLabel(x.t, x.e)} · {outName(x)}</option>{/each}
      </select>
    </label>
    <label class="field">{t('howMany')}
      <input type="number" min="0" value={calc.qty} oninput={e => (calc.qty = +e.currentTarget.value || 0)} />
    </label>
    <label class="field">{t('buyCity')}
      <select bind:value={calc.buy}>{#each cityOptions('buy') as [v, l] (v)}<option value={v}>{l}</option>{/each}</select>
    </label>
    <label class="field">{t('refineCity')}
      <select bind:value={calc.refine}>
        <option value={BEST}>{t('bestRefineCity')}</option>
        {#each CITIES as c (c)}<option value={c}>{c}</option>{/each}
      </select>
    </label>
    <label class="field">{t('sellCity')}
      <select bind:value={calc.sell}>{#each cityOptions('sell') as [v, l] (v)}<option value={v}>{l}</option>{/each}</select>
    </label>
  </div>
  <p class="hint">
    {#if BONUS_CITY[calc.res] === refineCity}<span class="chip pos">{t('cityBonus')}</span>{:else}{t('noCityBonus', { city: BONUS_CITY[calc.res] })}{/if}
    {#if settings.dailyRes === calc.res && settings.daily}<span class="chip pos">{t('dailyChip', { n: settings.daily })}</span>{/if}
    <button type="button" class="link" onclick={useAllFocus}>{t('useAllFocus', { n: money(Math.floor(settings.focusAvail / u.focusU)) })}</button>
  </p>
  <div class="prices">
    {@render priceRow(nameOf(r.raw, ui.lang), u.raw, 'buy')}
    {#if u.low && r.low}
      {@render priceRow(nameOf(r.low, ui.lang), u.low, 'buy')}
      {#if canMake && make}
        <p class="hint make {make.costN < u.low.p * (1 + (settings.buyMode === 'order' ? 0.025 : 0)) ? 'pos' : ''}">{t('makeIt', { p: money(make.costN) })}</p>
      {/if}
    {/if}
    {@render priceRow(nameOf(r.out, ui.lang), u.out, 'sell')}
  </div>
</section>

<section class="card result" aria-live="polite">
  <div class="result-head">
    <div>
      <div class="eyebrow">{t('refineN', { n: money(qty) })}</div>
      <h2>{tierLabel(r.t, r.e)} {outName(r)}</h2>
    </div>
    <div class="big">
      <span class="lbl">{t('profit')}</span>
      <span class="v {u.missing ? 'muted' : tone(profit)}">{u.missing ? '—' : signed(profit)}</span>
      <span class="sub">{u.missing ? t('fillMissing') : t('onInvested', { inv: money(invest), roi: invest ? pct(profit / invest) : '—' })}</span>
    </div>
  </div>
  <ul class="shop">
    <li>{t('buyLine', { n: money(h.nRaw), item: nameOf(r.raw, ui.lang), city: u.raw.city })}</li>
    {#if r.low && u.low}<li>{t('buyLine', { n: money(h.nLow), item: nameOf(r.low, ui.lang), city: u.low.city })}</li>{/if}
    <li>{t('stepRefine', { n: money(qty), city: refineCity })}</li>
    <li>{t('sellLine', { n: money(qty), item: nameOf(r.out, ui.lang), city: u.out.city })}</li>
    <li class="muted">{t('roundsLine', { n: rounds(b), out: nameOf(r.out, ui.lang), q: money(qty) })}</li>
  </ul>
  {#if settings.focus && b.nq > 0}<p class="warn">{t('focusShort', { f: money(b.fq), n: money(b.nq), rrr: pct(u.rrrN) })}</p>{/if}
  {#if h.longLeg}<p class="warn">{t('pieWarn')}</p>{/if}
</section>

<details class="card math">
  <summary>{t('showMath')}</summary>
  <div class="math-grid">
    <dl>
      <dt>{t('returnRate')}</dt><dd>{settings.focus ? pct(u.rrrF) + ' / ' : ''}{pct(u.rrrN)}</dd>
      <dt>{t('materials')}</dt><dd>{money(b.used * u.matGross)}</dd>
      <dt>{t('stationFee', { fee: money(settings.fees[refineCity] ?? 960) })}</dt><dd>{money(qty * u.fee)}</dd>
      {#if h.pies}<dt>{t('pies', { n: h.pies })}</dt><dd>{money(h.pieCost)}</dd>{/if}
      {#if h.tpCost}<dt>{t('tpBackCost', { n: h.tIn + h.tOut })}</dt><dd>{money(h.tpCost)}</dd>{/if}
      <dt><b>{t('youSpend')}</b></dt><dd><b>{money(invest)}</b></dd>
      <dt>{t('saleValue')}</dt><dd>{money(qty * u.out.p)}</dd>
      <dt>{t('marketFees', { p: pct(u.sellCut) })}</dt><dd>−{money(qty * u.out.p * u.sellCut)}</dd>
      <dt><b>{t('youReceive')}</b></dt><dd><b>{money(qty * u.net)}</b></dd>
      <dt><b>{t('profit')}</b></dt><dd class={tone(profit)}><b>{u.missing ? '—' : money(profit)}</b></dd>
      <dt>{t('perUnit')}</dt><dd>{qty && !u.missing ? money(profit / qty) : '—'}</dd>
      <dt>{t('breakEven')}</dt><dd>{u.missing ? '—' : (settings.focus ? money(breakEven(u.costF, u.sellCut)) + ' / ' : '') + money(breakEven(u.costN, u.sellCut))}</dd>
      <dt>{t('focusUsed')}</dt><dd>{settings.focus ? `${money(b.fq * u.focusU)} / ${money(settings.focusAvail)}` : t('none')}</dd>
      <dt>{t('silverPerFocus')}</dt><dd>{one((u.costN - u.costF) / u.focusU)}</dd>
    </dl>
    <dl>
      <dt>{t('materialsWeigh')}{h.backpack ? ` (${t('backpackOn')})` : ''}</dt><dd>{money(h.inKg)} kg</dd>
      <dt>{u.raw.city} → {refineCity}</dt><dd>{tripTxt(h.buyFar, h.tIn, h.sIn)}</dd>
      <dt>{t('outputWeighs')}</dt><dd>{money(h.outKg)} kg</dd>
      <dt>{refineCity} → {u.out.city}</dt><dd>{tripTxt(h.sellFar, h.tOut, h.sOut)}</dd>
      {#if h.cap > 0}<dt>{t('oneTrip')}</dt><dd>{money(Math.floor(h.sets * u.rawQ))} + {money(Math.floor(h.sets * u.lowQ))}</dd>
      {:else if h.buyFar || h.sellFar}<dt class="stale">{t('setMaxLoad')}</dt><dd></dd>{/if}
      <dt>{t('stacks')}</dt><dd>{Math.ceil(h.nRaw / 999) + Math.ceil(h.nLow / 999)} / {Math.ceil(qty / 999)}</dd>
      {#if h.cap > 0 && (h.tIn > 0 || h.tOut > 0)}
        <dt>{t('loadNormal')}</dt><dd>{#if !settings.over}<b>{perHour(hNormal)}</b>{:else}{perHour(hNormal)}{/if}</dd>
        <dt>{t('loadOver')}</dt><dd>{#if settings.over}<b>{perHour(hOver)}</b>{:else}{perHour(hOver)}{/if}</dd>
      {/if}
    </dl>
  </div>
</details>
