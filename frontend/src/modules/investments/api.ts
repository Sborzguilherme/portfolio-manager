import { api } from '@/api/client'
import type {
  Asset,
  AssetInput,
  FixedIncome,
  FixedIncomeInput,
  Income,
  IncomeEntry,
  IncomeInput,
  InvestmentsSummary,
  Position,
  RedemptionInput,
  Trade,
  TradeInput,
} from './types'

export const investmentsApi = {
  /** Totals, allocation, net worth and income, valued with today's quotes and rates */
  summary: () => api.get<InvestmentsSummary>('/investments/summary'),

  positions: () => api.get<{ positions: Position[]; warnings: string[] }>('/investments/positions'),
  createAsset: (input: AssetInput) => api.post<Asset>('/investments/assets', input),
  updateAsset: (id: string, input: Partial<AssetInput>) =>
    api.patch<Asset>(`/investments/assets/${id}`, input),
  /** Deletes its trades and income too */
  deleteAsset: (id: string) => api.delete(`/investments/assets/${id}`),
  createTrade: (input: TradeInput) => api.post<Trade>('/investments/trades', input),
  updateTrade: (id: string, input: Partial<TradeInput>) =>
    api.patch<Trade>(`/investments/trades/${id}`, input),
  deleteTrade: (id: string) => api.delete(`/investments/trades/${id}`),

  income: () => api.get<IncomeEntry[]>('/investments/income'),
  createIncome: (input: IncomeInput) => api.post<Income>('/investments/income', input),
  updateIncome: (id: string, input: Partial<IncomeInput>) =>
    api.patch<Income>(`/investments/income/${id}`, input),
  deleteIncome: (id: string) => api.delete(`/investments/income/${id}`),

  fixedIncome: () =>
    api.get<{ fixedIncome: FixedIncome[]; warnings: string[] }>('/investments/fixed-income'),
  createFixedIncome: (input: FixedIncomeInput) =>
    api.post<FixedIncome>('/investments/fixed-income', input),
  updateFixedIncome: (id: string, input: Partial<FixedIncomeInput>) =>
    api.patch<FixedIncome>(`/investments/fixed-income/${id}`, input),
  deleteFixedIncome: (id: string) => api.delete(`/investments/fixed-income/${id}`),
  createRedemption: (id: string, input: RedemptionInput) =>
    api.post<FixedIncome>(`/investments/fixed-income/${id}/redemptions`, input),
  deleteRedemption: (id: string, redemptionId: string) =>
    api.delete<FixedIncome>(`/investments/fixed-income/${id}/redemptions/${redemptionId}`),
}
