import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import clsx from 'clsx';
import dayjs from 'dayjs';
import { Check } from 'lucide-react';
import { useState, type FormEvent } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import * as payrollApi from '../../api/payroll';
import type { RunAction, SheetRow } from '../../api/payroll';
import { useAuth } from '../../auth/useAuth';
import { Button } from '../../components/ui/Button';
import { Card } from '../../components/ui/Card';
import { ConfirmDialog } from '../../components/ui/ConfirmDialog';
import { ErrorMessage } from '../../components/ui/Feedback';
import { Modal } from '../../components/ui/Modal';
import { PageHeader } from '../../components/ui/PageHeader';
import { Loading } from '../../components/ui/Spinner';
import GosiBanner from '../../components/payroll/GosiBanner';
import { currencyOf, fmtDateTime, fmtMoney, monthName } from '../../lib/format';
import { P, type Permission } from '../../lib/permissions';
import type { Entity, PayrollStatus } from '../../types';
import { ContractEditDialog } from './RunEmployeeDialogs';

// The five stages shown on the design, each one tied to a server status
const STAGES: { status: PayrollStatus; label: string; hint: string }[] = [
  { status: 'draft', label: 'Prepare', hint: 'Changes pulled in' },
  { status: 'under_review', label: 'HR review', hint: 'Check flags & totals' },
  { status: 'approved', label: 'Finance approval', hint: 'Approve the totals' },
  { status: 'processed', label: 'Bank file (WPS)', hint: 'Sent to bank' },
  { status: 'paid', label: 'Paid & payslips sent', hint: 'Payslips available' },
];

// The main button for each stage. The server enforces who may press it.
const FORWARD: Partial<Record<PayrollStatus, { action: RunAction; label: string }>> = {
  draft: { action: 'submit', label: 'Mark reviewed' },
  under_review: { action: 'approve', label: 'Approve' },
  approved: { action: 'process', label: 'Process payroll' },
  processed: { action: 'pay', label: 'Mark as paid' },
};

// "Back a step" returns the run to draft, so it is offered only while it is in review or approval
const BACK_ALLOWED: PayrollStatus[] = ['under_review', 'approved'];

const PERM: Record<RunAction, Permission> = {
  submit: P.payrollEdit, approve: P.payrollApprove, return: P.payrollApprove, process: P.payrollProcess, pay: P.payrollProcess,
};

// money steps that ask for confirmation first
const CONFIRMED_ACTIONS: RunAction[] = ['approve', 'process', 'pay'];
const ACTION_TEXT: Partial<Record<RunAction, { title: string; label: string; message: (month: string) => string }>> = {
  approve: { title: 'Approve payroll?', label: 'Approve', message: (m) => `The payroll for ${m} will be approved.` },
  process: { title: 'Process payroll?', label: 'Process', message: (m) => `The payroll for ${m} will be processed.` },
  pay: { title: 'Mark as paid?', label: 'Mark as paid', message: (m) => `The payroll for ${m} will be marked as paid.` },
};

const ENTITY: Record<Entity, { chip: string; name: string; short: string }> = {
  BH: { chip: 'Bahrain · W.L.L.', name: 'VirtuThinko W.L.L. (Bahrain)', short: 'Bahrain' },
  SA: { chip: 'KSA · Company', name: 'VirtuThinko Company (KSA)', short: 'KSA' },
};

// KSA uses "Housing" where Bahrain says "Accommodation allowance"
const SA_LABEL: Record<string, string> = { accommodation: 'Housing' };

const GROUP_LABEL: Record<string, string> = { salary: 'Salary & allowances', addition: 'Addition', deduction: 'Deductions', total: '' };
const GROUP_CLS: Record<string, string> = { salary: 'bg-brand-700', addition: 'bg-green-700', deduction: 'bg-amber-700', total: '', payment: 'bg-slate-600' };
const GROUP_TINT: Record<string, string> = { salary: 'bg-brand-50', addition: 'bg-green-50', deduction: 'bg-amber-50', total: 'bg-slate-100', payment: 'bg-slate-50' };

