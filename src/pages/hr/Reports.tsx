import { useMutation, useQuery } from '@tanstack/react-query';
import clsx from 'clsx';
import { FileSpreadsheet, FileText, Play } from 'lucide-react';
import { useState, type FormEvent, type ReactNode } from 'react';
import * as organizationApi from '../../api/organization';
import * as reportsApi from '../../api/reports';
import { Button } from '../../components/ui/Button';
import { Card } from '../../components/ui/Card';
import { EmptyState, ErrorMessage } from '../../components/ui/Feedback';
import { PageHeader } from '../../components/ui/PageHeader';
import { Loading } from '../../components/ui/Spinner';
import { COUNTRY_NAMES } from '../../lib/format';

// Inputs are kept as text and converted only when a report runs
interface FormValues {
  from: string;
  to: string;
  status: string;
  departmentId: string;
  country: string;
  period: string;
  year: string;
  days: string;
}

const EMPTY_FORM: FormValues = { from: '', to: '', status: '', departmentId: '', country: '', period: '', year: '', days: '' };

function toFilters(v: FormValues): reportsApi.ReportFilters {
  return {
    from: v.from || undefined,
    to: v.to || undefined,
    status: v.status.trim() || undefined,
    departmentId: v.departmentId ? Number(v.departmentId) : undefined,
    country: v.country === 'BH' || v.country === 'SA' ? v.country : undefined,
    period: v.period || undefined,
    year: v.year ? Number(v.year) : undefined,
    days: v.days ? Number(v.days) : undefined,
  };
}

function cell(value: reportsApi.ReportCell) {
  if (value === null || value === undefined || value === '') return <span className="text-slate-400">-</span>;
  if (typeof value === 'number') return value.toLocaleString('en-US', { maximumFractionDigits: 3 });
  return value;
}

