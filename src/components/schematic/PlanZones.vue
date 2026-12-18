<script setup lang="ts">
import { useI18n } from '@/i18n'
import { usePreferences } from '@/stores/preferences'
import { ZONE_MARK, type FareZone } from '@/domain/fareZones'

/**
 * «Zonas tarifarias»: a switch for the zone layer of the plan and, while it is on, its legend.
 * The legend says what each wash means; the overlap is named as A and B, and «+» as Aeroport's
 * own zone (not a third ring).
 */
const props = defineProps<{ compact: boolean }>()
const { t } = useI18n()
const prefs = usePreferences()

const ORDER: FareZone[] = ['A', 'AB', 'B', 'plus']
type Key =
  | 'plan.zoneA'
  | 'plan.zoneAB'
  | 'plan.zoneB'
  | 'plan.zonePlus'
  | 'plan.zoneABShort'
  | 'plan.zonePlusShort'
const label: Record<FareZone, Key> = {
  A: 'plan.zoneA',
  AB: 'plan.zoneAB',
  B: 'plan.zoneB',
  plus: 'plan.zonePlus',
}
/** On the phone the legend is one row: the swatch carries the letter, the word stays short. */
const short: Record<FareZone, Key> = {
  A: 'plan.zoneA',
  AB: 'plan.zoneABShort',
  B: 'plan.zoneB',
  plus: 'plan.zonePlusShort',
}
</script>

<template>
  <section
    class="zones"
    :class="{ 'zones--compact': compact, 'zones--off': !prefs.fareZones }"
    :aria-label="t('plan.zonesTitle')"
  >
    <button
      type="button"
      class="zones__toggle"
      role="switch"
      :aria-checked="prefs.fareZones"
      @click="prefs.fareZones = !prefs.fareZones"
    >
      <span class="zones__switch" aria-hidden="true"><span class="zones__knob" /></span>
      {{ t('plan.zonesTitle') }}
    </button>
    <ul v-if="prefs.fareZones" class="zones__legend">
      <li v-for="zone in ORDER" :key="zone" class="zones__item">
        <span class="zones__swatch" :class="`zones__swatch--${zone}`" aria-hidden="true">{{
          ZONE_MARK[zone]
        }}</span>
        {{ t((props.compact ? short : label)[zone]) }}
      </li>
    </ul>
  </section>
</template>

<style scoped lang="scss">
@use '@/styles/tokens' as *;

.zones {
  position: absolute;
  left: calc(var(--inset-left) + var(--space-3));
  bottom: calc(var(--inset-bottom) + var(--space-3) + 1.5rem);
  z-index: 12;
  display: grid;
  gap: var(--space-2);
  max-width: min(17rem, calc(100% - var(--inset-left) - var(--inset-right) - 5rem));
  padding: var(--space-2) var(--space-3) var(--space-3);
  border-radius: var(--radius-panel);
  background: var(--paper-raised);
  box-shadow:
    0 0 0 var(--rule) var(--rule-color),
    var(--shadow-raised);
  transition: left var(--dur-panel) var(--ease-out);
}

.zones--off {
  padding-bottom: var(--space-2);
}

.zones__toggle {
  display: flex;
  align-items: center;
  gap: var(--space-2);
  min-height: 2rem;
  padding: 0;
  border: 0;
  background: none;
  color: var(--ink);
  font-size: var(--text-sm);
  font-weight: 700;
  text-align: left;

  @include touch {
    min-height: 2.75rem;
  }
}

.zones__switch {
  position: relative;
  flex: none;
  width: 2rem;
  height: 1.125rem;
  border-radius: 999px;
  background: var(--rule-strong);
  transition: background-color var(--dur-fast) ease;

  [aria-checked='true'] & {
    background: var(--ink);
  }
}

.zones__knob {
  position: absolute;
  top: 2px;
  left: 2px;
  width: 0.875rem;
  height: 0.875rem;
  border-radius: 50%;
  background: var(--paper-raised);
  box-shadow: 0 1px 2px rgb(20 24 30 / 0.25);
  transition: transform var(--dur-fast) var(--ease-out);

  [aria-checked='true'] & {
    transform: translateX(0.875rem);
  }

  @media (prefers-reduced-motion: reduce) {
    transition: none;
  }
}

.zones__legend {
  display: grid;
  gap: var(--space-1);
  margin: 0;
  padding: 0;
  list-style: none;
}

.zones__item {
  display: flex;
  align-items: center;
  gap: var(--space-2);
  color: var(--ink-2);
  font-size: var(--text-xs);
  line-height: 1.3;
}

.zones__swatch {
  display: grid;
  place-items: center;
  flex: none;
  width: 2rem;
  height: 1.25rem;
  border-radius: 4px;
  color: var(--zone-ink);
  font-size: 0.6875rem;
  font-weight: 700;

  &--A {
    background: var(--zone-a);
    box-shadow: inset 0 0 0 1px var(--zone-a-edge);
  }

  &--B {
    background: var(--zone-b);
    box-shadow: inset 0 0 0 1px var(--zone-b-edge);
  }

  &--AB {
    // Both washes overlapping, as on the plan: no pattern, no third zone.
    background:
      linear-gradient(
        90deg,
        transparent 0 0.5rem,
        var(--zone-ab) 0.5rem calc(100% - 0.5rem),
        transparent 0
      ),
      linear-gradient(90deg, var(--zone-a) 0 50%, var(--zone-b) 50%);
    box-shadow: inset 0 0 0 1px var(--zone-b-edge);
  }

  &--plus {
    background: var(--zone-plus);
    box-shadow: inset 0 0 0 1px var(--zone-plus-edge);
    font-size: 0.9375rem;
  }
}

// Phone: one row of chips, the words kept short; it sits above the selection bar.
.zones--compact {
  left: var(--space-3);
  bottom: calc(var(--inset-bottom) + var(--space-3));
  max-width: calc(100% - 5.5rem);
  padding: var(--space-1) var(--space-3);

  .zones__legend {
    display: flex;
    flex-wrap: wrap;
    gap: var(--space-1) var(--space-3);
    padding-bottom: var(--space-1);
  }

  .zones__swatch {
    width: 1.75rem;
  }
}
</style>
