<script setup lang="ts">
import { computed, nextTick, ref, useId, watch } from 'vue'
import { Search, X } from 'lucide-vue-next'
import { useI18n } from '@/i18n'
import { useNetwork } from '@/stores/network'
import { useSearchIndex } from '@/composables/useSearchIndex'
import type { SearchResult } from '@/domain/search'
import LinePlate from '@/components/network/LinePlate.vue'
import StationName from '@/components/station/StationName.vue'

/**
 * Station (and line) search as an ARIA 1.2 combobox: results while typing, arrow keys to move,
 * Enter to choose, Escape to close, a clear button. Local data only.
 */
const props = withDefaults(
  defineProps<{
    label: string
    placeholder: string
    /** Offer lines ("3", "L3") as well as stations. */
    lines?: boolean
    /** Text shown while not editing (the chosen station, in the planner). */
    value?: string
    /** Show the "/" shortcut hint. */
    shortcut?: boolean
    /** Visual size: header search or a planner field. */
    variant?: 'header' | 'field'
  }>(),
  { lines: false, value: '', shortcut: false, variant: 'header' },
)
const emit = defineEmits<{ select: [result: SearchResult]; clear: [] }>()

const { t } = useI18n()
const network = useNetwork()
const index = useSearchIndex()
const query = ref(props.value)
const open = ref(false)
const active = ref(0)
const input = ref<HTMLInputElement | null>(null)
const root = ref<HTMLElement | null>(null)
const listId = useId()
/**
 * A press that started on the list. iOS Safari blurs the field before the `click` of a tap (and
 * reports no `relatedTarget`), which used to close the list and remove the option under the
 * finger before it could be chosen. While a press is under way the list stays as it is.
 */
let pressing = false
let pressTimer = 0

watch(
  () => props.value,
  (value) => (query.value = value),
)

const editing = computed(() => query.value !== props.value)
const results = computed<SearchResult[]>(() => {
  if (!index.value || !editing.value) return []
  const found = index.value.search(query.value, 8)
  return props.lines ? found : found.filter((r) => r.kind === 'station')
})
const showPopup = computed(() => open.value && (query.value.trim() === '' || editing.value))

watch(results, () => (active.value = 0))

const optionId = (i: number) => `${listId}-o${i}`

function lineOf(id: string) {
  return network.data?.lines.find((l) => l.id === id)
}

/**
 * `fromPointer`: chosen with a finger or the mouse. The field lets go of the focus so the phone's
 * keyboard folds away; chosen with Enter, the focus stays where the user is.
 */
function choose(result: SearchResult | undefined, { fromPointer = false } = {}) {
  endPress()
  if (!result) return
  emit('select', result)
  query.value = props.value
  open.value = false
  if (props.variant === 'header') query.value = ''
  if (props.variant === 'header' || fromPointer) input.value?.blur()
}

function onPress(event: PointerEvent) {
  pressing = true
  window.clearTimeout(pressTimer)
  // A mouse keeps the focus in the field. A finger keeps its default: cancelling the touch would
  // also stop the list from scrolling.
  if (event.pointerType === 'mouse') event.preventDefault()
}

function endPress() {
  pressing = false
  window.clearTimeout(pressTimer)
}

/** A press that chose nothing (a scroll of the list, a tap on its edge): settle the focus state. */
function onPressEnd(delay: number) {
  window.clearTimeout(pressTimer)
  pressTimer = window.setTimeout(() => {
    if (!pressing) return
    pressing = false
    if (document.activeElement !== input.value) {
      open.value = false
      query.value = props.value
    }
  }, delay)
}

function clear() {
  query.value = ''
  emit('clear')
  void nextTick(() => input.value?.focus())
}

