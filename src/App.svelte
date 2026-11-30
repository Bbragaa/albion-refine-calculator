<script lang="ts">
  import { t, ui } from './lib/state.svelte.ts';
  import Seg from './ui/Seg.svelte';
  import Calculator from './ui/Calculator.svelte';

  $effect(() => { document.documentElement.lang = ui.lang === 'pt' ? 'pt-BR' : 'en'; });
</script>

<header class="topbar">
  <div class="bar">
    <h1>Albion Refining</h1>
    <Seg label={t('language')} bind:value={ui.lang} options={[['en', 'EN'], ['pt', 'PT']]} />
  </div>
</header>

<main>
  <Calculator />
</main>

<footer>
  <p>{t('footer')}</p>
</footer>
