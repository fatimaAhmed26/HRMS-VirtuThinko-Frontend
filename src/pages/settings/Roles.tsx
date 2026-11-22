import { useQuery } from '@tanstack/react-query';
import { Check } from 'lucide-react';
import { Fragment, useMemo } from 'react';
import * as rolesApi from '../../api/roles';
import { Card } from '../../components/ui/Card';
import { EmptyState, ErrorMessage } from '../../components/ui/Feedback';
import { PageHeader } from '../../components/ui/PageHeader';
import { Loading } from '../../components/ui/Spinner';
import { humanize } from '../../lib/format';

// "employee:view" -> module "employee", action "view"
const moduleOf = (permission: string) => permission.split(':')[0];
const actionOf = (permission: string) => permission.split(':').slice(1).join(':');

// Read-only matrix: which permissions each role has. Roles are changed in the seed, not on this screen.
export default function Roles() {
  const { data: roles = [], isLoading, error } = useQuery({ queryKey: ['roles'], queryFn: rolesApi.list });

  // Every permission any role uses, grouped by module so related actions sit together
  const groups = useMemo(() => {
    const all = [...new Set(roles.flatMap((r) => r.permissions))].sort();
    const byModule = new Map<string, string[]>();
    for (const p of all) byModule.set(moduleOf(p), [...(byModule.get(moduleOf(p)) ?? []), p]);
    return [...byModule.entries()];
  }, [roles]);

  return (
    <>
      <PageHeader title="Roles and permissions" subtitle="What each role is allowed to do. Read-only: changes are made in the system setup, not on this screen." />
      <ErrorMessage error={error} />
      {isLoading && <Loading />}

      {!isLoading && !error && roles.length === 0 && (
        <Card>
          <EmptyState title="No roles found" />
        </Card>
      )}

      {roles.length > 0 && (
        <Card>
          <div className="overflow-x-auto">
            <table className="min-w-full text-sm">
              <thead>
                <tr className="border-b border-slate-200 text-left align-bottom">
                  <th className="sticky left-0 bg-white py-2 pr-6 text-xs font-medium uppercase tracking-wide text-slate-500">Permission</th>
                  {roles.map((r) => (
                    <th key={r.id} className="px-3 py-2 text-center font-medium text-slate-800">
                      <div className="whitespace-nowrap">{humanize(r.name)}</div>
                      <div className="text-xs font-normal text-slate-500">{r.userCount} user{r.userCount === 1 ? '' : 's'}</div>
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {groups.map(([module, permissions]) => (
                  <Fragment key={module}>
                    <tr className="bg-slate-50">
                      <td colSpan={roles.length + 1} className="sticky left-0 py-1.5 text-xs font-semibold uppercase tracking-wide text-slate-600">
                        {humanize(module)}
                      </td>
                    </tr>
                    {permissions.map((p) => (
                      <tr key={p} className="border-b border-slate-100">
                        <td className="sticky left-0 bg-white py-2 pr-6 text-slate-700">
                          <span className="font-mono text-xs text-slate-500">{p}</span>
                          <span className="ml-2">{humanize(actionOf(p))}</span>
                        </td>
                        {roles.map((r) => (
                          <td key={r.id} className="px-3 py-2 text-center">
                            {r.permissions.includes(p) ? (
                              <Check className="mx-auto h-4 w-4 text-brand-700" aria-label="Allowed" />
                            ) : (
                              <span className="text-slate-300" aria-label="Not allowed">-</span>
                            )}
                          </td>
                        ))}
                      </tr>
                    ))}
                  </Fragment>
                ))}
              </tbody>
            </table>
          </div>
          {roles.some((r) => r.description) && (
            <ul className="mt-4 space-y-1 border-t border-slate-100 pt-4 text-sm text-slate-600">
              {roles.filter((r) => r.description).map((r) => (
                <li key={r.id}><span className="font-medium text-slate-800">{humanize(r.name)}:</span> {r.description}</li>
              ))}
            </ul>
          )}
        </Card>
      )}
    </>
  );
}
