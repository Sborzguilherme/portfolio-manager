import type { Component } from 'vue'
import { createRouter, createWebHistory, type RouteRecordRaw } from 'vue-router'
import {
  BusinessOutline,
  HomeOutline,
  SettingsOutline,
  TrendingUpOutline,
  WalletOutline,
} from '@vicons/ionicons5'
import DashboardPage from '@/pages/DashboardPage.vue'

/** A sub-entry in the sidebar, pointing at a named route */
export type NavChild = { name: string; title: string }

export type NavRoute = RouteRecordRaw & {
  name: string
  meta: { title: string; icon: Component; children?: NavChild[] }
}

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
    meta: {
      title: 'Expenses',
      icon: WalletOutline,
      children: [
        { name: 'expenses-summary', title: 'Summary' },
        { name: 'expenses', title: 'Transactions' },
      ],
    },
  },
  {
    path: '/investments',
    name: 'investments',
    component: () => import('@/modules/investments/pages/InvestmentsSummaryPage.vue'),
    meta: {
      title: 'Investments',
      icon: TrendingUpOutline,
      children: [
        { name: 'investments', title: 'Summary' },
        { name: 'investments-positions', title: 'Stocks & FIIs' },
        { name: 'investments-fixed-income', title: 'Fixed income' },
        { name: 'investments-income', title: 'Income' },
        { name: 'investments-emergency', title: 'Emergency fund' },
      ],
    },
  },
  {
    path: '/debts',
    name: 'debts',
    component: () => import('@/modules/debts/pages/DebtsSummaryPage.vue'),
    meta: {
      title: 'Debts',
      icon: BusinessOutline,
      children: [
        { name: 'debts', title: 'Summary' },
        { name: 'debts-installments', title: 'Installments' },
        { name: 'debts-mortgage', title: 'Mortgage' },
        { name: 'debts-contracts', title: 'Contracts' },
      ],
    },
  },
  {
    path: '/admin',
    name: 'admin',
    component: () => import('@/modules/admin/pages/AdminPage.vue'),
    meta: { title: 'Admin', icon: SettingsOutline },
  },
]

const router = createRouter({
  history: createWebHistory(),
  routes: [
    ...navRoutes,
    {
      path: '/expenses/summary',
      name: 'expenses-summary',
      component: () => import('@/modules/expenses/pages/ExpensesSummaryPage.vue'),
      meta: { title: 'Expenses summary' },
    },
    {
      path: '/investments/positions',
      name: 'investments-positions',
      component: () => import('@/modules/investments/pages/PositionsPage.vue'),
      meta: { title: 'Stocks & FIIs' },
    },
    {
      path: '/investments/fixed-income',
      name: 'investments-fixed-income',
      component: () => import('@/modules/investments/pages/FixedIncomePage.vue'),
      props: { purpose: 'portfolio' },
      meta: { title: 'Fixed income' },
    },
    {
      path: '/investments/emergency-fund',
      name: 'investments-emergency',
      component: () => import('@/modules/investments/pages/FixedIncomePage.vue'),
      props: { purpose: 'emergency' },
      meta: { title: 'Emergency fund' },
    },
    {
      path: '/investments/income',
      name: 'investments-income',
      component: () => import('@/modules/investments/pages/IncomePage.vue'),
      meta: { title: 'Investment income' },
    },
    {
      path: '/debts/installments',
      name: 'debts-installments',
      component: () => import('@/modules/debts/pages/DebtsPage.vue'),
      meta: { title: 'Installments' },
    },
    {
      path: '/debts/mortgage',
      name: 'debts-mortgage',
      component: () => import('@/modules/debts/pages/MortgagePage.vue'),
      meta: { title: 'Mortgage' },
    },
    {
      path: '/debts/contracts',
      name: 'debts-contracts',
      component: () => import('@/modules/debts/pages/ContractsPage.vue'),
      meta: { title: 'Contracts' },
    },
    { path: '/:pathMatch(.*)*', redirect: '/' },
  ],
})

router.afterEach((to) => {
  const title = to.meta.title as string | undefined
  document.title = title ? `${title} · Portfolio Manager` : 'Portfolio Manager'
})

export default router
