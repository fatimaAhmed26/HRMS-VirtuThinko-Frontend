// /api/users - portal accounts. Listing needs user:view; changing an account needs user:manage.
import { api } from '../lib/api';
import type { Paginated } from '../types';

export type EntityScope = 'ALL' | 'BH' | 'SA';

export interface PortalUser {
  id: number;
  username: string;
  email: string;
  status: 'active' | 'inactive';
  entityScope: EntityScope;
  lastLoginAt: string | null;
  employee: { id: number; employeeCode: string; firstName: string; lastName: string; status: string } | null;
  roles: { id: number; name: string }[];
}

export const list = (params: { page?: number; pageSize?: number } = {}) =>
  api.get<Paginated<PortalUser>>('/users', { params }).then((r) => r.data);

// null unlinks the account from its employee record
export const linkEmployee = (id: number, employeeId: number | null) =>
  api.patch<PortalUser>(`/users/${id}`, { employeeId }).then((r) => r.data);

export const setScope = (id: number, entityScope: EntityScope) =>
  api.patch<PortalUser>(`/users/${id}`, { entityScope }).then((r) => r.data);

// replaces all of the user's roles; they are signed out so the new access applies straight away
export const setRoles = (id: number, roleIds: number[]) =>
  api.put<PortalUser>(`/users/${id}/roles`, { roleIds }).then((r) => r.data);

export const setStatus = (id: number, status: 'active' | 'inactive') =>
  api.patch<PortalUser>(`/users/${id}/status`, { status }).then((r) => r.data);
