// /api/settings - company settings (requirements section 25). Reading and saving need settings:manage.
import { api } from '../lib/api';

// Stored values are all strings. companyLogo holds the stored file name, not a URL.
export type CompanySettings = Record<string, string>;

export interface CompanySettingsInput {
  companyName: string;
  companyAddress: string;
  companyPhone: string;
  companyEmail: string;
  companyWebsite: string;
  workdayStart: string; // HH:MM
  workdayEnd: string; // HH:MM
  expiryAlertDays: string; // 1-180
  hrSignatoryName: string;
  hrSignatoryTitle: string;
  ceoName: string;
  ceoTitle: string;
}

export const get = () => api.get<CompanySettings>('/settings').then((r) => r.data);

export const update = (data: Partial<CompanySettingsInput>) =>
  api.patch<CompanySettings>('/settings', data).then((r) => r.data);

export const uploadLogo = (file: File) => {
  const body = new FormData();
  body.append('file', file);
  return api.post('/settings/logo', body).then((r) => r.data);
};

// Public endpoint, so it can be used directly as an image source
export const logoUrl = () => `${api.defaults.baseURL}/settings/logo`;
