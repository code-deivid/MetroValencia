<script setup lang="ts">
/** Edge-attached panel that slides on transform only; `inert` while hidden. */
defineProps<{ side: 'left' | 'right'; open: boolean; label: string }>()
</script>

<template>
  <aside
    class="side-panel"
    :class="[`side-panel--${side}`, { 'is-open': open }]"
    :aria-label="label"
    :inert="!open"
    :aria-hidden="!open"
  >
    <slot />
  </aside>
</template>

<style scoped lang="scss">
.side-panel {
  position: absolute;
  top: 0;
  bottom: 0;
  z-index: 20;
  display: flex;
  flex-direction: column;
  background: var(--paper);
  overflow: hidden;
  transition:
    transform var(--dur-panel) var(--ease-out),
    visibility 0s linear var(--dur-panel);
  visibility: hidden;

  &.is-open {
    transform: none;
    visibility: visible;
    transition:
      transform var(--dur-panel) var(--ease-out),
      visibility 0s;
  }

  &--left {
    left: 0;
    width: var(--panel-left-w);
    border-right: var(--rule) solid var(--rule-color);
    transform: translateX(-100%);
    box-shadow: 1px 0 0 rgb(0 0 0 / 0.02);
  }

  &--right {
    right: 0;
    width: var(--panel-right-w);
    border-left: var(--rule) solid var(--rule-color);
    transform: translateX(100%);
  }
}
</style>
