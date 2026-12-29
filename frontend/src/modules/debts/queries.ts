import { useMutation, useQuery, useQueryClient } from '@tanstack/vue-query'
import { expenseKeys } from '@/modules/expenses/queries'
import { debtsApi } from './api'

export const debtKeys = {
  // Read from the expenses, so it lives under their key: adding, editing or importing an
  // expense refreshes it too
  installments: () => [...expenseKeys.all, 'installment-debts'] as const,
  mortgage: () => ['debts', 'mortgage'] as const,
}

export function useInstallmentDebts() {
  return useQuery({
    queryKey: debtKeys.installments(),
    queryFn: () => debtsApi.installments(),
  })
}

export function useMortgage() {
  return useQuery({
    queryKey: debtKeys.mortgage(),
    queryFn: () => debtsApi.mortgage(),
  })
}

/** Upload a new statement; the response is the new mortgage, so it replaces the cached one */
export function useUploadMortgageStatement() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (file: File) => debtsApi.uploadMortgageStatement(file),
    onSuccess: (mortgage) => queryClient.setQueryData(debtKeys.mortgage(), mortgage),
  })
}
