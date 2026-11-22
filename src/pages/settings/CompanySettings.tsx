import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Save, Upload } from 'lucide-react';
import { useState, type FormEvent, type ReactNode } from 'react';
import * as settingsApi from '../../api/settings';
import { Button } from '../../components/ui/Button';
import { Card } from '../../components/ui/Card';
import { ErrorMessage } from '../../components/ui/Feedback';
import { PageHeader } from '../../components/ui/PageHeader';
import { Loading } from '../../components/ui/Spinner';

const FIELDS: (keyof settingsApi.CompanySettingsInput)[] = [
  'companyName', 'companyAddress', 'companyPhone', 'companyEmail', 'companyWebsite',
  'workdayStart', 'workdayEnd', 'expiryAlertDays', 'hrSignatoryName', 'hrSignatoryTitle', 'ceoName', 'ceoTitle',
];

function toForm(s: settingsApi.CompanySettings): settingsApi.CompanySettingsInput {
  return Object.fromEntries(FIELDS.map((k) => [k, s[k] ?? ''])) as unknown as settingsApi.CompanySettingsInput;
}

// Company name, logo, contact details, working hours and the names printed on letters (requirements section 25)
export default function CompanySettings() {
  const qc = useQueryClient();
  const { data, isLoading, error } = useQuery({ queryKey: ['settings'], queryFn: settingsApi.get });

  if (isLoading) return <Loading />;
  if (error) {
    return (
      <>
        <PageHeader title="Company settings" />
        <ErrorMessage error={error} />
      </>
    );
  }
  if (!data) return null;

  // The form is mounted once the settings are loaded, so it starts from the saved values
  return (
    <SettingsForm
      initial={data}
      onSaved={(s) => qc.setQueryData(['settings'], s)}
      onLogoChanged={() => qc.invalidateQueries({ queryKey: ['settings'] })}
    />
  );
}

