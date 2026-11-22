import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import clsx from 'clsx';
import { Pencil, Plus } from 'lucide-react';
import { useState, type FormEvent, type ReactNode } from 'react';
import * as clientsApi from '../../api/clients';
import { Button } from '../../components/ui/Button';
import { Card } from '../../components/ui/Card';
import { EmptyState, ErrorMessage } from '../../components/ui/Feedback';
import { PageHeader } from '../../components/ui/PageHeader';
import { Loading } from '../../components/ui/Spinner';
import { StatusBadge } from '../../components/ui/StatusBadge';
import type { ClientCompany } from '../../types';

// Form values stay as text until they are sent
interface FormValues {
  name: string;
  nameAr: string;
  annualLeaveDays: string;
  active: boolean;
}

const EMPTY_FORM: FormValues = { name: '', nameAr: '', annualLeaveDays: '21', active: true };

function toForm(c: ClientCompany): FormValues {
  return { name: c.name, nameAr: c.nameAr ?? '', annualLeaveDays: String(c.annualLeaveDays), active: c.active };
}

// Client companies: outsourced staff take their annual leave from the client's allowance (requirements section 27)
export default function Organization() {
  const qc = useQueryClient();
  const { data: clients = [], isLoading, error } = useQuery({ queryKey: ['clients'], queryFn: clientsApi.list });
  // null = not editing; 'new' = adding; otherwise the id of the client being edited
  const [editing, setEditing] = useState<number | 'new' | null>(null);
  const [form, setForm] = useState<FormValues>(EMPTY_FORM);
  const [saved, setSaved] = useState(false);

  const save = useMutation({
    mutationFn: (values: FormValues) => {
      const payload = {
        name: values.name.trim(),
        nameAr: values.nameAr.trim() || null,
        annualLeaveDays: Number(values.annualLeaveDays),
      };
      return editing === 'new' || editing === null
        ? clientsApi.create(payload)
        : clientsApi.update(editing, { ...payload, active: values.active });
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['clients'] });
      setEditing(null);
      setSaved(true);
    },
  });

  function startAdd() {
    setForm(EMPTY_FORM);
    setSaved(false);
    save.reset();
    setEditing('new');
  }

  function startEdit(c: ClientCompany) {
    setForm(toForm(c));
    setSaved(false);
    save.reset();
    setEditing(c.id);
  }

  function onSubmit(e: FormEvent) {
    e.preventDefault();
    save.mutate(form);
  }

  const set = (patch: Partial<FormValues>) => setForm((f) => ({ ...f, ...patch }));
  const isEditingExisting = typeof editing === 'number';

  return (
    <>
      <PageHeader
        title="Organization and client companies"
        subtitle="Client companies set the annual leave days for outsourced staff. Departments and job titles are managed under Employees."
        actions={
          editing === null && (
            <Button onClick={startAdd}>
              <Plus className="h-4 w-4" /> Add client company
            </Button>
          )
        }
      />
      <ErrorMessage error={error} />
      {saved && editing === null && <p className="mb-4 text-sm text-slate-500">Saved.</p>}

      {editing !== null && (
        <Card title={isEditingExisting ? 'Edit client company' : 'New client company'} className="mb-6">
          <form onSubmit={onSubmit} className="grid gap-4 sm:grid-cols-2">
            <Field id="cc-name" label="Name" className="sm:col-span-2">
              <input id="cc-name" required maxLength={150} className="input" value={form.name} onChange={(e) => set({ name: e.target.value })} />
            </Field>
            <Field id="cc-name-ar" label="Name in Arabic (optional)" className="sm:col-span-2">
              <input id="cc-name-ar" dir="rtl" maxLength={150} className="input" value={form.nameAr} onChange={(e) => set({ nameAr: e.target.value })} />
            </Field>
            <Field id="cc-leave" label="Annual leave days">
              <input id="cc-leave" type="number" min={0} max={60} required className="input" value={form.annualLeaveDays} onChange={(e) => set({ annualLeaveDays: e.target.value })} />
              <p className="mt-1 text-xs text-slate-500">Between 0 and 60. Applies to outsourced staff from this client.</p>
            </Field>
            {isEditingExisting && (
              <div className="flex items-center gap-2 self-end pb-2">
                <input id="cc-active" type="checkbox" className="h-4 w-4 rounded border-slate-300" checked={form.active} onChange={(e) => set({ active: e.target.checked })} />
                <label htmlFor="cc-active" className="text-sm text-slate-700">Active</label>
              </div>
            )}
            <ErrorMessage error={save.error} />
            <div className="flex gap-2 sm:col-span-2">
              <Button type="submit" loading={save.isPending}>Save</Button>
              <Button type="button" variant="ghost" onClick={() => setEditing(null)}>Cancel</Button>
            </div>
          </form>
        </Card>
      )}

      {isLoading && <Loading />}

      {!isLoading && !error && (
        <Card>
          {clients.length === 0 ? (
            <EmptyState title="No client companies yet">Add one to set its annual leave days.</EmptyState>
          ) : (
            <div className="overflow-x-auto">
              <table className="min-w-full text-sm">
                <thead>
                  <tr className="border-b border-slate-200 text-left text-xs uppercase tracking-wide text-slate-500">
                    <th className="py-2 pr-4 font-medium">Client company</th>
                    <th className="py-2 pr-4 font-medium">Arabic name</th>
                    <th className="whitespace-nowrap py-2 pr-4 text-right font-medium">Annual leave days</th>
                    <th className="whitespace-nowrap py-2 pr-4 text-right font-medium">Active staff</th>
                    <th className="py-2 pr-4 font-medium">Status</th>
                    <th className="py-2 font-medium"><span className="sr-only">Actions</span></th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {clients.map((c) => (
                    <tr key={c.id} className={clsx(editing === c.id && 'bg-brand-50')}>
                      <td className="py-2.5 pr-4 font-medium text-slate-900">{c.name}</td>
                      <td className="py-2.5 pr-4 text-slate-700" dir="rtl">{c.nameAr ?? <span className="text-slate-400">-</span>}</td>
                      <td className="py-2.5 pr-4 text-right tabular-nums">{c.annualLeaveDays}</td>
                      <td className="py-2.5 pr-4 text-right tabular-nums">{c.activeStaff ?? 0}</td>
                      <td className="py-2.5 pr-4">
                        <StatusBadge status={c.active ? 'active' : 'inactive'} />
                      </td>
                      <td className="py-2.5 text-right">
                        <Button variant="ghost" className="px-2 py-1" onClick={() => startEdit(c)} aria-label={`Edit ${c.name}`}>
                          <Pencil className="h-4 w-4" />
                        </Button>
                      </td>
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

function Field({ id, label, className, children }: { id: string; label: string; className?: string; children: ReactNode }) {
  return (
    <div className={className}>
      <label className="label" htmlFor={id}>{label}</label>
      {children}
    </div>
  );
}
