<script setup lang="ts">
defineProps<{ title: string }>()
</script>

<template>
  <div class="panel-header">
    <h2 class="panel-header__title">{{ title }}</h2>
    <div class="panel-header__actions"><slot /></div>
  </div>
</template>

<style scoped lang="scss">
.panel-header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: var(--space-2);
  min-height: 3.25rem;
  padding: var(--space-2) var(--space-2) var(--space-2) var(--space-5);
}

.panel-header__title {
  font-size: var(--text-xl);
  font-weight: 600;
  line-height: 1.15;
  letter-spacing: -0.01em;
  text-wrap: balance;
}

.panel-header__actions {
  display: flex;
  gap: 2px;
}
</style>