function SettingsForm({
  initial,
  onSaved,
  onLogoChanged,
}: {
  initial: settingsApi.CompanySettings;
  onSaved: (s: settingsApi.CompanySettings) => void;
  onLogoChanged: () => void;
}) {
  const [form, setForm] = useState(() => toForm(initial));
  const [saved, setSaved] = useState(false);
  const [logoVersion, setLogoVersion] = useState(0);
  const hasLogo = Boolean(initial.companyLogo);

  const save = useMutation({
    mutationFn: (data: Partial<settingsApi.CompanySettingsInput>) => settingsApi.update(data),
    onSuccess: (s) => {
      onSaved(s);
      setSaved(true);
    },
  });

  const upload = useMutation({
    mutationFn: (file: File) => settingsApi.uploadLogo(file),
    onSuccess: () => {
      setLogoVersion((v) => v + 1); // reloads the preview
      onLogoChanged(); // refetches settings so hasLogo reflects the stored file
    },
  });

  const set = (patch: Partial<settingsApi.CompanySettingsInput>) => {
    setSaved(false);
    setForm((f) => ({ ...f, ...patch }));
  };

  function onSubmit(e: FormEvent) {
    e.preventDefault();
    save.mutate(form);
  }

  function onLogo(file: File | undefined) {
    if (file) upload.mutate(file);
  }

  return (
    <>
      <PageHeader
        title="Company settings"
        subtitle="These details appear on payslips, letters and reports."
        actions={
          <div className="flex items-center gap-3">
            {saved && <span className="text-sm text-slate-500">Saved</span>}
            <Button type="submit" form="company-settings-form" loading={save.isPending}>
              <Save className="h-4 w-4" /> Save changes
            </Button>
          </div>
        }
      />
      <ErrorMessage error={save.error ?? upload.error} />

      <div className="grid gap-6 lg:grid-cols-3">
        <form id="company-settings-form" onSubmit={onSubmit} className="space-y-6 lg:col-span-2">
          <Card title="Company">
            <div className="grid gap-4 sm:grid-cols-2">
              <Field id="cs-name" label="Company name" className="sm:col-span-2">
                <input id="cs-name" required maxLength={150} className="input" value={form.companyName} onChange={(e) => set({ companyName: e.target.value })} />
              </Field>
              <Field id="cs-address" label="Address" className="sm:col-span-2">
                <textarea id="cs-address" rows={2} maxLength={300} className="input" value={form.companyAddress} onChange={(e) => set({ companyAddress: e.target.value })} />
              </Field>
              <Field id="cs-phone" label="Phone">
                <input id="cs-phone" maxLength={30} className="input" value={form.companyPhone} onChange={(e) => set({ companyPhone: e.target.value })} />
              </Field>
              <Field id="cs-email" label="Email">
                <input id="cs-email" type="email" className="input" value={form.companyEmail} onChange={(e) => set({ companyEmail: e.target.value })} />
              </Field>
              <Field id="cs-web" label="Website" className="sm:col-span-2">
                <input id="cs-web" maxLength={150} className="input" value={form.companyWebsite} onChange={(e) => set({ companyWebsite: e.target.value })} />
              </Field>
            </div>
          </Card>

          <Card title="Working hours">
            <div className="grid gap-4 sm:grid-cols-2">
              <Field id="cs-start" label="Workday starts">
                <input id="cs-start" type="time" required className="input" value={form.workdayStart} onChange={(e) => set({ workdayStart: e.target.value })} />
              </Field>
              <Field id="cs-end" label="Workday ends">
                <input id="cs-end" type="time" required className="input" value={form.workdayEnd} onChange={(e) => set({ workdayEnd: e.target.value })} />
              </Field>
            </div>
          </Card>

          <Card title="Documents and signatories">
            <div className="grid gap-4 sm:grid-cols-2">
              <Field id="cs-expiry" label="Expiry alert (days before)" className="sm:col-span-2">
                <input id="cs-expiry" type="number" min={1} max={180} required className="input max-w-[12rem]" value={form.expiryAlertDays} onChange={(e) => set({ expiryAlertDays: e.target.value })} />
                <p className="mt-1 text-xs text-slate-500">HR is alerted this many days before a document or contract expires.</p>
              </Field>
              <Field id="cs-hr-name" label="HR signatory name">
                <input id="cs-hr-name" maxLength={100} className="input" value={form.hrSignatoryName} onChange={(e) => set({ hrSignatoryName: e.target.value })} />
              </Field>
              <Field id="cs-hr-title" label="HR signatory title">
                <input id="cs-hr-title" maxLength={100} className="input" value={form.hrSignatoryTitle} onChange={(e) => set({ hrSignatoryTitle: e.target.value })} />
              </Field>
              <Field id="cs-ceo-name" label="CEO name">
                <input id="cs-ceo-name" maxLength={100} className="input" value={form.ceoName} onChange={(e) => set({ ceoName: e.target.value })} />
              </Field>
              <Field id="cs-ceo-title" label="CEO title">
                <input id="cs-ceo-title" maxLength={100} className="input" value={form.ceoTitle} onChange={(e) => set({ ceoTitle: e.target.value })} />
              </Field>
            </div>
          </Card>
        </form>

        <Card title="Logo" className="self-start">
          <div className="flex h-40 items-center justify-center rounded-lg border border-dashed border-slate-300 bg-slate-50">
            {hasLogo ? (
              <img src={`${settingsApi.logoUrl()}?v=${logoVersion}`} alt="Company logo" className="max-h-36 max-w-full object-contain" />
            ) : (
              <span className="text-sm text-slate-400">No logo uploaded</span>
            )}
          </div>
          <p className="mt-3 text-xs text-slate-500">PNG or JPEG. Used at the top of payslips, letters and reports.</p>
          <label className="mt-3 inline-flex cursor-pointer items-center gap-2 rounded-lg border border-slate-300 bg-white px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50">
            <Upload className="h-4 w-4" />
            {upload.isPending ? 'Uploading...' : hasLogo ? 'Replace logo' : 'Upload logo'}
            <input
              type="file"
              accept="image/png,image/jpeg"
              className="sr-only"
              disabled={upload.isPending}
              onChange={(e) => {
                onLogo(e.target.files?.[0]);
                e.target.value = '';
              }}
            />
          </label>
        </Card>
      </div>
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
