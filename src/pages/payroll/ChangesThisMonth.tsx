import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import clsx from 'clsx';
import { useState, type FormEvent } from 'react';
import * as employeesApi from '../../api/employees';
import * as payrollApi from '../../api/payroll';
import { useAuth } from '../../auth/useAuth';
import { Button } from '../../components/ui/Button';
import { Card } from '../../components/ui/Card';
import { ConfirmDialog } from '../../components/ui/ConfirmDialog';
import { ErrorMessage } from '../../components/ui/Feedback';
import { PageHeader } from '../../components/ui/PageHeader';
import { Loading } from '../../components/ui/Spinner';
import { fullName, monthName } from '../../lib/format';
import { P } from '../../lib/permissions';
import type { PayItem } from '../../types';

type Filter = 'pending' | 'approved' | 'rejected' | '';
const FILTERS: { value: Filter; label: string }[] = [
  { value: 'pending', label: 'Waiting approval' }, { value: 'approved', label: 'Applied' },
  { value: 'rejected', label: 'Rejected' }, { value: '', label: 'All' },
];
const STATUS_LABEL: Record<string, string> = { pending: 'Waiting approval', approved: 'Applied', rejected: 'Rejected' };
const STATUS_CLS: Record<string, string> = {
  pending: 'bg-amber-50 text-amber-800', approved: 'bg-green-50 text-green-700', rejected: 'bg-red-50 text-red-700',
};

const thisMonth = () => new Date().toISOString().slice(0, 7);
const blank = { employeeId: '', typeId: '', amount: '', recurring: false, toPeriod: '', reason: '' };
type Form = typeof blank;

// what the change does, in words: the note, and whether it is one month or recurring
const detailOf = (i: PayItem) =>
  [i.reason, i.recurring ? `Recurring from ${i.fromPeriod}${i.toPeriod ? ` to ${i.toPeriod}` : ''}` : 'This month only']
    .filter(Boolean)
    .join(' · ');

