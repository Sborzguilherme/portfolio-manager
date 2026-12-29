import { useQuery } from '@tanstack/vue-query'
import { expenseKeys } from '@/modules/expenses/queries'
import { debtsApi } from './api'

export const debtKeys = {
  // Read from the expenses, so it lives under their key: adding, editing or importing an
  // expense refreshes it too
  installments: () => [...expenseKeys.all, 'installment-debts'] as const,
}

export function useInstallmentDebts() {
  return useQuery({
    queryKey: debtKeys.installments(),
    queryFn: () => debtsApi.installments(),
  })
}
