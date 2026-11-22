// /api/reports - HR reports, shown on screen as JSON and exported to Excel or PDF
import { api, downloadFile } from '../lib/api';

export interface ReportSummary {
  key: string;
  title: string;
  description: string;
  canExport: boolean;
}

export interface ReportColumn {
  key: string;
  label: string;
  width?: number;
  numeric?: boolean;
}

export type ReportCell = string | number | null;

export interface ReportResult {
  title: string;
  subtitle?: string;
  columns: ReportColumn[];
  rows: Record<string, ReportCell>[];
}

// Each report reads only some of these; the server ignores the rest
export interface ReportFilters {
  from?: string; // YYYY-MM-DD
  to?: string; // YYYY-MM-DD
  status?: string;
  departmentId?: number;
  country?: 'BH' | 'SA';
  period?: string; // YYYY-MM
  year?: number;
  days?: number;
}

function cleanParams(filters: ReportFilters, format?: 'xlsx' | 'pdf') {
  const out: Record<string, string> = format ? { format } : {};
  for (const [key, value] of Object.entries(filters)) {
    if (value !== undefined && value !== null && value !== '') out[key] = String(value);
  }
  return out;
}

export const list = () => api.get<ReportSummary[]>('/reports').then((r) => r.data);

export const run = (key: string, filters: ReportFilters) =>
  api.get<ReportResult>(`/reports/${key}`, { params: cleanParams(filters) }).then((r) => r.data);

export const exportFile = (key: string, filters: ReportFilters, format: 'xlsx' | 'pdf') =>
  downloadFile(`/reports/${key}?${new URLSearchParams(cleanParams(filters, format)).toString()}`, `${key}.${format}`);
