// /api/roles - roles and their permissions. Viewing needs role:view or user:view; changing needs role:manage.
import { api } from '../lib/api';

export interface RoleSummary {
  id: number;
  name: string;
  description: string | null;
  builtIn: boolean;
  userCount: number;
  permissions: string[]; // "module:action"
}

export interface PermissionItem {
  id: number;
  name: string;
  description: string | null;
}

export interface RoleInput {
  name: string;
  description?: string | null;
  permissions: string[];
}

export const list = () => api.get<RoleSummary[]>('/roles').then((r) => r.data);

export const listPermissions = () => api.get<PermissionItem[]>('/roles/permissions').then((r) => r.data);

export const create = (input: RoleInput) => api.post<RoleSummary>('/roles', input).then((r) => r.data);

export const update = (id: number, input: RoleInput) => api.put<RoleSummary>(`/roles/${id}`, input).then((r) => r.data);

export const remove = (id: number) => api.delete<{ message: string }>(`/roles/${id}`).then((r) => r.data);
