<script setup lang="ts">
import { ref } from 'vue'
import { PanelLeftClose, Milestone, ArrowUpRight } from 'lucide-vue-next'
import { useI18n } from '@/i18n'
import { useUi } from '@/stores/ui'
import PanelHeader from '@/components/ui/PanelHeader.vue'
import IconButton from '@/components/ui/IconButton.vue'
import EmptyState from '@/components/ui/EmptyState.vue'
import SegmentedControl from '@/components/ui/SegmentedControl.vue'

defineProps<{ variant?: 'panel' | 'sheet' }>()
const { t } = useI18n()
const ui = useUi()
type Horizon = 'current' | '2030' | '2050'
const horizon = ref<Horizon>('current')
const PLAN_URL =
  'https://www.metrovalencia.es/es/perez-llorca-anuncia-una-inversion-de-9-000-millones-de-euros-hasta-2050-en-metrovalencia-para-construir-una-red-con-mas-conexiones-frecuencia-y-fiabilidad/'
</script>

<template>
  <div class="panel-body">
    <PanelHeader v-if="variant !== 'sheet'" :title="t('future.title')">
      <IconButton :label="t('panel.collapse')" @click="ui.toggleLeftPanel(false)">
        <PanelLeftClose aria-hidden="true" />
      </IconButton>
    </PanelHeader>
    <div class="panel-section panel-section--filters">
      <SegmentedControl
        v-model="horizon"
        :label="t('future.horizonLabel')"
        :options="[
          { value: 'current', label: t('future.horizonCurrent') },
          { value: '2030', label: '2030', disabled: true },
          { value: '2050', label: '2050', disabled: true },
        ]"
      />
    </div>
    <div class="panel-section">
      <EmptyState :title="t('future.pendingTitle')" :body="t('future.pendingBody')">
        <template #icon><Milestone /></template>
        <a class="source-link" :href="PLAN_URL" target="_blank" rel="noopener">
          {{ t('future.sourceLink') }}<ArrowUpRight aria-hidden="true" />
        </a>
      </EmptyState>
    </div>
  </div>
</template>

<style scoped lang="scss">
@use '@/styles/panel' as *;

.source-link {
  display: inline-flex;
  align-items: center;
  gap: 0.2em;
  margin-top: var(--space-3);
  font-size: var(--text-sm);
  font-weight: 600;

  svg {
    width: 0.9rem;
    height: 0.9rem;
  }
}
</style>