// consecutive columns of the same group share one header cell
function groupRuns(columns: payrollApi.SheetColumn[]) {
  const out: { group: string; span: number }[] = [];
  for (const c of columns) {
    const last = out[out.length - 1];
    if (last && last.group === c.group) last.span++;
    else out.push({ group: c.group, span: 1 });
  }
  return out;
}

// why an employee is left out of the run; the server gives a tag, older runs have none
function tagOf(w: object): string {
  return 'tag' in w && typeof (w as { tag: unknown }).tag === 'string' ? (w as { tag: string }).tag : 'Left out';
}

function Metric({ label, value, hint }: { label: string; value: string; hint: string }) {
  return (
    <div className="rounded-xl border border-slate-200 bg-white p-4">
      <p className="text-xs font-medium uppercase tracking-wide text-slate-500">{label}</p>
      <p className="mt-1 text-xl font-semibold tabular-nums text-slate-900">{value}</p>
      <p className="mt-1 text-xs text-slate-500">{hint}</p>
    </div>
  );
}

// A bonus or deduction for one employee in this draft run, for this month only. It is saved as a change
// that another person approves under "Changes this month"; then the run is recalculated.
function AdjustDialog({ target, currency, period, onClose }: {
  target: { employeeId: number; employeeName: string };
  currency: string;
  period: string;
  onClose: () => void;
}) {
  const qc = useQueryClient();
  const types = useQuery({ queryKey: ['payroll', 'item-types'], queryFn: payrollApi.itemTypes });
  const [typeId, setTypeId] = useState('');
  const [amount, setAmount] = useState('');
  const [reason, setReason] = useState('');
  const [formError, setFormError] = useState<string | null>(null);
  const [saved, setSaved] = useState(false);

  const add = useMutation({
    mutationFn: () => payrollApi.createItem({
      employeeId: target.employeeId,
      typeId: Number(typeId),
      amount: Number(amount),
      fromPeriod: period,
      recurring: false,
      reason: reason.trim() || undefined,
    }),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['payroll'] });
      setSaved(true);
    },
  });

  function onSubmit(e: FormEvent) {
    e.preventDefault();
    if (!typeId) return setFormError('Choose a bonus or deduction type');
    if (!(Number(amount) > 0)) return setFormError('Enter an amount greater than 0');
    setFormError(null);
    add.mutate();
  }

  const month = monthName(period);
  return (
    <Modal title={`Bonus or deduction · ${target.employeeName}`} open onClose={onClose} size="sm">
      {saved ? (
        <div className="space-y-4 text-sm text-slate-700">
          <p>Saved for {month} as a change waiting for approval.</p>
          <p>
            Another HR or payroll user approves it under <span className="font-medium">Changes this month</span>. Then press{' '}
            <span className="font-medium">Recalculate</span> on this run to put it in the payslip.
          </p>
          <div className="flex justify-end"><Button onClick={onClose}>Close</Button></div>
        </div>
      ) : (
        <form onSubmit={onSubmit} noValidate className="space-y-4">
          <label className="block text-sm">
            <span className="label">Type</span>
            <select className="input" value={typeId} onChange={(e) => setTypeId(e.target.value)}>
              <option value="">Select…</option>
              {(types.data ?? []).map((t) => (
                <option key={t.id} value={t.id}>{t.name} ({t.kind === 'earning' ? 'addition' : 'deduction'})</option>
              ))}
            </select>
          </label>
          <label className="block text-sm">
            <span className="label">Amount ({currency})</span>
            <input className="input" type="number" min="0" step="0.001" inputMode="decimal" value={amount} onChange={(e) => setAmount(e.target.value)} />
          </label>
          <label className="block text-sm">
            <span className="label">Reason (optional)</span>
            <input className="input" maxLength={255} value={reason} onChange={(e) => setReason(e.target.value)} placeholder="e.g. Performance bonus" />
          </label>
          <p className="text-xs text-slate-500">Applies to {month} only.</p>
          <ErrorMessage error={formError ?? add.error ?? types.error} />
          <div className="flex justify-end gap-3">
            <Button type="button" variant="secondary" onClick={onClose}>Cancel</Button>
            <Button type="submit" loading={add.isPending}>Save change</Button>
          </div>
        </form>
      )}
    </Modal>
  );
}

