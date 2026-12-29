import { api } from '@/api/client'
import type { Contract, ContractInput, InstallmentDebts, Mortgage, PaymentInput } from './types'

export const debtsApi = {
  /** What's still owed on installment purchases, from the expenses */
  installments: () => api.get<InstallmentDebts>('/debt/installments'),
  /** The mortgage from the last uploaded statement; null before the first one */
  mortgage: () => api.get<Mortgage | null>('/debt/mortgage'),
  /** Replace the mortgage with a new statement PDF */
  uploadMortgageStatement: (file: File) => {
    const form = new FormData()
    form.append('statement', file)
    return api.post<Mortgage>('/debt/mortgage/statement', form)
  },

  contracts: () => api.get<Contract[]>('/debt/contracts'),
  createContract: (input: ContractInput) => api.post<Contract>('/debt/contracts', input),
  updateContract: (id: string, input: Partial<ContractInput>) =>
    api.patch<Contract>(`/debt/contracts/${id}`, input),
  deleteContract: (id: string) => api.delete(`/debt/contracts/${id}`),
  createPayment: (contractId: string, input: PaymentInput) =>
    api.post<Contract>(`/debt/contracts/${contractId}/payments`, input),
  updatePayment: (
    contractId: string,
    paymentId: string,
    input: Omit<PaymentInput, 'recordExpense'>,
  ) => api.patch<Contract>(`/debt/contracts/${contractId}/payments/${paymentId}`, input),
  deletePayment: (contractId: string, paymentId: string) =>
    api.delete<Contract>(`/debt/contracts/${contractId}/payments/${paymentId}`),
}
