import { createRouter, createWebHistory } from 'vue-router'

declare module 'vue-router' {
  interface RouteMeta {
    titleKey?: 'nav.map' | 'nav.planner' | 'nav.future'
  }
}

/**
 * Routes swap the left-panel content only; the map lives in the shell and is never recreated
 * on navigation. Each panel is a lazy chunk.
 */
export const router = createRouter({
  history: createWebHistory(import.meta.env.BASE_URL),
  routes: [
    {
      path: '/',
      name: 'map',
      component: () => import('@/components/network/NetworkPanel.vue'),
      meta: { titleKey: 'nav.map' },
    },
    {
      path: '/planificar',
      name: 'planner',
      component: () => import('@/components/planner/PlannerPanel.vue'),
      meta: { titleKey: 'nav.planner' },
    },
    {
      path: '/futuro',
      name: 'future',
      component: () => import('@/components/expansion/FuturePanel.vue'),
      meta: { titleKey: 'nav.future' },
    },
    { path: '/:pathMatch(.*)*', redirect: { name: 'map' } },
  ],
})
