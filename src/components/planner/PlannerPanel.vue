<script setup lang="ts">
import { PanelLeftClose, CalendarClock } from 'lucide-vue-next'
import { useI18n } from '@/i18n'
import { useUi } from '@/stores/ui'
import PanelHeader from '@/components/ui/PanelHeader.vue'
import IconButton from '@/components/ui/IconButton.vue'
import EmptyState from '@/components/ui/EmptyState.vue'

defineProps<{ variant?: 'panel' | 'sheet' }>()
const { t } = useI18n()
const ui = useUi()
</script>

<template>
  <div class="panel-body">
    <PanelHeader v-if="variant !== 'sheet'" :title="t('planner.title')">
      <IconButton :label="t('panel.collapse')" @click="ui.toggleLeftPanel(false)">
        <PanelLeftClose aria-hidden="true" />
      </IconButton>
    </PanelHeader>
    <div class="panel-section">
      <EmptyState :title="t('planner.pendingTitle')" :body="t('planner.pendingBody')">
        <template #icon><CalendarClock /></template>
      </EmptyState>
    </div>
  </div>
</template>

<style scoped lang="scss">
@use '@/styles/panel' as *;
</style>
