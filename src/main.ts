import { createApp } from 'vue'
import { createPinia } from 'pinia'
import '@fontsource/barlow/400.css'
import '@fontsource/barlow/500.css'
import '@fontsource/barlow/600.css'
import '@fontsource/barlow/700.css'
import '@fontsource/barlow-condensed/700.css'
import './styles/base.scss'
import App from './App.vue'
import { router } from './router'
import { createI18n } from './i18n'

async function bootstrap() {
  const app = createApp(App)
  app.use(createPinia())
  app.use(await createI18n())
  app.use(router)
  await router.isReady()
  app.mount('#app')
}

void bootstrap()
