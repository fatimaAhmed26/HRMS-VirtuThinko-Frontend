import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Check, Pencil, ShieldPlus, Trash2 } from 'lucide-react';
import { Fragment, useMemo, useState } from 'react';
import * as rolesApi from '../../api/roles';
import { useAuth } from '../../auth/useAuth';
import { Button } from '../../components/ui/Button';
import { Card } from '../../components/ui/Card';
import { ConfirmDialog } from '../../components/ui/ConfirmDialog';
import { EmptyState, ErrorMessage } from '../../components/ui/Feedback';
import { PageHeader } from '../../components/ui/PageHeader';
import { Loading } from '../../components/ui/Spinner';
import { humanize } from '../../lib/format';
import { RoleFormModal } from './RoleFormModal';

// "employee:view" -> module "employee", action "view"
const moduleOf = (permission: string) => permission.split(':')[0];
const actionOf = (permission: string) => permission.split(':').slice(1).join(':');

// Matrix of which permissions each role has. Users with role:manage can add, edit and delete roles here.
export default function Roles() {
  const qc = useQueryClient();
  const { can, user: me } = useAuth();
  const canManage = can('role:manage');
  const [editing, setEditing] = useState<rolesApi.RoleSummary | 'new' | null>(null);
  const [deleting, setDeleting] = useState<rolesApi.RoleSummary | null>(null);

  const { data: roles = [], isLoading, error } = useQuery({ queryKey: ['roles'], queryFn: rolesApi.list });

  const remove = useMutation({
    mutationFn: (id: number) => rolesApi.remove(id),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['roles'] });
      setDeleting(null);
    },
  });

  const editable = (r: rolesApi.RoleSummary) => r.name !== 'Super Admin' && !me?.roles.includes(r.name);

  // Every permission any role uses, grouped by module so related actions sit together
  const groups = useMemo(() => {
    const all = [...new Set(roles.flatMap((r) => r.permissions))].sort();
    const byModule = new Map<string, string[]>();
    for (const p of all) byModule.set(moduleOf(p), [...(byModule.get(moduleOf(p)) ?? []), p]);
    return [...byModule.entries()];
  }, [roles]);

  return (
    <>
      <PageHeader
        title="Roles and permissions"
        subtitle="What each role is allowed to do."
        actions={canManage && (
          <Button onClick={() => setEditing('new')}>
            <ShieldPlus className="h-4 w-4" /> Add role
          </Button>
        )}
      />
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
                      {canManage && editable(r) && (
                        <div className="mt-1 flex justify-center gap-1">
                          <button type="button" className="rounded p-1 text-slate-500 hover:bg-slate-100 hover:text-brand-700" aria-label={`Edit ${r.name}`} title="Edit role" onClick={() => setEditing(r)}>
                            <Pencil className="h-3.5 w-3.5" />
                          </button>
                          {!r.builtIn && r.userCount === 0 && (
                            <button type="button" className="rounded p-1 text-slate-500 hover:bg-slate-100 hover:text-red-600" aria-label={`Delete ${r.name}`} title="Delete role" onClick={() => setDeleting(r)}>
                              <Trash2 className="h-3.5 w-3.5" />
                            </button>
                          )}
                        </div>
                      )}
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

      {editing && <RoleFormModal role={editing === 'new' ? undefined : editing} onClose={() => setEditing(null)} />}
      <ConfirmDialog
        open={!!deleting}
        title="Delete role"
        message={`Delete the role "${deleting?.name ?? ''}"? This cannot be undone.`}
        loading={remove.isPending}
        error={remove.error}
        onConfirm={() => deleting && remove.mutate(deleting.id)}
        onCancel={() => { setDeleting(null); remove.reset(); }}
      />
    </>
  );
}
