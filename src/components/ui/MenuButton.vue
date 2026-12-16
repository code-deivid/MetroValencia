<script setup lang="ts" generic="T extends string">
import { nextTick, onBeforeUnmount, ref, useId } from 'vue'

/**
 * Menu button with menuitemradio items (WAI-ARIA menu pattern): arrow keys, Home/End,
 * Escape returns focus to the trigger, click outside closes.
 */
const props = defineProps<{
  label: string
  options: ReadonlyArray<{ value: T; label: string; hint?: string }>
  align?: 'start' | 'end'
}>()
const model = defineModel<T>({ required: true })

const open = ref(false)
const root = ref<HTMLElement | null>(null)
const trigger = ref<HTMLButtonElement | null>(null)
const menuId = useId()

function items(): HTMLElement[] {
  return Array.from(root.value?.querySelectorAll<HTMLElement>('[role="menuitemradio"]') ?? [])
}

async function show(focus: 'selected' | 'first' | 'last' = 'selected') {
  open.value = true
  document.addEventListener('pointerdown', onOutside, true)
  await nextTick()
  const list = items()
  const target =
    focus === 'first'
      ? list[0]
      : focus === 'last'
        ? list[list.length - 1]
        : (list.find((el) => el.getAttribute('aria-checked') === 'true') ?? list[0])
  target?.focus()
}

function hide(returnFocus = true) {
  open.value = false
  document.removeEventListener('pointerdown', onOutside, true)
  if (returnFocus) trigger.value?.focus()
}

function onOutside(event: PointerEvent) {
  if (!root.value?.contains(event.target as Node)) hide(false)
}

function choose(value: T) {
  model.value = value
  hide()
}

function onMenuKey(event: KeyboardEvent) {
  const list = items()
  const index = list.indexOf(document.activeElement as HTMLElement)
  const go = (i: number) => list[(i + list.length) % list.length]?.focus()
  switch (event.key) {
    case 'ArrowDown':
      event.preventDefault()
      go(index + 1)
      break
    case 'ArrowUp':
      event.preventDefault()
      go(index - 1)
      break
    case 'Home':
      event.preventDefault()
      go(0)
      break
    case 'End':
      event.preventDefault()
      go(list.length - 1)
      break
    case 'Escape':
      event.preventDefault()
      hide()
      break
    case 'Tab':
      hide(false)
      break
  }
}

onBeforeUnmount(() => document.removeEventListener('pointerdown', onOutside, true))
defineExpose({ show })
void props
</script>

<template>
  <div ref="root" class="menu">
    <button
      ref="trigger"
      type="button"
      class="menu__trigger"
      :aria-label="label"
      :title="label"
      aria-haspopup="menu"
      :aria-expanded="open"
      :aria-controls="menuId"
      @click="open ? hide() : show()"
      @keydown.down.prevent="show('first')"
      @keydown.up.prevent="show('last')"
    >
      <slot name="trigger" />
    </button>
    <Transition name="menu">
      <ul
        v-show="open"
        :id="menuId"
        class="menu__list"
        :class="`menu__list--${align ?? 'end'}`"
        role="menu"
        :aria-label="label"
        @keydown="onMenuKey"
      >
        <li
          v-for="option in options"
          :key="option.value"
          role="menuitemradio"
          tabindex="-1"
          class="menu__item"
          :aria-checked="model === option.value"
          @click="choose(option.value)"
          @keydown.enter.prevent="choose(option.value)"
          @keydown.space.prevent="choose(option.value)"
        >
          <span>{{ option.label }}</span>
          <span v-if="option.hint" class="menu__hint">{{ option.hint }}</span>
        </li>
      </ul>
    </Transition>
  </div>
</template>

<style scoped lang="scss">
@use '@/styles/tokens' as *;

.menu {
  position: relative;
}

.menu__trigger {
  display: inline-flex;
  align-items: center;
  gap: var(--space-1);
  height: var(--control-size);
  min-width: var(--control-size);
  justify-content: center;
  padding: 0 var(--space-2);
  border: 0;
  border-radius: var(--radius-control);
  background: transparent;
  font-size: var(--text-sm);
  font-weight: 600;
  transition: background-color var(--dur-fast) ease;

  @include hover {
    background: var(--hover-wash);
  }

  &[aria-expanded='true'] {
    background: var(--selected-wash);
  }

  :deep(svg) {
    width: 1.125rem;
    height: 1.125rem;
    stroke-width: 1.75;
  }
}

.menu__list {
  position: absolute;
  top: calc(100% + var(--space-1));
  z-index: 40;
  min-width: 11rem;
  margin: 0;
  padding: var(--space-1);
  list-style: none;
  border-radius: var(--radius-control);
  background: var(--paper-raised);
  box-shadow:
    0 0 0 var(--rule) var(--rule-color),
    var(--shadow-raised);
  transform-origin: top right;

  &--end {
    right: 0;
  }

  &--start {
    left: 0;
    transform-origin: top left;
  }
}

.menu__item {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: var(--space-4);
  min-height: 2.25rem;
  padding: 0 var(--space-3) 0 var(--space-6);
  border-radius: calc(var(--radius-control) - 2px);
  font-size: var(--text-sm);
  cursor: pointer;
  position: relative;

  @include hover {
    background: var(--hover-wash);
  }

  &:focus-visible {
    outline: none;
    background: var(--selected-wash);
  }

  &[aria-checked='true'] {
    font-weight: 600;

    &::before {
      content: '';
      position: absolute;
      left: var(--space-2);
      top: 50%;
      width: 0.5rem;
      height: 0.5rem;
      margin-top: -0.25rem;
      border-radius: 50%;
      background: var(--ink);
    }
  }
}

.menu__hint {
  color: var(--ink-3);
  font-size: var(--text-xs);
  font-weight: 500;
  letter-spacing: 0.04em;
}

.menu-enter-active,
.menu-leave-active {
  transition:
    opacity 150ms var(--ease-out),
    transform 150ms var(--ease-out);
}

.menu-enter-from,
.menu-leave-to {
  opacity: 0;
  transform: scale(0.97) translateY(-2px);
}
</style>