function onKeydown(event: KeyboardEvent) {
  const n = results.value.length
  if (event.key === 'ArrowDown') {
    event.preventDefault()
    open.value = true
    if (n) active.value = (active.value + 1) % n
  } else if (event.key === 'ArrowUp') {
    event.preventDefault()
    if (n) active.value = (active.value - 1 + n) % n
  } else if (event.key === 'Enter') {
    if (n) {
      event.preventDefault()
      choose(results.value[active.value])
    }
  } else if (event.key === 'Escape') {
    if (open.value && editing.value && query.value) query.value = props.value
    else if (open.value) open.value = false
    else input.value?.blur()
  }
}

/**
 * Every keystroke counts, composition included: `v-model` waits for the end of a composition,
 * and iOS predictive text can hold one open, so the list would not follow what is typed.
 */
function onInput(event: Event) {
  query.value = (event.target as HTMLInputElement).value
  open.value = true
}

function onFocus() {
  open.value = true
  // A chosen station is replaced as soon as the user types.
  if (props.value) void nextTick(() => input.value?.select())
}

function onFocusOut(event: FocusEvent) {
  if (pressing) return
  if (!root.value?.contains(event.relatedTarget as Node)) {
    open.value = false
    query.value = props.value
  }
}

defineExpose({ focus: () => input.value?.focus() })
</script>

<template>
  <div ref="root" class="combo" :class="`combo--${variant}`" @focusout="onFocusOut">
    <Search v-if="variant === 'header'" class="combo__icon" aria-hidden="true" />
    <input
      ref="input"
      :value="query"
      class="combo__input"
      type="text"
      role="combobox"
      autocomplete="off"
      spellcheck="false"
      enterkeyhint="search"
      aria-autocomplete="list"
      :aria-label="label"
      :placeholder="placeholder"
      :aria-expanded="showPopup"
      :aria-controls="listId"
      :aria-activedescendant="showPopup && results.length ? optionId(active) : undefined"
      :aria-keyshortcuts="shortcut ? '/' : undefined"
      autocorrect="off"
      autocapitalize="off"
      @input="onInput"
      @focus="onFocus"
      @keydown="onKeydown"
    />
    <button
      v-if="query"
      type="button"
      class="combo__clear"
      :aria-label="t('search.clear')"
      :title="t('search.clear')"
      @click="clear"
    >
      <X aria-hidden="true" />
    </button>
    <kbd v-else-if="shortcut" class="combo__key" aria-hidden="true">/</kbd>

    <Transition name="pop">
      <div
        v-show="showPopup"
        class="combo__popup"
        @pointerdown="onPress"
        @pointerup="onPressEnd(400)"
        @pointercancel="onPressEnd(0)"
      >
        <ul
          v-if="results.length"
          :id="listId"
          class="combo__list"
          role="listbox"
          :aria-label="t('search.resultsLabel')"
        >
          <li
            v-for="(result, i) in results"
            :id="optionId(i)"
            :key="result.kind === 'station' ? result.station.id : result.line.id"
            class="combo__option"
            role="option"
            :aria-selected="i === active"
            @pointermove="active = i"
            @click="choose(result, { fromPointer: true })"
          >
            <template v-if="result.kind === 'station'">
              <StationName
                :id="result.station.id"
                class="combo__name"
                :name="result.station.name"
              />
              <span
                class="combo__plates"
                :aria-label="
                  t('search.stationLines', {
                    lines: result.station.lines.map((id) => lineOf(id)?.ref ?? id).join(', '),
                  })
                "
              >
                <template v-for="id in result.station.lines" :key="id">
                  <LinePlate
                    v-if="lineOf(id)"
                    size="sm"
                    :ref-label="lineOf(id)!.ref"
                    :color="lineOf(id)!.color"
                    aria-hidden="true"
                  />
                </template>
              </span>
            </template>
            <template v-else>
              <span class="combo__line">
                <LinePlate
                  size="sm"
                  :ref-label="result.line.ref"
                  :color="result.line.color"
                  aria-hidden="true"
                />
                <span class="combo__name">{{
                  t('search.lineResult', { ref: result.line.ref })
                }}</span>
              </span>
              <span class="combo__detail">{{
                result.line.destinations
                  .map((side) => network.stationName(side[0] ?? ''))
                  .join(' – ')
              }}</span>
            </template>
          </li>
        </ul>
        <p v-else :id="listId" class="combo__message" role="status">
          {{ query.trim() ? t('search.noResults', { query: query.trim() }) : t('search.hint') }}
        </p>
      </div>
    </Transition>
  </div>
