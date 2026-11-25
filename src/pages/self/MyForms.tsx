// Certificates and forms: the employee downloads a ready PDF, saves it and sends it to HR by email.
// Nothing is saved as a request.
import { useState } from 'react';
import { Button } from '../../components/ui/Button';
import { Card } from '../../components/ui/Card';
import { ErrorMessage } from '../../components/ui/Feedback';
import { PageHeader } from '../../components/ui/PageHeader';
import { downloadFile } from '../../lib/api';

const CERTIFICATES = [
  { code: 'SALARY_CERT', title: 'Salary certificate', hint: 'For a bank, embassy or loan' },
  { code: 'EMPLOYMENT_CERT', title: 'Employment certificate', hint: 'To whom it may concern' },
  { code: 'EXPERIENCE_CERT', title: 'Experience certificate', hint: 'Role and service period' },
  { code: 'NOC', title: 'No objection letter (NOC)', hint: 'Travel, visa or other' },
];

const FORMS = [
  { code: 'BANK_CHANGE', title: 'Bank account change', hint: 'New bank and IBAN' },
  { code: 'DETAILS_CHANGE', title: 'Personal details change', hint: 'Name, marital status, ID, contact' },
  { code: 'REIMBURSEMENT', title: 'Reimbursement claim', hint: 'Taxi, travel, purchases' },
];

export default function MyForms() {
  const [addressedTo, setAddressedTo] = useState('');
  const [purpose, setPurpose] = useState('');
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<unknown>(null);

  async function download(path: string, code: string) {
    setBusy(code);
    setError(null);
    try {
      await downloadFile(path, `${code.toLowerCase()}.pdf`);
    } catch (err) {
      setError(err);
    } finally {
      setBusy(null);
    }
  }

  const letterQuery = new URLSearchParams(
    Object.entries({ addressedTo: addressedTo.trim(), purpose: purpose.trim() }).filter(([, v]) => v),
  ).toString();

  return (
    <>
      <PageHeader title="Certificates & forms" subtitle="Download a ready PDF, save it, and send it to HR by email." />
      <ErrorMessage error={error} />

      <Card title="Certificates" className="mb-6">
        <div className="mb-4 grid gap-3 sm:grid-cols-2">
          <label className="block text-sm">
            <span className="label">Addressed to (optional)</span>
            <input className="input" maxLength={150} value={addressedTo} onChange={(e) => setAddressedTo(e.target.value)} placeholder="e.g. National Bank of Bahrain" />
          </label>
          <label className="block text-sm">
            <span className="label">Purpose (optional)</span>
            <input className="input" maxLength={255} value={purpose} onChange={(e) => setPurpose(e.target.value)} placeholder="e.g. Opening a bank account" />
          </label>
        </div>
        <ul className="divide-y divide-slate-100">
          {CERTIFICATES.map((c) => (
            <li key={c.code} className="flex items-center justify-between gap-3 py-3">
              <div>
                <p className="text-sm font-medium text-slate-900">{c.title}</p>
                <p className="text-xs text-slate-500">{c.hint}</p>
              </div>
              <Button variant="secondary" loading={busy === c.code}
                onClick={() => download(`/requests/me/letters/${c.code}${letterQuery ? `?${letterQuery}` : ''}`, c.code)}>
                Download PDF
              </Button>
            </li>
          ))}
        </ul>
      </Card>

      <Card title="Forms">
        <ul className="divide-y divide-slate-100">
          {FORMS.map((f) => (
            <li key={f.code} className="flex items-center justify-between gap-3 py-3">
              <div>
                <p className="text-sm font-medium text-slate-900">{f.title}</p>
                <p className="text-xs text-slate-500">{f.hint}</p>
              </div>
              <Button variant="secondary" loading={busy === f.code} onClick={() => download(`/requests/me/forms/${f.code}`, f.code)}>
                Download PDF
              </Button>
            </li>
          ))}
        </ul>
      </Card>

      <p className="mt-4 text-xs text-slate-500">
        Fill in the form by hand or on screen, sign it, and send it to HR by email with any attachments.
      </p>
    </>
  );
}
