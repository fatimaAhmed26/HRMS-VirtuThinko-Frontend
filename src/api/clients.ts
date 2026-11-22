// /api/clients - client companies for outsourced staff, each with its own annual leave days (requirements section 27).
// Listing works with employee:view or settings:manage; creating and editing need settings:manage.
import { api } from '../lib/api';
import type { ClientCompany } from '../types';

export interface ClientInput {
  name: string;
  nameAr?: string | null;
  annualLeaveDays: number;
  active?: boolean;
}

export const list = () => api.get<ClientCompany[]>('/clients').then((r) => r.data);
export const create = (data: ClientInput) => api.post<ClientCompany>('/clients', data).then((r) => r.data);
export const update = (id: number, data: Partial<ClientInput>) => api.patch<ClientCompany>(`/clients/${id}`, data).then((r) => r.data);
