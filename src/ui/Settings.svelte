<script lang="ts">
  import { DEFAULT_SETTINGS } from '../core/settings.ts';
  import { settings, t } from '../lib/state.svelte.ts';
  import { SPEC_TIERS } from '../core/wood.ts';
  import Num from './Num.svelte';
  import NumInput from './NumInput.svelte';
  import Seg from './Seg.svelte';
  import Toggle from './Toggle.svelte';
  const reset = () => Object.assign(settings, structuredClone(DEFAULT_SETTINGS));
</script>

<div class="cards settings">
  <section class="card">
    <h2>{t('set.you')}</h2>
    <Toggle bind:checked={settings.premium} label={t('premium')} />
    <Toggle bind:checked={settings.focus} label={t('useFocus')} />
    <Num label={t('focusAvail')} bind:value={settings.focusAvail} step={100} />
    <span class="label">{t('spec')}</span>
    <div class="spec-grid">
      {#each SPEC_TIERS as tier (tier)}
        <label>T{tier}<NumInput min="0" max="100" value={settings.spec[tier] ?? 0} onvalue={v => (settings.spec[tier] = v ?? 0)} /></label>
      {/each}
    </div>
    <p class="hint">{t('specHint')}</p>
    <span class="label">{t('dailyBonus')}</span>
    <Seg label={t('dailyBonus')} bind:value={settings.daily} options={[[0, t('none')], [10, '+10%'], [20, '+20%']]} />
    <p class="hint">{t('dailyHint')}</p>
  </section>

  <section class="card">
    <h2>{t('set.market')}</h2>
    <span class="label">{t('buying')}</span>
    <Seg label={t('buying')} bind:value={settings.buyMode} options={[['direct', t('instantBuy')], ['order', t('buyOrder')]]} />
    <span class="label">{t('selling')}</span>
    <Seg label={t('selling')} bind:value={settings.sellMode} options={[['order', t('sellOrder')], ['direct', t('instantSell')]]} />
    <p class="hint">{t('taxHint', { tax: settings.premium ? 4 : 8 })}</p>
    <Toggle bind:checked={settings.fortSterling} label={t('fortSterling')} />
    <Num label={t('stationFees')} bind:value={settings.fee} step={10} />
    <p class="hint">{t('feesHint')}</p>
  </section>

</div>
<button type="button" class="btn ghost" onclick={reset}>{t('resetSettings')}</button>
