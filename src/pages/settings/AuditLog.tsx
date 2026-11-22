import { useQuery, keepPreviousData } from '@tanstack/react-query';
import { ChevronLeft, ChevronRight, Search } from 'lucide-react';
import { useState, type FormEvent, type ReactNode } from 'react';
import * as auditApi from '../../api/audit';
import { Button } from '../../components/ui/Button';
import { Card } from '../../components/ui/Card';
import { EmptyState, ErrorMessage } from '../../components/ui/Feedback';
import { PageHeader } from '../../components/ui/PageHeader';
import { Loading } from '../../components/ui/Spinner';
import { fmtDateTime } from '../../lib/format';

// Filter inputs stay as text until Search is pressed
interface FormValues {
  entity: string;
  entityId: string;
  action: string;
  actorUserId: string;
  from: string;
  to: string;
}

const EMPTY_FORM: FormValues = { entity: '', entityId: '', action: '', actorUserId: '', from: '', to: '' };

function toFilters(v: FormValues): Omit<auditApi.AuditFilters, 'page' | 'pageSize'> {
  return {
    entity: v.entity.trim() || undefined,
    entityId: v.entityId.trim() || undefined,
    action: v.action.trim() || undefined,
    actorUserId: v.actorUserId ? Number(v.actorUserId) : undefined,
    from: v.from || undefined,
    to: v.to || undefined,
  };
}

// Changes are stored as JSON. Show them as short, readable text and keep the full value in a toggle.
function ChangesCell({ value }: { value: unknown }) {
  if (value === null || value === undefined) return <span className="text-slate-400">-</span>;
  const text = JSON.stringify(value, null, 2);
  return (
    <details className="max-w-md">
      <summary className="cursor-pointer text-xs text-brand-700 hover:underline">View changes</summary>
      <pre className="mt-2 max-h-48 overflow-auto rounded-md bg-slate-50 p-2 text-xs text-slate-700">{text}</pre>
    </details>
  );
}

// Read-only log of who changed what and when (requirements section 26). Filter, then page through the results.
export default function AuditLog() {
  const [form, setForm] = useState<FormValues>(EMPTY_FORM);
  const [applied, setApplied] = useState<Omit<auditApi.AuditFilters, 'page' | 'pageSize'>>({});
  const [page, setPage] = useState(1);
  const pageSize = 50;

  const { data, isLoading, isFetching, error } = useQuery({
    queryKey: ['audit', applied, page, pageSize],
    queryFn: () => auditApi.list({ ...applied, page, pageSize }),
    placeholderData: keepPreviousData,
  });

  function onSearch(e: FormEvent) {
    e.preventDefault();
    setApplied(toFilters(form));
    setPage(1);
  }

  function onReset() {
    setForm(EMPTY_FORM);
    setApplied({});
    setPage(1);
  }

  const set = (patch: Partial<FormValues>) => setForm((f) => ({ ...f, ...patch }));
  const items = data?.items ?? [];

  return (
    <>
      <PageHeader title="Audit log" subtitle="Who changed what, and when. Entries are added automatically and cannot be edited." />

      <Card title="Filters" className="mb-6">
        <form onSubmit={onSearch} className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          <Field id="au-entity" label="Entity">
            <input id="au-entity" className="input" placeholder="e.g. Employee, PayrollRun" value={form.entity} onChange={(e) => set({ entity: e.target.value })} />
          </Field>
          <Field id="au-entity-id" label="Record ID">
            <input id="au-entity-id" className="input" value={form.entityId} onChange={(e) => set({ entityId: e.target.value })} />
          </Field>
          <Field id="au-action" label="Action">
            <input id="au-action" className="input" placeholder="e.g. employee.update or payroll." value={form.action} onChange={(e) => set({ action: e.target.value })} />
          </Field>
          <Field id="au-actor" label="Actor user ID">
            <input id="au-actor" type="number" min={1} className="input" value={form.actorUserId} onChange={(e) => set({ actorUserId: e.target.value })} />
          </Field>
          <Field id="au-from" label="From">
            <input id="au-from" type="date" className="input" value={form.from} onChange={(e) => set({ from: e.target.value })} />
          </Field>
          <Field id="au-to" label="To">
            <input id="au-to" type="date" className="input" value={form.to} onChange={(e) => set({ to: e.target.value })} />
          </Field>
          <div className="flex items-end gap-2 sm:col-span-2 lg:col-span-3">
            <Button type="submit" loading={isFetching && page === 1}>
              <Search className="h-4 w-4" /> Search
            </Button>
            <Button type="button" variant="ghost" onClick={onReset}>Clear</Button>
          </div>
        </form>
      </Card>

      <ErrorMessage error={error} />
      {isLoading && <Loading />}

      {data && (
        <Card
          title={`${data.total.toLocaleString('en-US')} entr${data.total === 1 ? 'y' : 'ies'}`}
          action={
            data.totalPages > 1 && (
              <div className="flex items-center gap-2 text-sm text-slate-600">
                <Button variant="secondary" className="px-2 py-1" disabled={page <= 1} onClick={() => setPage((p) => p - 1)} aria-label="Previous page">
                  <ChevronLeft className="h-4 w-4" />
                </Button>
                <span>Page {data.page} of {data.totalPages}</span>
                <Button variant="secondary" className="px-2 py-1" disabled={page >= data.totalPages} onClick={() => setPage((p) => p + 1)} aria-label="Next page">
                  <ChevronRight className="h-4 w-4" />
                </Button>
              </div>
            )
          }
        >
          {items.length === 0 ? (
            <EmptyState title="No entries match these filters" />
          ) : (
            <div className="overflow-x-auto">
              <table className="min-w-full text-sm">
                <thead>
                  <tr className="border-b border-slate-200 text-left text-xs uppercase tracking-wide text-slate-500">
                    <th className="whitespace-nowrap py-2 pr-4 font-medium">When</th>
                    <th className="py-2 pr-4 font-medium">User</th>
                    <th className="py-2 pr-4 font-medium">Action</th>
                    <th className="py-2 pr-4 font-medium">Record</th>
                    <th className="py-2 pr-4 font-medium">IP</th>
                    <th className="py-2 pr-4 font-medium">Changes</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {items.map((row) => (
                    <tr key={row.id} className="align-top">
                      <td className="whitespace-nowrap py-2.5 pr-4 text-slate-700">{fmtDateTime(row.createdAt)}</td>
                      <td className="py-2.5 pr-4 text-slate-800">{row.actor ?? (row.actorUserId ? `User #${row.actorUserId}` : 'System')}</td>
                      <td className="py-2.5 pr-4 font-mono text-xs text-slate-800">{row.action}</td>
                      <td className="py-2.5 pr-4 text-slate-700">
                        {row.entity} <span className="text-slate-400">#{row.entityId}</span>
                      </td>
                      <td className="py-2.5 pr-4 text-xs text-slate-500">{row.ip ?? '-'}</td>
                      <td className="py-2.5 pr-4"><ChangesCell value={row.changes} /></td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </Card>
      )}
    </>
  );
}

function Field({ id, label, children }: { id: string; label: string; children: ReactNode }) {
  return (
    <div>
      <label className="label" htmlFor={id}>{label}</label>
      {children}
    </div>
  );
}
