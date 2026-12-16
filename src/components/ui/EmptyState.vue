<script setup lang="ts">
defineProps<{ title: string; body: string }>()
</script>

<template>
  <section class="empty" role="status">
    <span class="empty__mark" aria-hidden="true"><slot name="icon" /></span>
    <div>
      <h3 class="empty__title">{{ title }}</h3>
      <p class="empty__body">{{ body }}</p>
      <slot />
    </div>
  </section>
</template>

<style scoped lang="scss">
.empty {
  display: grid;
  grid-template-columns: auto 1fr;
  gap: var(--space-3);
  padding: var(--space-4) 0;
}

.empty__mark {
  display: grid;
  place-items: center;
  width: 2rem;
  height: 2rem;
  border-radius: var(--radius-control);
  background: var(--paper-sunk);
  box-shadow: inset 0 0 0 var(--rule) var(--rule-color);
  color: var(--ink-2);

  :deep(svg) {
    width: 1rem;
    height: 1rem;
    stroke-width: 2;
  }
}

.empty__title {
  font-size: var(--text-md);
  font-weight: 600;
  line-height: 1.3;
  margin-top: 0.3rem;
}

.empty__body {
  margin-top: var(--space-1);
  color: var(--ink-2);
  font-size: var(--text-sm);
  max-width: 34ch;
  text-wrap: pretty;
}
</style>
