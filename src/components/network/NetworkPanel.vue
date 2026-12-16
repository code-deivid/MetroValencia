<script setup lang="ts">
import { ref } from 'vue'
import { PanelLeftClose, CloudOff } from 'lucide-vue-next'
import { useI18n } from '@/i18n'
import { useUi } from '@/stores/ui'
import { useNetwork } from '@/stores/network'
import { useNetworkStatus } from '@/composables/useNetworkStatus'
import PanelHeader from '@/components/ui/PanelHeader.vue'
import IconButton from '@/components/ui/IconButton.vue'
import SegmentedControl from '@/components/ui/SegmentedControl.vue'
import EmptyState from '@/components/ui/EmptyState.vue'
import NetworkLegend from './NetworkLegend.vue'
import LineList from './LineList.vue'

defineProps<{ variant?: 'panel' | 'sheet' }>()
const { t } = useI18n()
const ui = useUi()
const network = useNetwork()
const status = useNetworkStatus()
type Filter = 'all' | 'metro' | 'tram'
// Filtering arrives with selection in Phase 2.3.
const filter = ref<Filter>('all')
</script>

<template>
  <div class="panel-body">
    <PanelHeader v-if="variant !== 'sheet'" :title="t('network.title')">
      <IconButton
        :label="t('panel.collapse')"
        aria-keyshortcuts="["
        @click="ui.toggleLeftPanel(false)"
      >
        <PanelLeftClose aria-hidden="true" />
      </IconButton>
    </PanelHeader>

    <div class="panel-section panel-section--filters">
      <SegmentedControl
        v-model="filter"
        :label="t('network.filterLabel')"
        :options="[
          { value: 'all', label: t('network.filterAll') },
          { value: 'metro', label: t('network.filterMetro'), disabled: true },
          { value: 'tram', label: t('network.filterTram'), disabled: true },
        ]"
      />
    </div>

    <div class="panel-section" :aria-busy="network.status === 'loading'">
      <LineList v-if="network.status === 'ready'" />
      <EmptyState
        v-else-if="network.status === 'error'"
        :title="t('network.errorTitle')"
        :body="t('network.errorBody')"
      >
        <template #icon><CloudOff /></template>
        <button type="button" class="network__retry" @click="network.load()">
          {{ t('network.retry') }}
        </button>
      </EmptyState>
      <p v-else class="network__loading" role="status">{{ t('network.loading') }}</p>
    </div>

    <div class="panel-section panel-section--ruled">
      <NetworkLegend />
    </div>

    <footer class="panel-footer">
      <span
        class="status-dot"
        :class="{ 'status-dot--ready': network.status === 'ready' }"
        aria-hidden="true"
      />
      <span class="tabular">{{ status.label.value }}</span>
      <button type="button" class="panel-footer__link" @click="ui.openContext('about')">
        {{ t('about.sourcesTitle') }}
      </button>
    </footer>
  </div>
</template>

<style scoped lang="scss">
@use '@/styles/panel' as *;

.network__loading {
  margin: 0;
  padding: var(--space-4) 0;
  color: var(--ink-2);
  font-size: var(--text-sm);
}

.network__retry {
  margin-top: var(--space-3);
  padding: 0 var(--space-3);
  height: 2rem;
  border: 0;
  border-radius: var(--radius-control);
  background: transparent;
  box-shadow: inset 0 0 0 1px var(--rule-strong);
  color: var(--ink);
  font-size: var(--text-sm);
  font-weight: 600;
}
</style>
