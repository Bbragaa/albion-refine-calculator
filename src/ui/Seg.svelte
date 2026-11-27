<script lang="ts" generics="T extends string | number">
  let { value = $bindable(), options, label, onchange }:
    { value: T; options: [T, string][]; label: string; onchange?: (v: T) => void } = $props();
</script>

<div class="seg" role="radiogroup" aria-label={label}>
  {#each options as [v, text] (v)}
    <button type="button" role="radio" aria-checked={value === v} class:on={value === v}
      onclick={() => { value = v; onchange?.(v); }}>{text}</button>
  {/each}
</div>
