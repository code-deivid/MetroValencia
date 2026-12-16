<script setup lang="ts">
import { useI18n } from '@/i18n'
import { useNetwork } from '@/stores/network'

/**
 * Required attribution, always visible: OpenFreeMap / OpenMapTiles / OpenStreetMap for the basemap
 * and, once the network is drawn, MITRAMS for the GTFS and ODbL for the railway geometry derived
 * from OpenStreetMap (docs/data/licencias.md §4).
 */
const { t } = useI18n()
const network = useNetwork()
</script>

<template>
  <p class="attribution" :aria-label="t('map.attribution')">
    <template v-if="network.data">
      <a :href="network.data.manifest.sources.gtfs.attributionUrl" target="_blank" rel="noopener"
        >Powered by MITRAMS</a
      >
    </template>
    <a href="https://openfreemap.org" target="_blank" rel="noopener">OpenFreeMap</a>
    <a href="https://www.openmaptiles.org/" target="_blank" rel="noopener">© OpenMapTiles</a>
    <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener"
      >© OpenStreetMap<template v-if="network.data"> (ODbL)</template></a
    >
  </p>
</template>

<style scoped lang="scss">
.attribution {
  position: absolute;
  right: var(--inset-right);
  bottom: var(--inset-bottom);
  z-index: 5;
  display: flex;
  flex-wrap: wrap;
  justify-content: flex-end;
  gap: 0 0.5em;
  margin: 0;
  padding: 0.15rem var(--space-2);
  border-top-left-radius: 4px;
  background: color-mix(in srgb, var(--paper) 86%, transparent);
  color: var(--ink-2);
  font-size: var(--text-2xs);
  line-height: 1.5;
  transition: right var(--dur-panel) var(--ease-out);

  a {
    color: inherit;
    text-decoration: none;

    &:hover {
      text-decoration: underline;
    }
  }
}
</style>
