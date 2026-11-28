<script lang="ts">
  import { RES_KEYS, RING, type ResKey } from '../core/game.ts';
  import { DEFAULT_SETTINGS } from '../core/settings.ts';
  import { capacity } from '../core/calc.ts';
  import { settings, t } from '../lib/state.svelte.ts';
  import { money } from '../lib/format.ts';
  import Num from './Num.svelte';
  import Seg from './Seg.svelte';
  import Toggle from './Toggle.svelte';

  const resOptions = $derived(RES_KEYS.map(k => [k, t(`res.${k}`)] as [ResKey, string]));
  const reset = () => Object.assign(settings, structuredClone(DEFAULT_SETTINGS));
</script>

<div class="cards settings">
  <section class="card">
    <h2>{t('set.you')}</h2>
    <Toggle bind:checked={settings.premium} label={t('premium')} />
    <Num label={t('budget')} bind:value={settings.budget} step={10000} />
    <p class="hint">= {money(settings.budget)}</p>
    <Toggle bind:checked={settings.focus} label={t('useFocus')} />
    <Num label={t('focusAvail')} bind:value={settings.focusAvail} step={100} />
    <Num label={t('focusRed')} bind:value={settings.focusRed} max={99} />
    <p class="hint">{t('focusRedHint')}</p>
    <span class="label">{t('dailyBonus')}</span>
    <Seg label={t('dailyBonus')} bind:value={settings.daily} options={[[0, t('none')], [10, '+10%'], [20, '+20%']]} />
    <div class="row"><label for="dailyRes">{t('dailyFor')}</label>
      <select id="dailyRes" bind:value={settings.dailyRes}>{#each resOptions as [v, l] (v)}<option value={v}>{l}</option>{/each}</select>
    </div>
    <p class="hint">{t('dailyHint')}</p>
  </section>

  <section class="card">
    <h2>{t('set.market')}</h2>
    <span class="label">{t('prices')}</span>
    <Seg label={t('prices')} bind:value={settings.basis} options={[['live', t('basisLive')], ['safe', t('basisSafe')]]} />
    <p class="hint">{t('basisHint')}</p>
    <span class="label">{t('buying')}</span>
    <Seg label={t('buying')} bind:value={settings.buyMode} options={[['direct', t('instantBuy')], ['order', t('buyOrder')]]} />
    <span class="label">{t('selling')}</span>
    <Seg label={t('selling')} bind:value={settings.sellMode} options={[['order', t('sellOrder')], ['direct', t('instantSell')]]} />
    <p class="hint">{t('taxHint', { tax: settings.premium ? 4 : 8 })}</p>
    <Num label={t('minMargin')} bind:value={settings.minMargin} max={90} />
    <Num label={t('share')} bind:value={settings.share} max={100} />
    <Num label={t('maxDays')} bind:value={settings.maxDays} />
    <p class="hint">{t('shareHint')}</p>
    <span class="label">{t('stationFees')}</span>
    {#each RING as c (c)}<Num label={c} bind:value={settings.fees[c]} step={10} />{/each}
    <p class="hint">{t('feesHint')}</p>
  </section>

  <section class="card">
    <h2>{t('set.transport')}</h2>
    <Num label={t('maxLoad')} bind:value={settings.maxLoad} step={10} />
    <p class="hint">{t('maxLoadHint')}</p>
    <Num label={t('gearKg')} bind:value={settings.gearKg} step={10} />
    <p class="hint">{t('gearHint')}</p>
    <Toggle bind:checked={settings.pie} label={t('pie')} />
    <Num label={t('pieCost')} bind:value={settings.pieCost} step={100} />
    <Toggle bind:checked={settings.over} label={t('overload')} />
    <p class="hint">{capacity(settings) > 0 ? t('capNote', { kg: money(capacity(settings)) }) : t('setMaxLoad')}</p>
    <Toggle bind:checked={settings.tpBack} label={t('tpBack')} />
    <Num label={t('tpCost')} bind:value={settings.tpCost} step={1000} />
    <p class="hint">{t('tpBackHint')}</p>
    <span class="label">{t('backpacks')}</span>
    <div class="bp-grid">
      {#each RES_KEYS as k (k)}
        <label>{t(`res.${k}`)}
          <select bind:value={settings.backpacks[k]}>{#each [0, 4, 5, 6, 7, 8] as tier (tier)}<option value={tier}>{tier ? 'T' + tier : '—'}</option>{/each}</select>
        </label>
      {/each}
    </div>
    <p class="hint">{t('backpackHint')}</p>
    <Num label={t('stepMin')} bind:value={settings.stepMin} />
    <p class="hint">{t('ringHint')}</p>
  </section>
</div>
<button type="button" class="btn ghost" onclick={reset}>{t('resetSettings')}</button>