export default function ChangesThisMonth() {
  const { can } = useAuth();
  const qc = useQueryClient();
  const [period, setPeriod] = useState(thisMonth());
  const [filter, setFilter] = useState<Filter>('pending');
  const [form, setForm] = useState<Form>(blank);
  const [toDelete, setToDelete] = useState<{ id: number; label: string } | null>(null);
  const items = useQuery({
    queryKey: ['payroll', 'items', period, filter],
    queryFn: () => payrollApi.items({ period, ...(filter ? { status: filter } : {}) }),
  });
  const types = useQuery({ queryKey: ['payroll', 'item-types'], queryFn: payrollApi.itemTypes });
  const employees = useQuery({ queryKey: ['employees', 'active-list'], queryFn: () => employeesApi.list({ status: 'active', pageSize: 100 }) });

  const refresh = () => qc.invalidateQueries({ queryKey: ['payroll'] });
  const create = useMutation({
    mutationFn: () => payrollApi.createItem({
      employeeId: Number(form.employeeId),
      typeId: Number(form.typeId),
      amount: Number(form.amount),
      recurring: form.recurring,
      fromPeriod: period,
      toPeriod: form.recurring && form.toPeriod ? form.toPeriod : undefined,
      reason: form.reason.trim() || undefined,
    }),
    onSuccess: () => { setForm(blank); refresh(); },
  });
  const decide = useMutation({
    mutationFn: ({ id, approve }: { id: number; approve: boolean }) => (approve ? payrollApi.approveItem(id) : payrollApi.rejectItem(id)),
    onSuccess: refresh,
  });
  const remove = useMutation({
    mutationFn: (id: number) => payrollApi.deleteItem(id),
    onSuccess: () => { setToDelete(null); refresh(); },
  });

  const set = (k: keyof Form, v: string | boolean) => setForm((f) => ({ ...f, [k]: v }) as Form);
  function submit(e: FormEvent) {
    e.preventDefault();
    create.mutate();
  }

  return (
    <>
      <PageHeader
        title="Changes this month"
        subtitle="Bonuses, deductions and other changes for the month. An approved change is picked up when the run is recalculated."
      />

      {can(P.payrollCreate) && (
        <Card title={`Add a change · ${monthName(period)}`} className="mb-6">
          <form onSubmit={submit} className="grid gap-3 md:grid-cols-3">
            <label className="text-sm">
              <span className="mb-1 block font-medium text-slate-700">Employee</span>
              <select className="input" required value={form.employeeId} onChange={(e) => set('employeeId', e.target.value)}>
                <option value="">Select…</option>
                {(employees.data?.items ?? []).map((e) => <option key={e.id} value={e.id}>{e.employeeCode} · {fullName(e)}</option>)}
              </select>
            </label>
            <label className="text-sm">
              <span className="mb-1 block font-medium text-slate-700">Type</span>
              <select className="input" required value={form.typeId} onChange={(e) => set('typeId', e.target.value)}>
                <option value="">Select…</option>
                {(types.data ?? []).map((t) => <option key={t.id} value={t.id}>{t.name} ({t.kind === 'earning' ? 'addition' : 'deduction'})</option>)}
              </select>
            </label>
            <label className="text-sm">
              <span className="mb-1 block font-medium text-slate-700">Amount</span>
              <input type="number" min="0" step="0.001" className="input" required value={form.amount} onChange={(e) => set('amount', e.target.value)} />
            </label>
            <label className="flex items-center gap-2 text-sm">
              <input type="checkbox" checked={form.recurring} onChange={(e) => set('recurring', e.target.checked)} /> Recurring
            </label>
            {form.recurring && (
              <label className="text-sm">
                <span className="mb-1 block font-medium text-slate-700">Until (optional)</span>
                <input type="month" className="input" value={form.toPeriod} onChange={(e) => set('toPeriod', e.target.value)} />
              </label>
            )}
            <label className="text-sm md:col-span-3">
              <span className="mb-1 block font-medium text-slate-700">Note</span>
              <input className="input" maxLength={255} value={form.reason} onChange={(e) => set('reason', e.target.value)} placeholder="Reason" />
            </label>
            <div className="flex items-center gap-3 md:col-span-3">
              <Button type="submit" loading={create.isPending}>Add to {monthName(period)} run</Button>
              <span className="text-xs text-slate-500">It counts only after another person approves it.</span>
            </div>
            <div className="md:col-span-3"><ErrorMessage error={create.error} /></div>
          </form>
        </Card>
      )}

      <div className="mb-3 flex flex-wrap items-center gap-2">
        <label className="mr-2 flex items-center gap-2 text-sm">
          <span className="font-medium text-slate-700">Month</span>
          <input type="month" className="input w-auto" value={period} onChange={(e) => e.target.value && setPeriod(e.target.value)} />
        </label>
        {FILTERS.map((f) => (
          <button
            key={f.label}
            type="button"
            onClick={() => setFilter(f.value)}
            className={clsx('rounded-full border px-3 py-1 text-xs font-medium',
              filter === f.value ? 'border-brand-600 bg-brand-50 text-brand-700' : 'border-slate-200 text-slate-600 hover:bg-slate-50')}
          >
            {f.label}
          </button>
        ))}
      </div>
      <div className="mb-3"><ErrorMessage error={decide.error} /></div>

      {items.isLoading ? <Loading /> : items.error ? <ErrorMessage error={items.error} /> : (
        <Card>
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead className="text-left text-xs uppercase text-slate-500">
                <tr>
                  <th className="py-2">Employee</th><th>Change</th><th>From</th><th>Detail</th><th className="text-right">Effect</th><th>Status</th><th />
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {(items.data ?? []).map((i) => (
                  <tr key={i.id}>
                    <td className="py-2.5"><span className="font-medium text-slate-900">{i.employee ? fullName(i.employee) : '-'}</span><p className="text-xs text-slate-500">{i.employee?.employeeCode}</p></td>
                    <td>{i.type?.name ?? '-'}</td>
                    <td className="text-slate-600">Manual</td>
                    <td className="max-w-xs truncate">{detailOf(i)}</td>
                    <td className={clsx('whitespace-nowrap text-right font-medium', i.type?.kind === 'deduction' ? 'text-red-700' : 'text-green-700')}>
                      {i.type?.kind === 'deduction' ? '−' : '+'}{Number(i.amount).toLocaleString('en-GB', { minimumFractionDigits: 2, maximumFractionDigits: 3 })}
                    </td>
                    <td>
                      <span className={clsx('rounded-full px-2 py-0.5 text-xs font-medium', STATUS_CLS[i.status])}>{STATUS_LABEL[i.status] ?? i.status}</span>
                    </td>
                    <td className="whitespace-nowrap text-right">
                      {i.status === 'pending' && can(P.payrollApprove) && (
                        <span className="flex justify-end gap-1.5">
                          <Button variant="secondary" className="px-2.5 py-1 text-xs" onClick={() => decide.mutate({ id: i.id, approve: true })}>Approve</Button>
                          <Button variant="secondary" className="px-2.5 py-1 text-xs" onClick={() => decide.mutate({ id: i.id, approve: false })}>Reject</Button>
                        </span>
                      )}
                      {i.status === 'pending' && can(P.payrollEdit) && (
                        <Button variant="secondary" className="ml-1.5 px-2.5 py-1 text-xs" onClick={() => { remove.reset(); setToDelete({ id: i.id, label: `${i.type?.name ?? 'This change'} for ${i.employee ? fullName(i.employee) : 'this employee'}` }); }}>Delete</Button>
                      )}
                    </td>
                  </tr>
                ))}
                {(items.data ?? []).length === 0 && <tr><td colSpan={7} className="py-6 text-center text-slate-500">Nothing here for {monthName(period)}.</td></tr>}
              </tbody>
            </table>
          </div>
        </Card>
      )}
      <ConfirmDialog
        open={!!toDelete}
        title="Delete this change?"
        message={`${toDelete?.label ?? ''} will be deleted. This cannot be undone.`}
        loading={remove.isPending}
        error={remove.error}
        onCancel={() => setToDelete(null)}
        onConfirm={() => { if (toDelete) remove.mutate(toDelete.id); }}
      />
    </>
  );
}
