<script setup lang="ts">
import { onBeforeUnmount, onMounted, ref } from 'vue'
import { useRouter } from 'vue-router'
import { useI18n } from '@/i18n'
import { useExplore } from '@/stores/explore'
import type { SearchResult } from '@/domain/search'
import StationCombobox from '@/components/search/StationCombobox.vue'

/**
 * Global search in the header: any of the 143 stations, or a line by its number. Choosing a
 * station moves the map to it and opens its card; choosing a line selects it. Press "/" anywhere.
 */
const { t } = useI18n()
const explore = useExplore()
const router = useRouter()
const combo = ref<InstanceType<typeof StationCombobox> | null>(null)

function onSelect(result: SearchResult) {
  if (result.kind === 'station') {
    explore.selectStation(result.station.id)
  } else {
    if (router.currentRoute.value.name !== 'map') void router.push({ name: 'map' })
    explore.selectLine(result.line.id)
  }
}

function onGlobalKey(event: KeyboardEvent) {
  const target = event.target as HTMLElement
  const typing = target.closest('input, textarea, select, [contenteditable="true"]')
  if (event.key === '/' && !typing && !event.metaKey && !event.ctrlKey) {
    event.preventDefault()
    combo.value?.focus()
  }
}

onMounted(() => document.addEventListener('keydown', onGlobalKey))
onBeforeUnmount(() => document.removeEventListener('keydown', onGlobalKey))
</script>

<template>
  <StationCombobox
    ref="combo"
    :label="t('search.label')"
    :placeholder="t('search.placeholder')"
    lines
    shortcut
    @select="onSelect"
  />
</template>
