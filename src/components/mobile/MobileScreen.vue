<script setup lang="ts">
import { onMounted, ref, useId, watch } from 'vue'
import { ArrowLeft } from 'lucide-vue-next'

/**
 * A phone screen over the map: a bar with «back» and the title, a body with its own scroll (it
 * never scrolls the map or the page behind) and, when there is one, an action fixed at the foot.
 */
const props = defineProps<{ title: string; backLabel: string; scrollKey?: string | null }>()
const emit = defineEmits<{ back: [] }>()

const id = useId()
const heading = ref<HTMLElement | null>(null)
const body = ref<HTMLElement | null>(null)

// Focus moves into the screen, so a screen reader starts at its title.
onMounted(() => heading.value?.focus({ preventScroll: true }))

// Another station from inside the card (a connection, a walk): back to the top of the new one.
watch(
  () => props.scrollKey,
  () => body.value?.scrollTo({ top: 0 }),
)
</script>

<template>
  <section class="screen" role="dialog" aria-modal="true" :aria-labelledby="id">
    <header class="screen__bar">
      <button type="button" class="screen__back" :aria-label="backLabel" @click="emit('back')">
        <ArrowLeft aria-hidden="true" />
      </button>
      <h1 :id="id" ref="heading" class="screen__title" tabindex="-1">{{ title }}</h1>
    </header>
    <div ref="body" class="screen__body">
      <slot />
    </div>
    <footer v-if="$slots.footer" class="screen__foot">
      <slot name="footer" />
    </footer>
  </section>
</template>

<style scoped lang="scss">
@use '@/styles/tokens' as *;

.screen {
  position: absolute;
  inset: 0;
  z-index: 60;
  display: flex;
  flex-direction: column;
  background: var(--paper-raised);
}

.screen__bar {
  display: flex;
  align-items: center;
  gap: var(--space-1);
  flex: none;
  height: var(--header-h);
  padding: 0 var(--space-3) 0 var(--space-1);
  padding-top: env(safe-area-inset-top);
  box-sizing: content-box;
  border-bottom: var(--rule) solid var(--rule-color);
  background: var(--paper);
}

.screen__back {
  display: grid;
  place-items: center;
  flex: none;
  width: 2.75rem;
  height: 2.75rem;
  padding: 0;
  border: 0;
  border-radius: var(--radius-control);
  background: transparent;
  color: var(--ink);

  svg {
    width: 1.375rem;
    height: 1.375rem;
    stroke-width: 2;
  }

  &:active {
    background: var(--press-wash);
  }
}

.screen__title {
  min-width: 0;
  margin: 0;
  overflow: hidden;
  font-size: var(--text-lg);
  font-weight: 700;
  line-height: 1.2;
  letter-spacing: -0.01em;
  text-overflow: ellipsis;
  white-space: nowrap;

  &:focus {
    outline: none;
  }
}

.screen__body {
  flex: 1;
  min-height: 0;
  overflow-x: clip;
  overflow-y: auto;
  overscroll-behavior: contain;
  padding-bottom: env(safe-area-inset-bottom);
}

// A phone on its side: the content keeps a reading width instead of stretching edge to edge.
.screen__body > :deep(*),
.screen__foot > :deep(*) {
  max-width: 40rem;
  margin-inline: auto;
}

.screen__foot {
  flex: none;
  padding: var(--space-3) var(--space-4);
  padding-bottom: calc(var(--space-3) + env(safe-area-inset-bottom));
  border-top: var(--rule) solid var(--rule-color);
  background: var(--paper-raised);
}
</style>
