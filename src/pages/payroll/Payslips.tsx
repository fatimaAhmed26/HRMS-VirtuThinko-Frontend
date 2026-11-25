import { useMutation, useQuery } from '@tanstack/react-query';
import clsx from 'clsx';
import dayjs from 'dayjs';
import { useState } from 'react';
import * as payrollApi from '../../api/payroll';
import type { PayLine } from '../../api/payroll';
import { useAuth } from '../../auth/useAuth';
import { Button } from '../../components/ui/Button';
import { Card } from '../../components/ui/Card';
import { ErrorMessage } from '../../components/ui/Feedback';
import { PageHeader } from '../../components/ui/PageHeader';
import GosiBanner from '../../components/payroll/GosiBanner';
import { StatusBadge } from '../../components/ui/StatusBadge';
import { Loading } from '../../components/ui/Spinner';
import { currencyOf, fmtMoney, monthName } from '../../lib/format';
import { P } from '../../lib/permissions';
import type { Entity } from '../../types';

const COMPANY: Record<Entity, string> = { BH: 'VirtuThinko W.L.L.', SA: 'VirtuThinko Company' };
// payslips are emailed once the bank file has been processed
const EMAILABLE = ['processed', 'paid'];

function Info({ label, value }: { label: string; value: string }) {
  return (
    <div>
      <dt className="text-xs text-slate-500">{label}</dt>
      <dd className="font-medium text-slate-900">{value}</dd>
    </div>
  );
}

function Lines({ title, lines, total, currency }: { title: string; lines: PayLine[]; total: string; currency: string }) {
  return (
    <div className="mb-4">
      <p className="mb-1 text-xs font-semibold uppercase tracking-wide text-slate-500">{title}</p>
      <table className="w-full text-sm">
        <tbody className="divide-y divide-slate-100">
          {lines.length === 0 && <tr><td className="py-1.5 text-slate-500">None</td><td /></tr>}
          {lines.map((l, i) => (
            <tr key={`${l.code}-${i}`}>
              <td className="py-1.5">
                {l.name}
                {l.rate !== undefined && <span className="text-xs text-slate-500"> ({l.rate}%)</span>}
              </td>
              <td className="py-1.5 text-right tabular-nums">{fmtMoney(l.amount, currency)}</td>
            </tr>
          ))}
          <tr className="font-semibold">
            <td className="py-1.5">Total</td>
            <td className="py-1.5 text-right tabular-nums">{fmtMoney(total, currency)}</td>
          </tr>
        </tbody>
      </table>
    </div>
  );
}

