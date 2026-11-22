// /api/audit - activity log (requirements section 26). Needs audit:view.
import { api } from '../lib/api';
import type { Paginated } from '../types';

export interface AuditEntry {
  id: number;
  actorUserId: number | null;
  actor: string | null; // username, resolved by the server
  action: string; // e.g. "employee.update"
  entity: string; // e.g. "Employee"
  entityId: string;
  changes: unknown; // JSON diff, or null
  ip: string | null;
  createdAt: string;
}

export interface AuditFilters {
  entity?: string;
  entityId?: string;
  action?: string; // exact, or a prefix ending in "." such as "payroll."
  actorUserId?: number;
  from?: string; // YYYY-MM-DD
  to?: string; // YYYY-MM-DD
  page?: number;
  pageSize?: number;
}

export const list = (filters: AuditFilters) =>
  api
    .get<Paginated<AuditEntry>>('/audit', {
      params: Object.fromEntries(Object.entries(filters).filter(([, v]) => v !== undefined && v !== '')),
    })
    .then((r) => r.data);
