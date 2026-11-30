<script lang="ts">
  import { RES_KEYS, RING, type ResKey } from '../core/game.ts';
  import { DEFAULT_SETTINGS } from '../core/settings.ts';
  import { settings, t } from '../lib/state.svelte.ts';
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
    <span class="label">{t('stationFees')}</span>
    {#each RING as c (c)}<Num label={c} bind:value={settings.fees[c]} step={10} />{/each}
    <p class="hint">{t('feesHint')}</p>
  </section>

</div>
<button type="button" class="btn ghost" onclick={reset}>{t('resetSettings')}</button>
