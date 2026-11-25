import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import type { ReactNode } from 'react';
import * as authApi from '../api/auth';
import { useAuth } from '../auth/useAuth';
import { Button } from './ui/Button';
import { Card } from './ui/Card';
import { ErrorMessage } from './ui/Feedback';

// Shown on the employee home page while this account is not linked to an employee record.
// It links the account to the employee record with the same email, so HR can use the employee view as themselves.
export function LinkOwnRecord() {
  const { user, isHr, refreshUser } = useAuth();
  const qc = useQueryClient();
  const match = useQuery({ queryKey: ['auth', 'employee-match'], queryFn: authApi.employeeMatch });
  const link = useMutation({
    mutationFn: (employeeId: number) => authApi.linkOwnEmployee(employeeId),
    onSuccess: async () => {
      await refreshUser();
      qc.invalidateQueries();
    },
  });

  const m = match.data?.match;
  let body: ReactNode;
  if (match.isLoading) body = null;
  else if (m?.linkable) {
    body = (
      <div className="flex flex-wrap items-center justify-between gap-3 text-sm text-slate-700">
        <p>
          Your work email matches the employee record <span className="font-medium">{m.firstName} {m.lastName}</span> ({m.employeeCode}).
          Link it to see your leave, forms and documents here, without signing in to a second account.
        </p>
        <Button loading={link.isPending} onClick={() => link.mutate(m.id)}>Link my account</Button>
      </div>
    );
  } else if (m) {
    body = <p className="text-sm text-slate-600">The employee record for {user?.email} cannot be linked (it may be inactive or already have a login). Ask HR.</p>;
  } else {
    body = (
      <p className="text-sm text-slate-600">
        {isHr
          ? `No employee record has the email ${user?.email}. Add yourself under Employees with this email, then come back here to link it.`
          : 'Ask HR to link this account to your employee record.'}
      </p>
    );
  }

  return (
    <Card title="Link this account to your employee record">
      {body}
      <div className="mt-3"><ErrorMessage error={link.error ?? match.error} /></div>
    </Card>
  );
}