// HR reports (requirements section 25 and 31). Choose one, set its filters, run it, then view or export.
export default function Reports() {
  const [selected, setSelected] = useState<string | null>(null);
  const [form, setForm] = useState<FormValues>(EMPTY_FORM);
  // The result on screen comes from the filters that were last run, not from what is typed now
  const [ran, setRan] = useState<{ key: string; filters: reportsApi.ReportFilters; n: number } | null>(null);

  const { data: reports = [], isLoading: loadingList, error: listError } = useQuery({
    queryKey: ['reports', 'list'],
    queryFn: reportsApi.list,
  });
  const { data: departments = [] } = useQuery({ queryKey: ['organization', 'departments'], queryFn: organizationApi.departments });

  const current = reports.find((r) => r.key === selected) ?? null;

  const run = useQuery({
    queryKey: ['reports', 'run', ran?.key ?? null, ran?.n ?? 0],
    queryFn: () => reportsApi.run(ran!.key, ran!.filters),
    enabled: !!ran,
  });

  const exportMut = useMutation({
    mutationFn: (format: 'xlsx' | 'pdf') => reportsApi.exportFile(ran!.key, ran!.filters, format),
  });

  function pick(key: string) {
    setSelected(key);
    setRan(null);
  }

  function onRun(e: FormEvent) {
    e.preventDefault();
    if (!selected) return;
    setRan({ key: selected, filters: toFilters(form), n: (ran?.n ?? 0) + 1 });
  }

  const set = (patch: Partial<FormValues>) => setForm((f) => ({ ...f, ...patch }));

  return (
    <>
      <PageHeader title="Reports" subtitle="Pick a report, set its filters and run it. You can export the result to Excel or PDF." />
      <ErrorMessage error={listError} />

      <div className="grid gap-6 lg:grid-cols-3">
        <Card title="Reports" className="self-start">
          {loadingList && <Loading />}
          <ul className="space-y-2">
            {reports.map((r) => (
              <li key={r.key}>
                <button
                  type="button"
                  onClick={() => pick(r.key)}
                  className={clsx(
                    'w-full rounded-lg border px-3 py-2.5 text-left',
                    selected === r.key ? 'border-brand-600 bg-brand-50' : 'border-slate-200 hover:bg-slate-50'
                  )}
                >
                  <span className="block text-sm font-medium text-slate-900">{r.title}</span>
                  <span className="mt-0.5 block text-xs text-slate-500">{r.description}</span>
                </button>
              </li>
            ))}
          </ul>
          {!loadingList && !listError && reports.length === 0 && <EmptyState title="No reports available to you" />}
        </Card>

        <div className="space-y-6 lg:col-span-2">
          {!current && (
            <Card>
              <EmptyState title="Choose a report">The filters and results appear here once you pick one.</EmptyState>
            </Card>
          )}

          {current && (
            <>
              <Card title="Filters">
                <form onSubmit={onRun} className="space-y-4">
                  <p className="text-sm text-slate-500">{current.description}</p>
                  <div className="grid gap-4 sm:grid-cols-2">
                    <Field id="rp-from" label="From">
                      <input id="rp-from" type="date" className="input" value={form.from} onChange={(e) => set({ from: e.target.value })} />
                    </Field>
                    <Field id="rp-to" label="To">
                      <input id="rp-to" type="date" className="input" value={form.to} onChange={(e) => set({ to: e.target.value })} />
                    </Field>
                    <Field id="rp-status" label="Status">
                      <input id="rp-status" className="input" placeholder="Leave empty for all" value={form.status} onChange={(e) => set({ status: e.target.value })} />
                    </Field>
                    <Field id="rp-dept" label="Department">
                      <select id="rp-dept" className="input" value={form.departmentId} onChange={(e) => set({ departmentId: e.target.value })}>
                        <option value="">All departments</option>
                        {departments.map((d) => (
                          <option key={d.id} value={d.id}>{d.name}</option>
                        ))}
                      </select>
                    </Field>
                    <Field id="rp-country" label="Country">
                      <select id="rp-country" className="input" value={form.country} onChange={(e) => set({ country: e.target.value })}>
                        <option value="">All</option>
                        <option value="BH">{COUNTRY_NAMES.BH}</option>
                        <option value="SA">{COUNTRY_NAMES.SA}</option>
                      </select>
                    </Field>
                    <Field id="rp-period" label="Payroll month">
                      <input id="rp-period" type="month" className="input" value={form.period} onChange={(e) => set({ period: e.target.value })} />
                    </Field>
                    <Field id="rp-year" label="Year">
                      <input id="rp-year" type="number" min={2000} max={2100} className="input" placeholder="Current year" value={form.year} onChange={(e) => set({ year: e.target.value })} />
                    </Field>
                    <Field id="rp-days" label="Days ahead">
                      <input id="rp-days" type="number" min={0} max={365} className="input" placeholder="60" value={form.days} onChange={(e) => set({ days: e.target.value })} />
                    </Field>
                  </div>
                  <div className="flex justify-end">
                    <Button type="submit" loading={run.isFetching} disabled={!selected}>
                      <Play className="h-4 w-4" /> Run report
                    </Button>
                  </div>
                </form>
              </Card>

              {ran && (
                <Card
                  title={run.data?.title ?? current.title}
                  action={
                    current.canExport && (
                      <div className="flex gap-2">
                        <Button variant="secondary" className="px-3 py-1" loading={exportMut.isPending && exportMut.variables === 'xlsx'} disabled={!run.data} onClick={() => exportMut.mutate('xlsx')}>
                          <FileSpreadsheet className="h-4 w-4" /> Excel
                        </Button>
                        <Button variant="secondary" className="px-3 py-1" loading={exportMut.isPending && exportMut.variables === 'pdf'} disabled={!run.data} onClick={() => exportMut.mutate('pdf')}>
                          <FileText className="h-4 w-4" /> PDF
                        </Button>
                      </div>
                    )
                  }
                >
                  <ErrorMessage error={run.error ?? exportMut.error} />
                  {run.isLoading && <Loading />}

                  {run.data && (
                    <>
                      {run.data.subtitle && <p className="mb-3 text-sm text-slate-500">{run.data.subtitle}</p>}
                      {run.data.rows.length === 0 ? (
                        <EmptyState title="No rows for these filters" />
                      ) : (
                        <div className="overflow-x-auto">
                          <table className="min-w-full text-sm">
                            <thead>
                              <tr className="border-b border-slate-200 text-left text-xs uppercase tracking-wide text-slate-500">
                                {run.data.columns.map((c) => (
                                  <th key={c.key} className={clsx('whitespace-nowrap py-2 pr-4 font-medium', c.numeric && 'text-right')}>{c.label}</th>
                                ))}
                              </tr>
                            </thead>
                            <tbody className="divide-y divide-slate-100">
                              {run.data.rows.map((row, i) => {
                                const isTotal = Object.values(row).includes('TOTAL');
                                return (
                                  <tr key={i} className={clsx(isTotal && 'bg-slate-50 font-semibold')}>
                                    {run.data.columns.map((c) => (
                                      <td key={c.key} className={clsx('py-2.5 pr-4 text-slate-800', c.numeric && 'text-right tabular-nums')}>
                                        {cell(row[c.key] ?? null)}
                                      </td>
                                    ))}
                                  </tr>
                                );
                              })}
                            </tbody>
                          </table>
                        </div>
                      )}
                    </>
                  )}
                </Card>
              )}
            </>
          )}
        </div>
      </div>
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
