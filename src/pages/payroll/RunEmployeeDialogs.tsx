// Payroll run: change an employee's contract from the run. Saving creates a new contract version,
// the same way the contract page does, and the previous contract is kept as renewed.
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import dayjs from 'dayjs';
import { useRef, useState, type FormEvent } from 'react';
import * as contractsApi from '../../api/contracts';
import { Button } from '../../components/ui/Button';
import { ErrorMessage } from '../../components/ui/Feedback';
import { Modal } from '../../components/ui/Modal';
import { Loading } from '../../components/ui/Spinner';
import { fmtMoney } from '../../lib/format';
import type { Contract, SalaryItem } from '../../types';
import { packageTotals } from '../contracts/packageMath';
import { Field, TextInput } from '../employees/onboarding/fields';

type Terms = NonNullable<Contract['terms']>;

const PROBATION = [['0', 'No probation'], ['1', '1 month'], ['2', '2 months'], ['3', '3 months'], ['6', '6 months']] as const;
const NOTICE = [['15', '15 days'], ['30', '30 days'], ['60', '60 days'], ['90', '90 days']] as const;

interface Comp { id: number; kind: SalaryItem['kind']; label: string; amount: string; paid: SalaryItem['paid'] }

interface FormState {
  contractType: 'unlimited' | 'limited';
  title: string;
  employingEntity: string;
  jobTitle: string;
  startDate: string;
  endDate: string;
  weeklyHours: string;
  probationMonths: string;
  noticeDays: string;
  annualLeaveDays: string;
  basic: string;
  housing: string;
  transport: string;
  notes: string;
}

export function ContractEditDialog({ employee, runStatus, currency, onClose }: {
  employee: { id: number; name: string };
  runStatus: string;
  currency: string;
  onClose: () => void;
}) {
  // the contract that is active now; saving replaces it with the new terms
  const active = useQuery({
    queryKey: ['contracts', 'active', employee.id],
    queryFn: () => contractsApi.list({ employeeId: employee.id, state: 'Active' }),
  });
  const current = active.data?.[0];

  return (
    <Modal title={`Contract · ${employee.name}`} open onClose={onClose} size="xl">
      {active.isLoading && <Loading />}
      <ErrorMessage error={active.error} />
      {active.data && !current && (
        <p className="text-sm text-slate-600">This employee has no active contract yet. Create one on the Contracts page first.</p>
      )}
      {current && current.contractType !== 'internship' && (
        <ContractEditForm key={current.id} current={current} runStatus={runStatus} currency={currency} onClose={onClose} />
      )}
      {current && current.contractType === 'internship' && (
        <p className="text-sm text-slate-600">Intern stipend contracts are edited on the Contracts page.</p>
      )}
    </Modal>
  );
}

