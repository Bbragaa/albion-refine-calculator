<script lang="ts">
  import type { HTMLInputAttributes } from 'svelte/elements';
  // A number box that never rewrites what you're typing: `value` only shows while you're out of the field.
  // Each valid number goes to onvalue as you type; leaving the box empty sends null.
  let { value, onvalue, ...rest }: { value: number | null; onvalue: (v: number | null) => void }
    & Omit<HTMLInputAttributes, 'value'> = $props();
  let text = $state<string | null>(null);   // what's in the box while you're editing it
</script>

<input type="number" {...rest} value={text ?? value ?? ''}
  onfocus={e => (text = e.currentTarget.value)}
  oninput={e => { text = e.currentTarget.value; if (text !== '') onvalue(e.currentTarget.valueAsNumber); }}
  onblur={() => { if (text === '') onvalue(null); text = null; }} />
