<script setup lang="ts">
defineProps<{
  label: string
  pressed?: boolean
  size?: 'md' | 'sm'
}>()
</script>

<template>
  <button
    type="button"
    class="icon-button"
    :class="`icon-button--${size ?? 'md'}`"
    :aria-label="label"
    :title="label"
    :aria-pressed="pressed"
  >
    <slot />
  </button>
</template>

<style scoped lang="scss">
@use '@/styles/tokens' as *;

.icon-button {
  display: inline-grid;
  place-items: center;
  width: var(--control-size);
  height: var(--control-size);
  padding: 0;
  border: 0;
  border-radius: var(--radius-control);
  background: transparent;
  color: var(--ink);
  transition:
    background-color var(--dur-fast) ease,
    transform var(--dur-press) var(--ease-out);

  @include hover {
    background: var(--hover-wash);
  }

  &:active {
    background: var(--press-wash);
    transform: scale(0.96);
  }

  &[aria-pressed='true'] {
    background: var(--selected-wash);
  }

  &:disabled {
    color: var(--ink-3);
    cursor: default;
    transform: none;
  }

  &--sm {
    width: 2rem;
    height: 2rem;
  }

  :deep(svg) {
    width: 1.125rem;
    height: 1.125rem;
    stroke-width: 1.75;
  }
}
</style>