function ContractEditForm({ current, runStatus, currency, onClose }: {
  current: Contract;
  runStatus: string;
  currency: string;
  onClose: () => void;
}) {
  const qc = useQueryClient();
  const terms: Partial<Terms> = current.terms ?? {};
  const ymd = (d: string | null) => (d ? d.slice(0, 10) : '');
  const nextId = useRef(100);

  const [f, setF] = useState<FormState>({
    contractType: current.contractType === 'limited' ? 'limited' : 'unlimited',
    title: current.title ?? '',
    employingEntity: terms.employingEntity ?? '',
    jobTitle: current.jobTitle ?? '',
    startDate: dayjs().format('YYYY-MM-DD'),
    endDate: ymd(current.endDate),
    weeklyHours: String(current.weeklyHours ?? 40),
    probationMonths: String(terms.probationMonths ?? 3),
    noticeDays: String(terms.noticeDays ?? 30),
    annualLeaveDays: String(terms.annualLeaveDays ?? 30),
    basic: String(Number(current.basicSalary ?? 0)),
    housing: String(Number(current.housingAllowance ?? 0)),
    transport: String(Number(current.transportAllowance ?? 0)),
    notes: current.notes ?? '',
  });
  const [comps, setComps] = useState<Comp[]>(() =>
    (terms.items ?? []).map((i, n) => ({ id: n + 1, kind: i.kind, label: i.label, amount: String(i.amount), paid: i.paid }))
  );
  const [localError, setLocalError] = useState<string | null>(null);
  const [saved, setSaved] = useState(false);

  const set = <K extends keyof FormState>(k: K, v: FormState[K]) => setF((s) => ({ ...s, [k]: v }));
  const addComp = (kind: SalaryItem['kind']) =>
    setComps((rows) => [...rows, { id: nextId.current++, kind, label: '', amount: '', paid: kind === 'bonus' ? 'yearly' : 'monthly' }]);
  const updComp = (id: number, patch: Partial<Comp>) =>
    setComps((rows) => rows.map((r) => (r.id === id ? { ...r, ...patch, paid: patch.kind === 'bonus' ? 'yearly' : (patch.paid ?? r.paid) } : r)));
  const remComp = (id: number) => setComps((rows) => rows.filter((r) => r.id !== id));

  const items: SalaryItem[] = comps.map((c) => ({ kind: c.kind, label: c.label.trim(), amount: Number(c.amount) || 0, paid: c.paid }));
  const totals = packageTotals({
    basic: Number(f.basic) || 0,
    housing: Number(f.housing) || 0,
    transport: Number(f.transport) || 0,
    items,
  });

  const save = useMutation({
    mutationFn: () => contractsApi.create({
      employeeId: current.employeeId,
      contractType: f.contractType,
      title: f.title.trim() || undefined,
      employingEntity: f.employingEntity.trim() || undefined,
      jobTitle: f.jobTitle.trim() || undefined,
      startDate: f.startDate,
      endDate: f.contractType === 'limited' ? f.endDate : undefined,
      basicSalary: Number(f.basic),
      housingAllowance: Number(f.housing) || 0,
      transportAllowance: Number(f.transport) || 0,
      weeklyHours: Number(f.weeklyHours) || undefined,
      probationMonths: Number(f.probationMonths),
      noticeDays: Number(f.noticeDays),
      annualLeaveDays: Number(f.annualLeaveDays),
      items,
      notes: f.notes.trim() || undefined,
    }),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['contracts'] });
      qc.invalidateQueries({ queryKey: ['payroll'] });
      setSaved(true);
    },
  });

  function onSubmit(e: FormEvent) {
    e.preventDefault();
    setLocalError(null);
    if (!f.startDate) return setLocalError('Enter the start date');
    if (f.contractType === 'limited' && !f.endDate) return setLocalError('A limited contract needs an end date');
    if (f.contractType === 'limited' && f.endDate <= f.startDate) return setLocalError('The end date must be after the start date');
    if (!(Number(f.basic) > 0)) return setLocalError('Enter the basic salary');
    if (comps.some((c) => !c.label.trim() || !(Number(c.amount) > 0))) return setLocalError('Each salary component needs a name and an amount');
    save.mutate();
  }

  if (saved) {
    return (
      <div className="space-y-4 text-sm text-slate-700">
        <p>The new contract is now the active one for this employee.</p>
        {runStatus === 'draft'
          ? <p>Press <span className="font-medium">Recalculate</span> on this run so the new pay reaches the payslips.</p>
          : <p>This run is already {runStatus.replace('_', ' ')}. The new contract applies from the next run.</p>}
        <div className="flex justify-end"><Button onClick={onClose}>Close</Button></div>
      </div>
    );
  }

  const money = (v: string, set: (v: string) => void) => (
    <TextInput type="number" step="0.001" min="0" value={v} onChange={set} className="text-right" />
  );

  return (
    <form onSubmit={onSubmit} noValidate className="space-y-5">
      <div className="grid gap-4 md:grid-cols-3">
        <Field label="Contract name (English)">
          <TextInput value={f.title} onChange={(v) => set('title', v)} maxLength={150} />
        </Field>
        <Field label="Contract type" required>
          <select className="input" value={f.contractType} onChange={(e) => set('contractType', e.target.value as 'unlimited' | 'limited')}>
            <option value="unlimited">Unlimited (indefinite)</option>
            <option value="limited">Limited (fixed term)</option>
          </select>
        </Field>
        <Field label="Employing entity" hint="Leave empty to use the company name in Settings">
          <TextInput value={f.employingEntity} onChange={(v) => set('employingEntity', v)} maxLength={100} />
        </Field>
        <Field label="Job title">
          <TextInput value={f.jobTitle} onChange={(v) => set('jobTitle', v)} maxLength={100} />
        </Field>
        <Field label="Working hours / week">
          <TextInput type="number" min="1" max="60" value={f.weeklyHours} onChange={(v) => set('weeklyHours', v)} />
        </Field>
        <Field label="Annual leave (days)">
          <TextInput type="number" min="0" max="60" value={f.annualLeaveDays} onChange={(v) => set('annualLeaveDays', v)} />
        </Field>
        <Field label="Start date" required hint="The new terms start on this date">
          <TextInput type="date" value={f.startDate} onChange={(v) => set('startDate', v)} />
        </Field>
        <Field label="End date" required={f.contractType === 'limited'} hint={f.contractType === 'unlimited' ? 'Open-ended' : undefined}>
          <TextInput type="date" value={f.endDate} disabled={f.contractType === 'unlimited'} onChange={(v) => set('endDate', v)} />
        </Field>
        <Field label="Probation period">
          <select className="input" value={f.probationMonths} onChange={(e) => set('probationMonths', e.target.value)}>
            {PROBATION.map(([v, l]) => <option key={v} value={v}>{l}</option>)}
          </select>
        </Field>
        <Field label="Notice period">
          <select className="input" value={f.noticeDays} onChange={(e) => set('noticeDays', e.target.value)}>
            {NOTICE.map(([v, l]) => <option key={v} value={v}>{l}</option>)}
          </select>
        </Field>
      </div>

      <div>
        <p className="mb-2 text-sm font-medium text-slate-700">Salary package (monthly, {currency})</p>
        <table className="min-w-full text-sm">
          <thead>
            <tr className="text-left text-slate-500">
              <th className="px-2 py-1.5 font-medium">Component</th>
              <th className="px-2 py-1.5 font-medium">Type</th>
              <th className="px-2 py-1.5 font-medium">Paid</th>
              <th className="px-2 py-1.5 text-right font-medium">Amount</th>
              <th className="w-8" />
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            <tr>
              <td className="px-2 py-2">Basic salary</td><td className="px-2 py-2">Earning</td><td className="px-2 py-2">Monthly</td>
              <td className="w-40 px-2 py-1">{money(f.basic, (v) => set('basic', v))}</td><td />
            </tr>
            <tr>
              <td className="px-2 py-2">Housing allowance</td><td className="px-2 py-2">Allowance</td><td className="px-2 py-2">Monthly</td>
              <td className="px-2 py-1">{money(f.housing, (v) => set('housing', v))}</td><td />
            </tr>
            <tr>
              <td className="px-2 py-2">Transport allowance</td><td className="px-2 py-2">Allowance</td><td className="px-2 py-2">Monthly</td>
              <td className="px-2 py-1">{money(f.transport, (v) => set('transport', v))}</td><td />
            </tr>
            {comps.map((c) => (
              <tr key={c.id}>
                <td className="px-2 py-1">
                  <TextInput value={c.label} placeholder="Name" maxLength={80} onChange={(v) => updComp(c.id, { label: v })} />
                </td>
                <td className="px-2 py-1">
                  <select className="input" value={c.kind} onChange={(e) => updComp(c.id, { kind: e.target.value as SalaryItem['kind'] })}>
                    <option value="allowance">Allowance</option>
                    <option value="deduction">Deduction</option>
                    <option value="bonus">Bonus</option>
                  </select>
                </td>
                <td className="px-2 py-1">
                  <select className="input" value={c.paid} disabled={c.kind === 'bonus'} onChange={(e) => updComp(c.id, { paid: e.target.value as SalaryItem['paid'] })}>
                    <option value="monthly">Monthly</option>
                    <option value="yearly">Yearly</option>
                  </select>
                </td>
                <td className="w-40 px-2 py-1">{money(c.amount, (v) => updComp(c.id, { amount: v }))}</td>
                <td className="px-2 py-1">
                  <button type="button" className="text-slate-400 hover:text-red-600" aria-label="Remove component" onClick={() => remComp(c.id)}>✕</button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
        <div className="mt-3 flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap gap-2">
            <Button type="button" variant="secondary" onClick={() => addComp('allowance')}>+ Allowance</Button>
            <Button type="button" variant="secondary" onClick={() => addComp('deduction')}>+ Deduction</Button>
            <Button type="button" variant="secondary" onClick={() => addComp('bonus')}>+ Bonus</Button>
          </div>
          <p className="text-xs text-slate-500">
            Gross {fmtMoney(totals.gross)} · Net {fmtMoney(totals.net)} before social insurance
          </p>
        </div>
      </div>

      <Field label="Notes">
        <textarea className="input min-h-16" maxLength={500} value={f.notes} onChange={(e) => set('notes', e.target.value)} />
      </Field>

      <p className="text-xs text-slate-500">
        Saving makes this the active contract. The previous contract is kept as renewed, so the history stays.
      </p>
      {localError && <p className="text-sm text-red-600">{localError}</p>}
      <ErrorMessage error={save.error} />
      <div className="flex justify-end gap-3">
        <Button type="button" variant="secondary" onClick={onClose}>Cancel</Button>
        <Button type="submit" loading={save.isPending}>Save new contract</Button>
      </div>
    </form>
  );
}