</template>

<style scoped lang="scss">
@use '@/styles/tokens' as *;

.combo {
  position: relative;
  display: flex;
  align-items: center;
  width: 100%;
}

.combo__icon {
  position: absolute;
  left: var(--space-3);
  width: 1rem;
  height: 1rem;
  color: var(--ink-2);
  pointer-events: none;
  stroke-width: 2;
}

.combo__input {
  width: 100%;
  height: 2.375rem;
  padding: 0 2.25rem;
  border: 0;
  border-radius: var(--radius-control);
  background: var(--paper-sunk);
  box-shadow: inset 0 0 0 var(--rule) var(--rule-color);
  color: var(--ink);
  font-size: var(--text-md);
  caret-color: var(--ink);
  text-overflow: ellipsis;
  transition:
    box-shadow var(--dur-fast) ease,
    background-color var(--dur-fast) ease;

  &::placeholder {
    color: var(--ink-3);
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
  @include touch {
    font-size: 1rem;
  }
}

.combo--field .combo__popup {
  min-width: 0;
}

.combo--field .combo__input {
  padding-left: var(--space-3);
  font-weight: 600;
}

.combo__clear {
  position: absolute;
  right: var(--space-1);
  display: grid;
  place-items: center;
  width: 1.875rem;
  height: 1.875rem;
  padding: 0;
  border: 0;
  border-radius: 6px;
  background: transparent;
  color: var(--ink-2);

  svg {
    width: 0.9375rem;
    height: 0.9375rem;
    stroke-width: 2;
  }

  @include hover {
    background: var(--hover-wash);
    color: var(--ink);
  }
}

.combo__key {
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

  .combo__input:focus ~ & {
    opacity: 0;
  }

  @media (hover: none) {
    display: none;
  }

  @include below(desktop) {
    display: none;
  }
}

.combo__popup {
  position: absolute;
  top: calc(100% + var(--space-2));
  left: 0;
  right: 0;
  z-index: 50;
  min-width: 16rem;
  padding: var(--space-1);
  border-radius: var(--radius-panel);
  background: var(--paper-raised);
  box-shadow:
    0 0 0 var(--rule) var(--rule-color),
    var(--shadow-raised);
  transform-origin: top center;
}

.combo__list {
  display: grid;
  max-height: min(24rem, 60dvh);
  margin: 0;
  padding: 0;
  overflow-y: auto;
  list-style: none;
}

.combo__option {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: var(--space-3);
  min-height: 2.5rem;
  padding: var(--space-1) var(--space-3);
  border-radius: var(--radius-control);
  cursor: pointer;

  &[aria-selected='true'] {
    background: var(--selected-wash);
  }
}

.combo__name {
  overflow: hidden;
  color: var(--ink);
  font-size: var(--text-md);
  font-weight: 600;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.combo__plates,
.combo__line {
  display: inline-flex;
  flex-shrink: 0;
  gap: 0.1875rem;
}

.combo__line {
  align-items: center;
  gap: var(--space-2);
  min-width: 0;
}

.combo__detail {
  overflow: hidden;
  color: var(--ink-2);
  font-size: var(--text-sm);
  text-overflow: ellipsis;
  white-space: nowrap;
}

.combo__message {
  margin: 0;
  padding: var(--space-2) var(--space-3);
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

@media (prefers-reduced-motion: reduce) {
  .pop-enter-active,
  .pop-leave-active {
    transition-duration: 1ms;
  }
}
</style>
