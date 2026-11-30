<script lang="ts">
  import { TABS, t, ui, type Tab } from './lib/state.svelte.ts';
  import Seg from './ui/Seg.svelte';
  import Calculator from './ui/Calculator.svelte';
  import Settings from './ui/Settings.svelte';

  $effect(() => {
    history.replaceState(null, '', '#' + ui.tab);
    document.documentElement.lang = ui.lang === 'pt' ? 'pt-BR' : 'en';
  });
  const onHash = () => { const tab = location.hash.slice(1) as Tab; if (TABS.includes(tab)) ui.tab = tab; };
</script>

<svelte:window onhashchange={onHash} />

<header class="topbar">
  <div class="bar">
    <h1>Albion Refining</h1>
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
  {:else}<Settings />{/if}
</main>

<footer>
  <p>{t('footer')}</p>
</footer>
