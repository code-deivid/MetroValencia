<script setup lang="ts">
import { onBeforeUnmount, onMounted, ref, useId } from 'vue'
import { Search, DatabaseZap } from 'lucide-vue-next'
import { useI18n } from '@/i18n'

/**
 * Station search (ARIA combobox). Phase 1 has no station data, so the popup states that
 * honestly instead of showing results. Press "/" anywhere to focus.
 */
const { t } = useI18n()
const query = ref('')
const open = ref(false)
const input = ref<HTMLInputElement | null>(null)
const root = ref<HTMLElement | null>(null)
const listId = useId()

function onGlobalKey(event: KeyboardEvent) {
  const target = event.target as HTMLElement
  const typing = target.closest('input, textarea, select, [contenteditable="true"]')
  if (event.key === '/' && !typing && !event.metaKey && !event.ctrlKey) {
    event.preventDefault()
    input.value?.focus()
  }
}

function onFocusOut(event: FocusEvent) {
  if (!root.value?.contains(event.relatedTarget as Node)) open.value = false
}

onMounted(() => document.addEventListener('keydown', onGlobalKey))
onBeforeUnmount(() => document.removeEventListener('keydown', onGlobalKey))
</script>

<template>
  <div ref="root" class="search" @focusout="onFocusOut">
    <Search class="search__icon" aria-hidden="true" />
    <input
      ref="input"
      v-model="query"
      class="search__input"
      type="search"
      role="combobox"
      autocomplete="off"
      spellcheck="false"
      enterkeyhint="search"
      aria-autocomplete="list"
      :aria-label="t('search.label')"
      :placeholder="t('search.placeholder')"
      :aria-expanded="open"
      :aria-controls="listId"
      aria-keyshortcuts="/"
      @focus="open = true"
      @keydown.esc="open ? (open = false) : input?.blur()"
    />
    <kbd class="search__key" aria-hidden="true">/</kbd>
    <Transition name="pop">
      <div
        v-show="open"
        :id="listId"
        class="search__popup"
        role="listbox"
        :aria-label="t('search.label')"
      >
        <div class="search__empty" role="presentation">
          <DatabaseZap class="search__empty-icon" aria-hidden="true" />
          <div>
            <p class="search__empty-title">{{ t('search.emptyTitle') }}</p>
            <p class="search__empty-body">{{ t('search.emptyBody') }}</p>
          </div>
        </div>
      </div>
    </Transition>
  </div>
</template>

<style scoped lang="scss">
@use '@/styles/tokens' as *;

.search {
  position: relative;
  display: flex;
  align-items: center;
  width: 100%;
}

.search__icon {
  position: absolute;
  left: var(--space-3);
  width: 1rem;
  height: 1rem;
  color: var(--ink-2);
  pointer-events: none;
  stroke-width: 2;
}

.search__input {
  width: 100%;
  height: 2.375rem;
  padding: 0 2.25rem 0 2.25rem;
  border: 0;
  border-radius: var(--radius-control);
  background: var(--paper-sunk);
  box-shadow: inset 0 0 0 var(--rule) var(--rule-color);
  font-size: var(--text-md);
  caret-color: var(--ink);
  transition:
    box-shadow var(--dur-fast) ease,
    background-color var(--dur-fast) ease;

  &::-webkit-search-cancel-button {
    display: none;
  }

  @include hover {
    box-shadow: inset 0 0 0 var(--rule) var(--rule-strong);
  }

  &:focus-visible {
    outline: none;
    background: var(--paper-raised);
    box-shadow:
      inset 0 0 0 var(--rule) var(--ink),
      0 0 0 3px var(--selected-wash);
  }

  // iOS zooms inputs below 16px.
  @include below(tablet) {
    font-size: 1rem; /* 16 px: iOS zooms the page on focus below this */
    padding-right: var(--space-3);
  }
}

.search__key {
  position: absolute;
  right: var(--space-2);
  display: grid;
  place-items: center;
  min-width: 1.375rem;
  height: 1.375rem;
  border-radius: 4px;
  box-shadow: inset 0 0 0 var(--rule) var(--rule-strong);
  color: var(--ink-3);
  font: 600 var(--text-xs) / 1 var(--font-ui);
  pointer-events: none;

  .search__input:focus ~ & {
    opacity: 0;
  }

  @media (hover: none) {
    display: none;
  }

  @include below(desktop) {
    display: none;
  }
}

.search__popup {
  position: absolute;
  top: calc(100% + var(--space-2));
  left: 0;
  right: 0;
  z-index: 50;
  padding: var(--space-3) var(--space-4);
  border-radius: var(--radius-control);
  background: var(--paper-raised);
  box-shadow:
    0 0 0 var(--rule) var(--rule-color),
    var(--shadow-raised);
  transform-origin: top center;
}

.search__empty {
  display: grid;
  grid-template-columns: auto 1fr;
  gap: var(--space-3);
}

.search__empty-icon {
  width: 1.125rem;
  height: 1.125rem;
  margin-top: 0.1rem;
  color: var(--ink-2);
  stroke-width: 2;
}

.search__empty-title {
  font-weight: 600;
  font-size: var(--text-sm);
}

.search__empty-body {
  margin-top: var(--space-1);
  color: var(--ink-2);
  font-size: var(--text-sm);
  text-wrap: pretty;
}

.pop-enter-active,
.pop-leave-active {
  transition:
    opacity 160ms var(--ease-out),
    transform 160ms var(--ease-out);
}

.pop-enter-from,
.pop-leave-to {
  opacity: 0;
  transform: scale(0.98) translateY(-3px);
}
</style>
