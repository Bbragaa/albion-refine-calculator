<script lang="ts">
  let { value = $bindable(), label, step = 1, min = 0, max }: { value: number; label: string; step?: number; min?: number; max?: number } = $props();
  const id = 'n' + Math.random().toString(36).slice(2, 8);
</script>

<div class="row">
  <label for={id}>{label}</label>
  <input {id} type="number" {min} {max} {step} value={value} oninput={e => (value = +e.currentTarget.value || 0)} />
</div>