// KSA invoice number: typed by HR while the run is open, saved when the field loses focus
function InvoiceInput({ value, saving, onSave }: { value: string | null; saving: boolean; onSave: (v: string) => void }) {
  const [text, setText] = useState(value ?? '');
  return (
    <input
      className="input h-8 w-32 px-2 py-1 text-xs"
      maxLength={40}
      placeholder="Invoice no."
      value={text}
      disabled={saving}
      onChange={(e) => setText(e.target.value)}
      onBlur={() => { if (text.trim() !== (value ?? '')) onSave(text.trim()); }}
    />
  );
}

export default function PayrollRunDetail() {
  const { can } = useAuth();
  const id = Number(useParams().id);
  const navigate = useNavigate();
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [pendingAction, setPendingAction] = useState<RunAction | null>(null);
  const [adjusting, setAdjusting] = useState<SheetRow | null>(null);
  const [actionsFor, setActionsFor] = useState<SheetRow | null>(null);
  const [editingContract, setEditingContract] = useState<SheetRow | null>(null);
  const qc = useQueryClient();
  const run = useQuery({ queryKey: ['payroll', 'run', id], queryFn: () => payrollApi.run(id), enabled: id > 0 });
  const allRuns = useQuery({ queryKey: ['payroll', 'runs'], queryFn: () => payrollApi.runs() });
  const refresh = () => qc.invalidateQueries({ queryKey: ['payroll'] });
  const act = useMutation({ mutationFn: (a: RunAction) => payrollApi.transition(id, a), onSuccess: refresh });
  const recalc = useMutation({ mutationFn: () => payrollApi.recalculate(id), onSuccess: refresh });
  const remove = useMutation({
    mutationFn: () => payrollApi.deleteRun(id),
    onSuccess: () => { refresh(); navigate('/payroll'); },
  });
  const bank = useMutation({ mutationFn: () => payrollApi.bankFile(id) });
  const saveInvoice = useMutation({
    mutationFn: ({ payslipId, value }: { payslipId: number; value: string }) => payrollApi.updateInvoice(payslipId, value),
    onSuccess: refresh,
  });
  const sheet = useQuery({ queryKey: ['payroll', 'sheet', id], queryFn: () => payrollApi.sheet(id), enabled: id > 0 });
  const excel = useMutation({ mutationFn: () => payrollApi.sheetExcel(id) });

  if (run.isLoading) return <Loading />;
  if (run.error || !run.data) return <ErrorMessage error={run.error ?? 'Payroll run not found'} />;

  const r = run.data;
  const cur = currencyOf(r.entity);
  const dp = cur === 'SAR' ? 2 : 3;
  const isBH = r.entity === 'BH';
  const t = r.totals?.[0];
  const sheetData = sheet.data;
  const error = (pendingAction ? undefined : act.error) ?? recalc.error ?? bank.error ?? excel.error ?? saveInvoice.error;
  const busy = act.isPending || recalc.isPending || remove.isPending;
  const info = pendingAction ? ACTION_TEXT[pendingAction] : undefined;
  const amt = (v: string) => (Number(v) === 0 ? '—' : Number(v).toLocaleString('en-US', { minimumFractionDigits: dp, maximumFractionDigits: dp }));
  const money = (v: number) => fmtMoney(v.toFixed(dp), cur);

  const from = dayjs(`${r.period}-01`);
  const to = from.endOf('month');
  const payDate = dayjs(`${r.period}-25`); // pay day is the 25th of the payroll month
  const stageIndex = STAGES.findIndex((s) => s.status === r.status);
  const forward = FORWARD[r.status];
  const backAvailable = BACK_ALLOWED.includes(r.status);
  const checks = (r.warnings ?? []).filter((w) => !w.skipped);
  const skipped = (r.warnings ?? []).filter((w) => w.skipped);
  const canAdjust = r.status === 'draft' && can(P.payrollEdit);
  const canEditInvoice = (r.status === 'draft' || r.status === 'under_review') && can(P.payrollEdit);
  // clicking an employee's name opens the actions for that employee (contract, bonus/deduction, record)
  const canOpenRow = canAdjust || can(P.contractManage) || can(P.employeeEdit);

  // the same month's run in the other entity, for the switcher
  const sameMonth = (allRuns.data ?? []).filter((x) => x.period === r.period);

  // columns with no amounts this month are left off the table; gross and net always show
  const visibleCols = sheetData ? sheetData.columns.filter((c) => c.group === 'total' || Number(sheetData.totals[c.key]) !== 0) : [];
  const detailSpan = isBH ? 5 : 4;
  const payHeads = isBH ? ['Payment method', 'Contract'] : ['IBAN', 'Invoice number', 'Payment status'];
  const colLabel = (key: string, label: string) => (r.entity === 'SA' && SA_LABEL[key]) || label;
  const sumGroup = (group: string) =>
    sheetData ? sheetData.columns.filter((c) => c.group === group).reduce((s, c) => s + Number(sheetData.totals[c.key] ?? 0), 0) : null;
  const additions = sumGroup('addition');
  const deductions = sumGroup('deduction');

  return (
    <>
      <p className="text-xs text-slate-500">Payroll / Payroll run</p>
      <PageHeader
        title="Payroll run"
        subtitle="Review, approve and pay this month's salaries."
        actions={
          <div className="flex flex-wrap gap-2">
            {(['BH', 'SA'] as Entity[]).map((e) => {
              const match = e === r.entity ? r : sameMonth.find((x) => x.entity === e);
              const active = e === r.entity;
              return (
                <button
                  key={e}
                  type="button"
                  disabled={!match}
                  title={match ? undefined : 'No run for this month yet'}
                  onClick={() => { if (match && !active) navigate(`/payroll/runs/${match.id}`); }}
                  className={clsx(
                    'rounded-full border px-3 py-1 text-xs font-medium disabled:opacity-40',
                    active ? 'border-brand-600 bg-brand-600 text-white' : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-50'
                  )}
                >
                  {ENTITY[e].chip}
                </button>
              );
            })}
          </div>
        }
      />

      <div className="mb-4 flex flex-wrap items-center gap-2">
        {r.status === 'draft' && can(P.payrollEdit) && (
          <Button variant="secondary" loading={recalc.isPending} disabled={busy} onClick={() => recalc.mutate()}>Recalculate</Button>
        )}
        {(r.status === 'processed' || r.status === 'paid') && can(P.payrollProcess) && (
          <Button variant="secondary" loading={bank.isPending} onClick={() => bank.mutate()}>Bank file</Button>
        )}
        {r.status === 'draft' && can(P.payrollEdit) && (
          <Button variant="secondary" className="text-red-700" disabled={busy} onClick={() => { remove.reset(); setConfirmDelete(true); }}>
            Delete draft
          </Button>
        )}
      </div>
      <div className="mb-4"><ErrorMessage error={error} /></div>

      <GosiBanner entity={r.entity} />
      {checks.length > 0 && (
        <div className="mb-4 rounded-lg border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-900">
          <p className="font-medium">Check before approving</p>
          <ul className="mt-1 list-disc space-y-0.5 pl-5">
            {checks.map((w, i) => (
              <li key={i}>{w.employee ? <span className="font-medium">{w.employee}: </span> : null}{w.message}</li>
            ))}
          </ul>
        </div>
      )}

      <Card
        title={`${monthName(r.period)} payroll · ${ENTITY[r.entity].name}`}
        className="mb-6"
        action={
          <div className="flex flex-wrap gap-2">
            {backAvailable && can(P.payrollApprove) && (
              <Button variant="secondary" loading={act.isPending && act.variables === 'return'} disabled={busy} onClick={() => act.mutate('return')}>
                Back a step
              </Button>
            )}
            {forward && can(PERM[forward.action]) && (
              <Button
                loading={act.isPending && act.variables === forward.action}
                disabled={busy}
                onClick={() => {
                  if (CONFIRMED_ACTIONS.includes(forward.action)) { act.reset(); setPendingAction(forward.action); } else act.mutate(forward.action);
                }}
              >
                {forward.label}
              </Button>
            )}
          </div>
        }
      >
        <p className="mb-4 text-sm text-slate-500">
          Pay date {payDate.format('DD/MM/YYYY')} · period {from.format('DD/MM/YYYY')} – {to.format('DD/MM/YYYY')} · {cur}
        </p>
        <ol className="grid gap-3 md:grid-cols-5">
          {STAGES.map((s, i) => {
            const done = i < stageIndex || r.status === 'paid';
            const current = i === stageIndex && r.status !== 'paid';
            return (
              <li key={s.status} className={clsx('rounded-lg border px-3 py-3', current ? 'border-brand-600 bg-brand-50' : 'border-slate-200 bg-white')}>
                <div className="flex items-center gap-2">
                  <span className={clsx(
                    'flex h-6 w-6 shrink-0 items-center justify-center rounded-full text-xs font-semibold',
                    done ? 'bg-green-600 text-white' : current ? 'bg-brand-600 text-white' : 'bg-slate-100 text-slate-500'
                  )}>
                    {done ? <Check className="h-3.5 w-3.5" /> : i + 1}
                  </span>
                  <span className="text-sm font-medium text-slate-900">{s.label}</span>
                </div>
                <p className="mt-1 text-xs text-slate-500">{s.hint}</p>
              </li>
            );
          })}
        </ol>
        <p className="mt-4 text-xs text-slate-500">
          Approved {fmtDateTime(r.approvedAt)} · Processed {fmtDateTime(r.processedAt)} · Paid {fmtDateTime(r.paidAt)}
        </p>
      </Card>

      <div className="mb-6 grid gap-4 sm:grid-cols-2 lg:grid-cols-5">
        <Metric label="Employees paid" value={String(sheetData?.rows.length ?? t?.employees ?? 0)} hint="active contracts" />
        <Metric label="Gross salary" value={sheetData ? money(Number(sheetData.totals.gross)) : '—'} hint="basic + allowances" />
        <Metric label="Total additions" value={additions === null ? '—' : money(additions)} hint="reimbursement, incentive, overtime" />
        <Metric label="Total deductions" value={deductions === null ? '—' : money(deductions)} hint="SIO, loans, leave" />
        <Metric label="Net pay" value={sheetData ? money(Number(sheetData.totals.net)) : '—'} hint={`to bank on ${payDate.format('DD/MM')}`} />
      </div>

      <Card
        title={`${ENTITY[r.entity].name} | Payroll – ${monthName(r.period)}`}
        action={
          <div className="flex items-center gap-3 text-xs text-slate-500">
            <span>All amounts in {cur}</span>
            <Button variant="secondary" loading={excel.isPending} onClick={() => excel.mutate()}>Export Excel</Button>
          </div>
        }
      >
        {sheet.isLoading && <Loading />}
        {sheet.error && <ErrorMessage error={sheet.error} />}
        {sheetData && sheetData.rows.length === 0 && <p className="py-6 text-center text-sm text-slate-500">No employees in this run.</p>}
        {sheetData && sheetData.rows.length > 0 && (
          <div className="overflow-x-auto">
            <table className="min-w-full text-xs">
              <thead>
                <tr>
                  <th colSpan={detailSpan} className="bg-slate-800 px-2 py-1.5 text-left text-white">Employee details</th>
                  {groupRuns(visibleCols).map((g, i) => (
                    <th key={i} colSpan={g.span} className={clsx('px-2 py-1.5 text-center text-white', GROUP_CLS[g.group])}>{GROUP_LABEL[g.group]}</th>
                  ))}
                  <th colSpan={payHeads.length} className={clsx('px-2 py-1.5 text-center text-white', GROUP_CLS.payment)}>
                    {isBH ? 'Payment & contract' : 'Payment'}
                  </th>
                  {canAdjust && <th className="bg-slate-800" />}
                </tr>
                <tr className="text-left text-slate-500">
                  <th className="px-2 py-2">No.</th>
                  <th className="px-2 py-2">Employee name</th>
                  <th className="px-2 py-2 text-right">Working days</th>
                  {isBH && <th className="px-2 py-2">Client</th>}
                  <th className="px-2 py-2">Job title</th>
                  {visibleCols.map((c) => (
                    <th key={c.key} className={clsx('px-2 py-2 text-right font-medium text-slate-700', GROUP_TINT[c.group])}>{colLabel(c.key, c.label)}</th>
                  ))}
                  {payHeads.map((h) => (
                    <th key={h} className={clsx('px-2 py-2 font-medium text-slate-700', GROUP_TINT.payment)}>{h}</th>
                  ))}
                  {canAdjust && <th />}
                </tr>
              </thead>
              <tbody>
                {sheetData.rows.map((row) => (
                  <tr key={row.payslipId} className="border-t border-slate-100">
                    <td className="px-2 py-2">{row.no}</td>
                    <td className="px-2 py-2 font-medium text-slate-900">
                      {canOpenRow ? (
                        <button type="button" className="text-left font-medium text-brand-700 hover:underline" onClick={() => setActionsFor(row)}>
                          {row.employeeName}
                        </button>
                      ) : row.employeeName}
                    </td>
                    <td className="px-2 py-2 text-right">{row.workingDays}</td>
                    {isBH && <td className="px-2 py-2">{row.client}</td>}
                    <td className="px-2 py-2">{row.jobTitle}</td>
                    {visibleCols.map((c) => (
                      <td key={c.key} className="px-2 py-2 text-right tabular-nums">{amt(row.amounts[c.key])}</td>
                    ))}
                    {isBH ? (
                      <>
                        <td className={clsx('px-2 py-2', !row.paymentMethod && 'text-amber-700')}>{row.paymentMethod ?? 'Missing bank details'}</td>
                        <td className="px-2 py-2">{row.contractStatus}</td>
                      </>
                    ) : (
                      <>
                        <td className="whitespace-nowrap px-2 py-2 font-mono text-[11px]">{row.iban ?? '—'}</td>
                        <td className="px-2 py-2">
                          {canEditInvoice ? (
                            <InvoiceInput
                              key={row.payslipId}
                              value={row.invoiceNumber}
                              saving={saveInvoice.isPending && saveInvoice.variables?.payslipId === row.payslipId}
                              onSave={(v) => saveInvoice.mutate({ payslipId: row.payslipId, value: v })}
                            />
                          ) : (row.invoiceNumber ?? '—')}
                        </td>
                        <td className="px-2 py-2">{row.paymentStatus}</td>
                      </>
                    )}
                    {canAdjust && (
                      <td className="whitespace-nowrap px-2 py-2 text-right">
                        <Button variant="secondary" className="px-2.5 py-1 text-xs" onClick={() => setAdjusting(row)}>Change</Button>
                      </td>
                    )}
                  </tr>
                ))}
                <tr className="border-t-2 border-slate-300 font-semibold">
                  <td colSpan={detailSpan} className="px-2 py-2">Total</td>
                  {visibleCols.map((c) => (
                    <td key={c.key} className="px-2 py-2 text-right tabular-nums">{amt(sheetData.totals[c.key])}</td>
                  ))}
                  <td colSpan={payHeads.length} />
                  {canAdjust && <td />}
                </tr>
              </tbody>
            </table>
          </div>
        )}
        {canOpenRow && (
          <p className="mt-3 text-xs text-slate-500">
            Click an employee's name to edit their contract, add a bonus or deduction, or open their record.
            {canAdjust && ' A bonus or deduction is approved by a second person under Changes this month, then press Recalculate.'}
          </p>
        )}
      </Card>

      <Card title="Not in this run" className="mt-6">
        {skipped.length === 0 ? (
          <p className="flex items-center gap-3 text-sm text-slate-600">
            <span className="rounded bg-slate-100 px-2 py-0.5 text-xs text-slate-600">None</span>
            All {ENTITY[r.entity].short} contracts are active
          </p>
        ) : (
          <ul className="divide-y divide-slate-100 text-sm">
            {skipped.map((w, i) => (
              <li key={i} className="flex flex-wrap items-center gap-3 py-2.5">
                <span className="font-medium text-slate-900">{w.employee ?? 'Employee'}</span>
                <span className="rounded bg-red-50 px-2 py-0.5 text-xs text-red-700">{tagOf(w)}</span>
                <span className="text-slate-600">{w.message}</span>
              </li>
            ))}
          </ul>
        )}
      </Card>

      {actionsFor && (
        <Modal title={actionsFor.employeeName} open onClose={() => setActionsFor(null)} size="sm">
          <div className="space-y-2">
            {can(P.contractManage) && (
              <Button variant="secondary" className="w-full justify-start" onClick={() => { setEditingContract(actionsFor); setActionsFor(null); }}>
                Edit contract
              </Button>
            )}
            {canAdjust && (
              <Button variant="secondary" className="w-full justify-start" onClick={() => { setAdjusting(actionsFor); setActionsFor(null); }}>
                Add bonus or deduction
              </Button>
            )}
            {can(P.employeeEdit) && (
              <Link
                to={`/employees/${actionsFor.employeeId}/edit`}
                className="block rounded-lg border border-slate-200 px-4 py-2 text-center text-sm font-medium text-slate-700 hover:bg-slate-50"
              >
                Open full employee record
              </Link>
            )}
          </div>
        </Modal>
      )}

      {editingContract && (
        <ContractEditDialog
          key={editingContract.payslipId}
          employee={{ id: editingContract.employeeId, name: editingContract.employeeName }}
          runStatus={r.status}
          currency={cur}
          onClose={() => setEditingContract(null)}
        />
      )}

      {adjusting && (
        <AdjustDialog key={adjusting.payslipId} target={adjusting} currency={cur} period={r.period} onClose={() => setAdjusting(null)} />
      )}

      <ConfirmDialog
        open={confirmDelete}
        title="Delete this draft?"
        message={`The draft payroll run for ${monthName(r.period)} will be deleted. This cannot be undone.`}
        loading={remove.isPending}
        error={remove.error}
        onCancel={() => setConfirmDelete(false)}
        onConfirm={() => remove.mutate()}
      />
      <ConfirmDialog
        open={!!pendingAction}
        title={info?.title ?? ''}
        message={info ? info.message(monthName(r.period)) : ''}
        confirmLabel={info?.label ?? 'Confirm'}
        loading={act.isPending}
        error={act.error}
        onCancel={() => setPendingAction(null)}
        onConfirm={() => { if (pendingAction) act.mutate(pendingAction, { onSuccess: () => setPendingAction(null) }); }}
      />
    </>
  );
}
