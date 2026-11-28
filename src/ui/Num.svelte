<script lang="ts">
  import NumInput from './NumInput.svelte';
  let { value = $bindable(), label, step = 1, min = 0, max }: { value: number; label: string; step?: number; min?: number; max?: number } = $props();
  const id = 'n' + Math.random().toString(36).slice(2, 8);
</script>

<div class="row">
  <label for={id}>{label}</label>
  <NumInput {id} {min} {max} {step} {value} onvalue={v => (value = v ?? 0)} />
</div>
