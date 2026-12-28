import type { Component } from 'vue'
import { createRouter, createWebHistory, type RouteRecordRaw } from 'vue-router'
import { BusinessOutline, HomeOutline, TrendingUpOutline, WalletOutline } from '@vicons/ionicons5'
import DashboardPage from '@/pages/DashboardPage.vue'

export type NavRoute = RouteRecordRaw & { name: string; meta: { title: string; icon: Component } }

export const navRoutes: NavRoute[] = [
  {
    path: '/',
    name: 'dashboard',
    component: DashboardPage,
    meta: { title: 'Dashboard', icon: HomeOutline },
  },
  {
    path: '/expenses',
    name: 'expenses',
    component: () => import('@/modules/expenses/pages/ExpensesPage.vue'),
    meta: { title: 'Expenses', icon: WalletOutline },
  },
  {
    path: '/investments',
    name: 'investments',
    component: () => import('@/modules/investments/pages/InvestmentsPage.vue'),
    meta: { title: 'Investments', icon: TrendingUpOutline },
  },
  {
    path: '/debts',
    name: 'debts',
    component: () => import('@/modules/debts/pages/DebtsPage.vue'),
    meta: { title: 'Debts', icon: BusinessOutline },
  },
]

const router = createRouter({
  history: createWebHistory(),
  routes: [...navRoutes, { path: '/:pathMatch(.*)*', redirect: '/' }],
})

router.afterEach((to) => {
  const title = to.meta.title as string | undefined
  document.title = title ? `${title} · Portfolio Manager` : 'Portfolio Manager'
})

export default router
