<script lang="ts">
  import { untrack } from 'svelte';
  import { SERVERS, type Server } from './core/market.ts';
  import { TABS, loadMarket, market, refresh, t, ui, type Tab } from './lib/state.svelte.ts';
  import { age } from './lib/format.ts';
  import Seg from './ui/Seg.svelte';
  import Calculator from './ui/Calculator.svelte';
  import Deals from './ui/Deals.svelte';
  import BuyHere from './ui/BuyHere.svelte';
  import Settings from './ui/Settings.svelte';

  const SERVER_NAMES: Record<Server, string> = { west: 'Americas', europe: 'Europe', east: 'Asia' };

  $effect(() => {   // on start and whenever the server changes
    ui.server;
    untrack(() => loadMarket());
  });
  $effect(() => {
    history.replaceState(null, '', '#' + ui.tab);
    document.documentElement.lang = ui.lang === 'pt' ? 'pt-BR' : 'en';
  });
  const onHash = () => { const tab = location.hash.slice(1) as Tab; if (TABS.includes(tab)) ui.tab = tab; };

  const status = $derived(
    market.busy ? t('updating')
    : market.error ? t(market.error)
    : market.m.at ? t('pricesFrom', { age: age(Math.round(market.m.at / 60000)).txt })
    : t('noPrices'),
  );
</script>

<svelte:window onhashchange={onHash} />

<header class="topbar">
  <div class="bar">
    <h1>Albion Refining</h1>
    <select aria-label={t('server')} bind:value={ui.server}>
      {#each SERVERS as s (s)}<option value={s}>{SERVER_NAMES[s]}</option>{/each}
    </select>
    <button type="button" class="btn" onclick={refresh} disabled={market.busy}>{t('update')}</button>
    <span class="status" class:old={!!market.error}>{status}</span>
    <Seg label={t('language')} bind:value={ui.lang} options={[['en', 'EN'], ['pt', 'PT']]} />
  </div>
  <nav class="tabs" aria-label={t('sections')}>
    {#each TABS as tab (tab)}
      <button type="button" class:on={ui.tab === tab} aria-current={ui.tab === tab ? 'page' : undefined} onclick={() => (ui.tab = tab)}>{t(`tab.${tab}`)}</button>
    {/each}
  </nav>
</header>

<main>
  {#if ui.tab === 'calc'}<Calculator />
  {:else if ui.tab === 'deals'}<Deals />
  {:else if ui.tab === 'buy'}<BuyHere />
  {:else}<Settings />{/if}
</main>

<footer>
  <p>{t('footer')}</p>
</footer>
