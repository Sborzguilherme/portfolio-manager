import { useMutation, useQuery, useQueryClient } from '@tanstack/vue-query'
import { expenseKeys } from '@/modules/expenses/queries'
import { debtsApi } from './api'
import type { ContractInput, PaymentInput } from './types'

export const debtKeys = {
  // Read from the expenses, so it lives under their key: adding, editing or importing an
  // expense refreshes it too
  installments: () => [...expenseKeys.all, 'installment-debts'] as const,
  mortgage: () => ['debts', 'mortgage'] as const,
  contracts: () => ['debts', 'contracts'] as const,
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

export function useContracts() {
  return useQuery({
    queryKey: debtKeys.contracts(),
    queryFn: () => debtsApi.contracts(),
  })
}

/**
 * A contract mutation: refreshes the contracts and, since payments are recorded as expense
 * transactions, everything read from the expenses too
 */
function useContractMutation<T>(mutationFn: (input: T) => Promise<unknown>) {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn,
    onSuccess: () =>
      Promise.all([
        queryClient.invalidateQueries({ queryKey: debtKeys.contracts() }),
        queryClient.invalidateQueries({ queryKey: expenseKeys.all }),
      ]),
  })
}

export const useCreateContract = () =>
  useContractMutation((input: ContractInput) => debtsApi.createContract(input))

export const useUpdateContract = () =>
  useContractMutation(({ id, input }: { id: string; input: Partial<ContractInput> }) =>
    debtsApi.updateContract(id, input),
  )

export const useDeleteContract = () =>
  useContractMutation((id: string) => debtsApi.deleteContract(id))

export const useCreatePayment = () =>
  useContractMutation(({ contractId, input }: { contractId: string; input: PaymentInput }) =>
    debtsApi.createPayment(contractId, input),
  )

export const useUpdatePayment = () =>
  useContractMutation(
    ({
      contractId,
      paymentId,
      input,
    }: {
      contractId: string
      paymentId: string
      input: Omit<PaymentInput, 'recordExpense'>
    }) => debtsApi.updatePayment(contractId, paymentId, input),
  )

type PaymentRef = { contractId: string; paymentId: string }

export const useUploadInvoice = () =>
  useContractMutation(({ contractId, paymentId, file }: PaymentRef & { file: File }) =>
    debtsApi.uploadInvoice(contractId, paymentId, file),
  )

export const useDeleteInvoice = () =>
  useContractMutation(({ contractId, paymentId }: PaymentRef) =>
    debtsApi.deleteInvoice(contractId, paymentId),
  )

export const useDeletePayment = () =>
  useContractMutation(({ contractId, paymentId }: { contractId: string; paymentId: string }) =>
    debtsApi.deletePayment(contractId, paymentId),
  )
