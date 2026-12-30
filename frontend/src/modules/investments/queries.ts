import { useMutation, useQuery, useQueryClient } from '@tanstack/vue-query'
import { investmentsApi } from './api'
import type {
  AssetInput,
  FixedIncomeInput,
  IncomeInput,
  RedemptionInput,
  TradeInput,
} from './types'

export const investmentKeys = {
  all: ['investments'] as const,
  summary: () => [...investmentKeys.all, 'summary'] as const,
  positions: () => [...investmentKeys.all, 'positions'] as const,
  income: () => [...investmentKeys.all, 'income'] as const,
  fixedIncome: () => [...investmentKeys.all, 'fixed-income'] as const,
}

export const useInvestmentsSummary = () =>
  useQuery({ queryKey: investmentKeys.summary(), queryFn: () => investmentsApi.summary() })

export const usePositions = () =>
  useQuery({ queryKey: investmentKeys.positions(), queryFn: () => investmentsApi.positions() })

export const useIncome = () =>
  useQuery({ queryKey: investmentKeys.income(), queryFn: () => investmentsApi.income() })

export const useFixedIncome = () =>
  useQuery({ queryKey: investmentKeys.fixedIncome(), queryFn: () => investmentsApi.fixedIncome() })

/** Any change can move every total, so it refreshes everything under Investments */
function useInvestmentMutation<T, R>(mutationFn: (input: T) => Promise<R>) {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn,
    onSuccess: () => queryClient.invalidateQueries({ queryKey: investmentKeys.all }),
  })
}

type Update<T> = { id: string; input: Partial<T> }

export const useCreateAsset = () =>
  useInvestmentMutation((input: AssetInput) => investmentsApi.createAsset(input))
export const useUpdateAsset = () =>
  useInvestmentMutation(({ id, input }: Update<AssetInput>) =>
    investmentsApi.updateAsset(id, input),
  )
export const useDeleteAsset = () =>
  useInvestmentMutation((id: string) => investmentsApi.deleteAsset(id))

export const useCreateTrade = () =>
  useInvestmentMutation((input: TradeInput) => investmentsApi.createTrade(input))
export const useUpdateTrade = () =>
  useInvestmentMutation(({ id, input }: Update<TradeInput>) =>
    investmentsApi.updateTrade(id, input),
  )
export const useDeleteTrade = () =>
  useInvestmentMutation((id: string) => investmentsApi.deleteTrade(id))

export const useCreateIncome = () =>
  useInvestmentMutation((input: IncomeInput) => investmentsApi.createIncome(input))
export const useUpdateIncome = () =>
  useInvestmentMutation(({ id, input }: Update<IncomeInput>) =>
    investmentsApi.updateIncome(id, input),
  )
export const useDeleteIncome = () =>
  useInvestmentMutation((id: string) => investmentsApi.deleteIncome(id))

export const useCreateFixedIncome = () =>
  useInvestmentMutation((input: FixedIncomeInput) => investmentsApi.createFixedIncome(input))
export const useUpdateFixedIncome = () =>
  useInvestmentMutation(({ id, input }: Update<FixedIncomeInput>) =>
    investmentsApi.updateFixedIncome(id, input),
  )
export const useDeleteFixedIncome = () =>
  useInvestmentMutation((id: string) => investmentsApi.deleteFixedIncome(id))
export const useCreateRedemption = () =>
  useInvestmentMutation(({ id, input }: { id: string; input: RedemptionInput }) =>
    investmentsApi.createRedemption(id, input),
  )
export const useDeleteRedemption = () =>
  useInvestmentMutation(({ id, redemptionId }: { id: string; redemptionId: string }) =>
    investmentsApi.deleteRedemption(id, redemptionId),
  )
