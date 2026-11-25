// The self-service hub (design p.66). Leave is requested in the leave module; certificates and forms are downloaded as PDFs.
export interface Service {
  title: string;
  hint: string;
  to: string;
}

export const SERVICE_GROUPS: { label: string; items: Service[] }[] = [
  {
    label: 'Leave',
    items: [
      { title: 'Request leave', hint: 'Annual, sick, emergency, special', to: '/leave/request' },
      { title: 'My leave balance & history', hint: 'Balances and past requests', to: '/leave' },
      { title: 'Plan my leave', hint: 'Reserve dates in the leave planner', to: '/leave/planner' },
    ],
  },
  {
    label: 'Certificates & forms',
    items: [
      { title: 'Certificates & forms', hint: 'Download a PDF, then send it to HR', to: '/my/forms' },
    ],
  },
  {
    label: 'Documents',
    items: [
      { title: 'Add a document', hint: 'Renewed CPR, passport, certificates', to: '/my/documents?upload=1' },
      { title: 'My documents', hint: 'Everything HR holds for you', to: '/my/documents' },
      { title: 'My contract', hint: 'View and download', to: '/my/contract' },
    ],
  },
  {
    label: 'My details',
    items: [
      { title: 'Update my profile', hint: 'Mobile, address, emergency contact', to: '/my/profile' },
    ],
  },
];

// Shortcuts on the home page
export const HOME_SHORTCUTS: Service[] = [
  { title: 'Request leave', hint: 'Annual, sick, emergency...', to: '/leave/request' },
  { title: 'Certificates & forms', hint: 'Download a PDF, send it to HR', to: '/my/forms' },
  { title: 'Add a document', hint: 'Renewed CPR, passport...', to: '/my/documents?upload=1' },
  { title: 'Update my profile', hint: 'Contact, address, emergency', to: '/my/profile' },
];
