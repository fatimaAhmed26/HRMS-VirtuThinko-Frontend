// /api/payroll - runs per entity (BH / SA), payslips, allowances & deductions. HR and payroll only.
import { api, downloadFile } from '../lib/api';
import type { Entity, PayItem, PayItemType, PayrollRun, PayrollStatus } from '../types';

export const runs = (params: { entity?: Entity } = {}) => api.get<PayrollRun[]>('/payroll/runs', { params }).then((r) => r.data);
export const run = (id: number) => api.get<PayrollRun>(`/payroll/runs/${id}`).then((r) => r.data);
export const createRun = (period: string, entity: Entity) => api.post<PayrollRun>('/payroll/runs', { period, entity }).then((r) => r.data);
export const recalculate = (id: number) => api.post<PayrollRun>(`/payroll/runs/${id}/recalculate`).then((r) => r.data);
export const deleteRun = (id: number) => api.delete(`/payroll/runs/${id}`);

// the run laid out like the payroll sheet: employee details, salary & allowances, additions, deductions, net, payment
export interface SheetColumn { key: string; label: string; group: 'salary' | 'addition' | 'total' | 'deduction' }
export interface SheetRow {
  no: number;
  payslipId: number;
  employeeId: number;
  employeeCode: string;
  employeeName: string;
  workingDays: number;
  client: string;
  jobTitle: string;
  amounts: Record<string, string>;
  paymentMethod: string | null; // bank name; null = no bank details on the employee record
  iban: string | null;
  invoiceNumber: string | null;
  paymentStatus: string;
  contractStatus: string;
}
export interface PayrollSheet {
  id: number;
  period: string;
  periodLabel: string;
  entity: Entity;
  currency: string;
  columns: SheetColumn[];
  rows: SheetRow[];
  totals: Record<string, string>;
}
export const sheet = (id: number) => api.get<PayrollSheet>(`/payroll/runs/${id}/sheet`).then((r) => r.data);
export const sheetExcel = (id: number) => downloadFile(`/payroll/runs/${id}/sheet.xlsx`, `payroll-${id}.xlsx`);

// Draft -> Under review -> Approved -> Processed -> Paid  (whoever prepares cannot approve)
export type RunAction = 'submit' | 'approve' | 'return' | 'process' | 'pay';
export const transition = (id: number, action: RunAction, comment?: string) =>
  api.post<PayrollRun>(`/payroll/runs/${id}/${action}`, { comment }).then((r) => r.data);
export const bankFile = (id: number) => downloadFile(`/payroll/runs/${id}/bank-file`, `bank-transfer-${id}.csv`);

// one employee's payslip history (employee profile, HR / payroll only)
interface PayslipSummary { id: number; currency: string; grossSalary: string; netSalary: string; run: { period: string; status: PayrollStatus } }
export const employeePayslips = (employeeId: number) =>
  api.get<PayslipSummary[]>('/payroll/payslips', { params: { employeeId } }).then((r) => r.data);

export const payslipPdf = (id: number) => downloadFile(`/payroll/payslips/${id}/pdf`, `payslip-${id}.pdf`);

// one payslip with its lines (payslips page)
export interface PayLine { code: string; name: string; amount: string; source?: string; note?: string; rate?: number }
export interface PayslipDetail {
  id: number;
  runId: number;
  employeeCode: string;
  employeeName: string;
  department: string | null;
  jobTitle: string | null;
  currency: string;
  earnings: PayLine[];
  deductions: PayLine[];
  grossSalary: string;
  totalDeductions: string;
  netSalary: string;
  invoiceNumber: string | null;
  run: { period: string; status: PayrollStatus };
}
export const payslip = (id: number) => api.get<PayslipDetail>(`/payroll/payslips/${id}`).then((r) => r.data);
export const updateInvoice = (payslipId: number, invoiceNumber: string) =>
  api.patch<{ id: number; invoiceNumber: string | null }>(`/payroll/payslips/${payslipId}`, { invoiceNumber }).then((r) => r.data);
export const emailPayslip = (id: number) => api.post(`/payroll/payslips/${id}/email`);
export const emailRunPayslips = (runId: number) =>
  api.post<{ sent: number; failed: { employeeCode: string; message: string }[] }>(`/payroll/runs/${runId}/email-payslips`).then((r) => r.data);

// Employee GOSI share for Saudi nationals (Payroll settings); null = not set, so KSA pay leaves GOSI out
export interface GosiSetting { gosiEmployeeRate: number | null }
export const gosiSetting = () => api.get<GosiSetting>('/payroll/social-insurance').then((r) => r.data);
export const saveGosiSetting = (gosiEmployeeRate: number | null) =>
  api.patch<GosiSetting>('/payroll/social-insurance', { gosiEmployeeRate }).then((r) => r.data);

export const itemTypes = () => api.get<PayItemType[]>('/payroll/item-types').then((r) => r.data);
export const createItemType = (data: Pick<PayItemType, 'code' | 'name' | 'kind'> & { contributory?: boolean }) =>
  api.post<PayItemType>('/payroll/item-types', data).then((r) => r.data);

export const items = (params: { employeeId?: number; status?: 'pending' | 'approved' | 'rejected'; period?: string } = {}) =>
  api.get<PayItem[]>('/payroll/items', { params }).then((r) => r.data);
export const createItem = (data: { employeeId: number; typeId: number; amount: number; recurring?: boolean; fromPeriod: string; toPeriod?: string; reason?: string }) =>
  api.post<PayItem>('/payroll/items', data).then((r) => r.data);
// Only changes waiting for approval can be edited
export const updateItem = (id: number, data: { typeId?: number; amount?: number; recurring?: boolean; fromPeriod?: string; toPeriod?: string | null; reason?: string | null }) =>
  api.patch<PayItem>(`/payroll/items/${id}`, data).then((r) => r.data);
export const approveItem = (id: number) => api.post<PayItem>(`/payroll/items/${id}/approve`).then((r) => r.data);
export const rejectItem = (id: number) => api.post<PayItem>(`/payroll/items/${id}/reject`).then((r) => r.data);
export const deleteItem = (id: number) => api.delete(`/payroll/items/${id}`);