export default function Payslips() {
  const { can } = useAuth();
  const [runId, setRunId] = useState<number | null>(null);
  const [selected, setSelected] = useState<number | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const runs = useQuery({ queryKey: ['payroll', 'runs', 'all'], queryFn: () => payrollApi.runs() });
  const run = useQuery({ queryKey: ['payroll', 'run', runId], queryFn: () => payrollApi.run(runId!), enabled: runId !== null });
  const slip = useQuery({ queryKey: ['payroll', 'payslip', selected], queryFn: () => payrollApi.payslip(selected!), enabled: selected !== null });
  const pdf = useMutation({ mutationFn: (id: number) => payrollApi.payslipPdf(id) });
  const emailOne = useMutation({
    mutationFn: (id: number) => payrollApi.emailPayslip(id),
    onSuccess: () => setNotice('Payslip emailed to the employee.'),
  });
  const emailAll = useMutation({
    mutationFn: (id: number) => payrollApi.emailRunPayslips(id),
    onSuccess: (res) => setNotice(
      res.failed.length === 0
        ? `Sent ${res.sent} payslips.`
        : `Sent ${res.sent}. Not sent: ${res.failed.map((f) => `${f.employeeCode} (${f.message})`).join('; ')}`
    ),
  });

  const r = run.data;
  const cur = r ? currencyOf(r.entity) : 'BHD';
  const canEmail = !!r && EMAILABLE.includes(r.status) && can(P.payrollProcess);

  return (
    <>
      <PageHeader title="Payslips" subtitle="One payroll run at a time. Payslips are emailed to employees once the bank file is processed." />
      <Card className="mb-6">
        <label className="text-sm">
          <span className="mb-1 block font-medium text-slate-700">Payroll run</span>
          <select
            className="input max-w-md"
            value={runId ?? ''}
            onChange={(e) => { setRunId(e.target.value ? Number(e.target.value) : null); setSelected(null); setNotice(null); }}
          >
            <option value="">Select a run…</option>
            {(runs.data ?? []).map((x) => (
              <option key={x.id} value={x.id}>{monthName(x.period)} · {x.entity === 'SA' ? 'Saudi Arabia' : 'Bahrain'} · {x.status.replace('_', ' ')}</option>
            ))}
          </select>
        </label>
      </Card>

      {r && <GosiBanner entity={r.entity} />}
      <div className="mb-4"><ErrorMessage error={pdf.error ?? emailOne.error ?? emailAll.error} /></div>
      {notice && <p className="mb-4 rounded-lg border border-green-200 bg-green-50 px-4 py-3 text-sm text-green-800">{notice}</p>}

      {runId === null ? null : run.isLoading ? <Loading /> : run.error || !r ? <ErrorMessage error={run.error ?? 'Run not found'} /> : (
        <div className="grid gap-6 lg:grid-cols-[300px_1fr]">
          <Card
            title={`${monthName(r.period)} · ${r.entity === 'SA' ? 'KSA' : 'Bahrain'}`}
            action={<StatusBadge status={r.status} />}
          >
            {(r.payslips ?? []).length === 0 ? (
              <p className="py-4 text-center text-sm text-slate-500">No employees in this run.</p>
            ) : (
              <ul className="-mx-2 divide-y divide-slate-100">
                {(r.payslips ?? []).map((p) => (
                  <li key={p.id}>
                    <button
                      type="button"
                      onClick={() => { setSelected(p.id); setNotice(null); }}
                      className={clsx('flex w-full items-center justify-between gap-3 rounded-md px-2 py-2.5 text-left text-sm',
                        selected === p.id ? 'bg-brand-50' : 'hover:bg-slate-50')}
                    >
                      <span>
                        <span className="block font-medium text-slate-900">{p.employeeName}</span>
                        <span className="text-xs text-slate-500">{p.employeeCode}</span>
                      </span>
                      <span className="whitespace-nowrap font-medium tabular-nums">{fmtMoney(p.netSalary, cur)}</span>
                    </button>
                  </li>
                ))}
              </ul>
            )}
            {can(P.payrollProcess) && (
              <div className="mt-4">
                <Button className="w-full" disabled={!canEmail || (r.payslips ?? []).length === 0} loading={emailAll.isPending} onClick={() => emailAll.mutate(r.id)}>
                  Email all payslips
                </Button>
                {!canEmail && <p className="mt-2 text-xs text-slate-500">Available once the payroll is processed.</p>}
              </div>
            )}
          </Card>

          <Card>
            {selected === null ? (
              <p className="py-16 text-center text-sm text-slate-500">Select an employee to see the payslip.</p>
            ) : slip.isLoading ? <Loading /> : slip.error || !slip.data ? (
              <ErrorMessage error={slip.error ?? 'Payslip not found'} />
            ) : (
              <div>
                <div className="mb-4 border-b border-slate-200 pb-3">
                  <p className="font-semibold text-slate-900">{COMPANY[r.entity]}</p>
                  <p className="text-xs text-slate-500">Payslip · {monthName(slip.data.run.period)}</p>
                </div>
                <dl className="mb-5 grid gap-3 text-sm sm:grid-cols-2">
                  <Info label="Employee" value={slip.data.employeeName} />
                  <Info label="Employee ID" value={slip.data.employeeCode} />
                  <Info label="Department" value={slip.data.department ?? '-'} />
                  <Info label="Job title" value={slip.data.jobTitle ?? '-'} />
                  <Info label="Pay date" value={dayjs(`${slip.data.run.period}-25`).format('DD/MM/YYYY')} />
                </dl>
                <Lines title="Earnings" lines={slip.data.earnings} total={slip.data.grossSalary} currency={slip.data.currency} />
                <Lines title="Deductions" lines={slip.data.deductions} total={slip.data.totalDeductions} currency={slip.data.currency} />
                <div className="flex items-center justify-between rounded-lg bg-brand-50 px-4 py-3">
                  <span className="font-medium text-slate-900">Net pay</span>
                  <span className="text-lg font-semibold tabular-nums text-slate-900">{fmtMoney(slip.data.netSalary, slip.data.currency)}</span>
                </div>
                <div className="mt-4 flex flex-wrap justify-end gap-2">
                  <Button variant="secondary" loading={pdf.isPending && pdf.variables === slip.data.id} onClick={() => pdf.mutate(slip.data!.id)}>
                    Download PDF
                  </Button>
                  {can(P.payrollProcess) && (
                    <Button disabled={!canEmail} loading={emailOne.isPending} onClick={() => emailOne.mutate(slip.data!.id)}>
                      Email to employee
                    </Button>
                  )}
                </div>
                {can(P.payrollProcess) && !canEmail && (
                  <p className="mt-2 text-right text-xs text-slate-500">Emailing is available once the payroll is processed.</p>
                )}
              </div>
            )}
          </Card>
        </div>
      )}
    </>
  );
}
