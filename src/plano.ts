/** Review page of the schematic plan, only in development (plano.html). Goes when the view ships. */
import { createApp } from 'vue'
import '@fontsource/barlow/500.css'
import '@fontsource/barlow/600.css'
import '@fontsource/barlow/700.css'
import '@fontsource/barlow-condensed/700.css'
import './styles/base.scss'
import SchematicPlan from '@/components/schematic/SchematicPlan.vue'
import { loadNetwork } from '@/data/network'

document.documentElement.style.overflow = document.body.style.overflow = 'auto'
document.body.style.height = document.documentElement.style.height = 'auto'
createApp(SchematicPlan, {
  network: await loadNetwork(),
  label: 'Plano esquemático de la red de Metrovalencia',
}).mount('#app')
