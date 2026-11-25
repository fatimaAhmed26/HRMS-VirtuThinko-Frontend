import { useQuery } from '@tanstack/react-query';
import { Link } from 'react-router-dom';
import * as payrollApi from '../../api/payroll';
import type { Entity } from '../../types';

// Shown on KSA payroll screens until the employee GOSI share is set in Payroll settings
export default function GosiBanner({ entity }: { entity: Entity }) {
  const gosi = useQuery({ queryKey: ['payroll', 'gosi'], queryFn: payrollApi.gosiSetting, enabled: entity === 'SA' });
  if (entity !== 'SA' || gosi.isLoading || gosi.error || !gosi.data || gosi.data.gosiEmployeeRate !== null) return null;

  return (
    <div className="mb-4 flex flex-wrap items-center justify-between gap-3 rounded-lg border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-900">
      <p>Social insurance rate not set. Net pay excludes GOSI until you set the employee share in Payroll settings.</p>
      <Link to="/payroll/settings" className="whitespace-nowrap font-medium text-amber-900 underline">Open settings</Link>
    </div>
  );
}
