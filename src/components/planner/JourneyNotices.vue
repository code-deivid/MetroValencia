<script setup lang="ts">
import { computed } from 'vue'
import { TriangleAlert, Info } from 'lucide-vue-next'
import { useI18n } from '@/i18n'
import { INCIDENTS } from '@/data/incidents'
import type { Incident } from '@/domain/incidents'

/**
 * Service notices (data/manual/incidents.json) on the itinerary, or on a station. A confirmed one
 * is set apart from a preventive one in words, not only in colour, and each says its official
 * source and when it was last checked. Nothing is shown while the register is empty.
 */
const props = defineProps<{
  ids: readonly string[]
  /** On an itinerary, say whether the planner applied it (confirmed) or only warns (preventive). */
  planned?: boolean
}>()

const { t, locale } = useI18n()
const notices = computed(() =>
  props.ids
    .map((id) => INCIDENTS.find((i) => i.id === id))
    .filter((i): i is Incident => !!i)
    .sort((a, b) => Number(b.status === 'confirmed') - Number(a.status === 'confirmed')),
)
const title = (i: Incident) => i.title[locale.value as keyof Incident['title']] ?? i.title.es
const date = (iso: string) =>
  new Intl.DateTimeFormat(locale.value, { dateStyle: 'medium', timeZone: 'UTC' }).format(
    new Date(`${iso.slice(0, 10)}T12:00:00Z`),
  )
</script>

<template>
  <ul v-if="notices.length" class="notices" data-testid="notices">
    <li
      v-for="n in notices"
      :key="n.id"
      class="notice"
      :class="`notice--${n.status}`"
      :data-incident="n.id"
    >
      <TriangleAlert v-if="n.status === 'confirmed'" class="notice__icon" aria-hidden="true" />
      <Info v-else class="notice__icon" aria-hidden="true" />
      <div>
        <p class="notice__kind">
          {{
            n.status === 'confirmed' ? t('planner.noticeConfirmed') : t('planner.noticePreventive')
          }}
        </p>
        <p class="notice__title">{{ title(n) }}</p>
        <p v-if="planned" class="notice__meta">
          {{
            n.status === 'confirmed' ? t('planner.noticeApplied') : t('planner.noticeNotApplied')
          }}
        </p>
        <p class="notice__meta">
          <template v-for="(s, k) in n.sources" :key="k">
            <a v-if="s.url" :href="s.url" target="_blank" rel="noopener">{{
              t('planner.noticeSource', { publisher: s.publisher, date: date(s.date) })
            }}</a>
            <span v-else>{{
              t('planner.noticeSource', { publisher: s.publisher, date: date(s.date) })
            }}</span>.
          </template>
          {{ t('planner.noticeUpdated', { date: date(n.updatedOn) }) }}
        </p>
      </div>
    </li>
  </ul>
</template>

<style scoped lang="scss">
.notices {
  display: grid;
  gap: var(--space-2);
  margin: 0;
  padding: 0;
  list-style: none;
}

.notice {
  display: grid;
  grid-template-columns: 1.125rem minmax(0, 1fr);
  gap: var(--space-2);
  padding: var(--space-2) var(--space-3);
  border-radius: var(--radius-control);
  box-shadow: inset 0 0 0 var(--rule) var(--rule-strong);

  p {
    margin: 0;
  }
}

// Confirmed: the label is filled, in ink; preventive: outlined. Said in words as well.
.notice--confirmed .notice__kind {
  background: var(--ink);
  box-shadow: none;
  color: var(--paper-raised);
}

.notice__icon {
  width: 1.125rem;
  height: 1.125rem;
  margin-top: 0.125rem;
}

.notice__kind {
  justify-self: start;
  width: fit-content;
  margin-bottom: 0.125rem !important;
  padding: 0.0625rem 0.375rem;
  border-radius: 999px;
  box-shadow: inset 0 0 0 var(--rule) var(--rule-strong);
  color: var(--ink);
  font-size: var(--text-xs);
  font-weight: 600;
}

.notice__title {
  font-size: var(--text-sm);
  font-weight: 600;
}

.notice__meta {
  color: var(--ink-2);
  font-size: var(--text-xs);

  a {
    color: inherit;
  }
}
</style>
