<script setup lang="ts" generic="T extends string">
/**
 * Radio-group semantics (one choice), arrow keys move the selection, roving tabindex.
 */
const props = defineProps<{
  label: string
  options: ReadonlyArray<{ value: T; label: string; disabled?: boolean }>
  size?: 'md' | 'sm'
  /** `contrast`: the chosen option is filled with ink (floating map switches). */
  tone?: 'default' | 'contrast'
}>()
const model = defineModel<T>({ required: true })

function move(event: KeyboardEvent, delta: number) {
  const enabled = props.options.filter((o) => !o.disabled)
  const index = enabled.findIndex((o) => o.value === model.value)
  const next = enabled[(index + delta + enabled.length) % enabled.length]
  if (!next) return
  model.value = next.value
  const group = (event.currentTarget as HTMLElement).closest('[role="radiogroup"]')
  requestAnimationFrame(() =>
    group?.querySelector<HTMLElement>(`[data-value="${CSS.escape(next.value)}"]`)?.focus(),
  )
}
</script>

<template>
  <div
    class="segmented"
    :class="[`segmented--${size ?? 'md'}`, { 'segmented--contrast': tone === 'contrast' }]"
    role="radiogroup"
    :aria-label="label"
  >
    <button
      v-for="option in options"
      :key="option.value"
      type="button"
      role="radio"
      class="segmented__option"
      :data-value="option.value"
      :aria-checked="model === option.value"
      :tabindex="model === option.value ? 0 : -1"
      :disabled="option.disabled"
      @click="model = option.value"
      @keydown.right.prevent="move($event, 1)"
      @keydown.down.prevent="move($event, 1)"
      @keydown.left.prevent="move($event, -1)"
      @keydown.up.prevent="move($event, -1)"
    >
      {{ option.label }}
    </button>
  </div>
</template>

<style scoped lang="scss">
@use '@/styles/tokens' as *;

.segmented {
  display: inline-flex;
  gap: 2px;
  padding: 2px;
  border-radius: var(--radius-control);
  background: var(--paper-sunk);
  box-shadow: inset 0 0 0 var(--rule) var(--rule-color);
}

.segmented__option {
  min-width: 2.75rem;
  height: 2rem;
  padding: 0 var(--space-3);
  border: 0;
  border-radius: calc(var(--radius-control) - 2px);
  background: transparent;
  color: var(--ink-2);
  font-size: var(--text-sm);
  font-weight: 500;
  white-space: nowrap;
  transition:
    background-color var(--dur-fast) ease,
    color var(--dur-fast) ease,
    box-shadow var(--dur-fast) ease;

  @include hover {
    color: var(--ink);
  }

  &[aria-checked='true'] {
    background: var(--paper-raised);
    color: var(--ink);
    font-weight: 600;
    box-shadow:
      0 0 0 var(--rule) var(--rule-color),
      0 1px 2px rgb(0 0 0 / 0.08);
  }

  &:disabled {
    color: var(--ink-3);
    cursor: not-allowed;
  }
}

.segmented--sm .segmented__option {
  height: 1.75rem;
  min-width: 2.25rem;
  padding: 0 var(--space-2);
  font-size: var(--text-xs);
}

.segmented--contrast {
  background: var(--paper-raised);
  box-shadow:
    0 0 0 var(--rule) var(--rule-color),
    var(--shadow-raised);

  .segmented__option[aria-checked='true'] {
    background: var(--ink);
    color: var(--paper-raised);
    box-shadow: none;
  }
}
</style>
