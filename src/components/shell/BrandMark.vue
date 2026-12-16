<script setup lang="ts">
/** Own mark: a trunk rail that branches from a node, drawn in ink (no line colours). */
defineProps<{ withWordmark?: boolean }>()
</script>

<template>
  <span class="brand">
    <svg class="brand__mark" viewBox="0 0 28 28" aria-hidden="true">
      <path d="M9 25V4" />
      <path d="M9 17c0-4.5 10-4.5 10-9V4" />
      <circle cx="9" cy="23.5" r="2.6" class="brand__node" />
      <circle cx="9" cy="9.5" r="2.6" class="brand__node brand__node--hollow" />
      <circle cx="19" cy="5.5" r="2.6" class="brand__node brand__node--hollow" />
    </svg>
    <span v-if="withWordmark" class="brand__word">
      <span class="brand__strong">MetroVLC</span><span class="brand__light">Explorer</span>
    </span>
  </span>
</template>

<style scoped lang="scss">
.brand {
  display: inline-flex;
  align-items: center;
  gap: var(--space-2);
  color: var(--ink);
}

.brand__mark {
  width: 1.75rem;
  height: 1.75rem;
  flex: none;

  path {
    fill: none;
    stroke: currentColor;
    stroke-width: 2.4;
    stroke-linecap: round;
  }
}

.brand__node {
  fill: currentColor;
  stroke: none;

  &--hollow {
    fill: var(--paper);
    stroke: currentColor;
    stroke-width: 2;
  }
}

.brand__word {
  display: inline-flex;
  align-items: baseline;
  gap: 0.28em;
  font-size: 1.0625rem;
  line-height: 1;
  letter-spacing: -0.005em;
  white-space: nowrap;
}

.brand__strong {
  font-weight: 700;
}

.brand__light {
  font-weight: 400;
  color: var(--ink-2);
}
</style>
