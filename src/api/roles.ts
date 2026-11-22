// /api/roles - roles and their permissions (requirements section 27). Read-only for now: the server has no write routes.
import { api } from '../lib/api';

export interface RoleSummary {
  id: number;
  name: string;
  description: string | null;
  userCount: number;
  permissions: string[]; // "module:action"
}

export const list = () => api.get<RoleSummary[]>('/roles').then((r) => r.data);
