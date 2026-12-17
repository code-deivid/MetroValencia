<script setup lang="ts">
defineProps<{ title: string; subtitle?: string }>()
</script>

<template>
  <div class="panel-header">
    <div class="panel-header__heading">
      <h2 class="panel-header__title">
        <span v-if="$slots.icon" class="panel-header__icon" aria-hidden="true"
          ><slot name="icon"
        /></span>
        {{ title }}
      </h2>
      <p v-if="subtitle" class="panel-header__subtitle">{{ subtitle }}</p>
    </div>
    <div class="panel-header__actions"><slot /></div>
  </div>
</template>

<style scoped lang="scss">
.panel-header {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: var(--space-2);
  min-height: 3.25rem;
  padding: var(--space-4) var(--space-2) var(--space-3) var(--space-5);
}

.panel-header__heading {
  display: grid;
  gap: var(--space-1);
  min-width: 0;
  padding-top: var(--space-1);
}

.panel-header__title {
  display: flex;
  align-items: center;
  gap: var(--space-2);
  font-size: var(--text-lg);
  font-weight: 700;
  line-height: 1.2;
  letter-spacing: -0.01em;
  text-wrap: balance;
}

.panel-header__icon {
  display: inline-grid;
  color: var(--ink);

  :deep(svg) {
    width: 1.25rem;
    height: 1.25rem;
    stroke-width: 1.75;
  }
}

.panel-header__subtitle {
  margin: 0;
  color: var(--ink-2);
  font-size: var(--text-sm);
  line-height: 1.4;
  text-wrap: pretty;
}

.panel-header__actions {
  display: flex;
  gap: 2px;
}
</style>
