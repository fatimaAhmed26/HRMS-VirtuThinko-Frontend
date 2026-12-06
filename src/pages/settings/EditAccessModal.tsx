import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useMemo, useState } from 'react';
import * as rolesApi from '../../api/roles';
import * as usersApi from '../../api/users';
import { useAuth } from '../../auth/useAuth';
import { Button } from '../../components/ui/Button';
import { ErrorMessage } from '../../components/ui/Feedback';
import { Modal } from '../../components/ui/Modal';
import { Loading } from '../../components/ui/Spinner';
import { humanize } from '../../lib/format';

const SCOPES: { value: usersApi.EntityScope; label: string }[] = [
  { value: 'ALL', label: 'Bahrain and Saudi' },
  { value: 'BH', label: 'Bahrain only' },
  { value: 'SA', label: 'Saudi only' },
];

const sameSet = (a: number[], b: number[]) => a.length === b.length && a.every((x) => b.includes(x));

export function EditAccessModal({ user, onClose }: { user: usersApi.PortalUser; onClose: () => void }) {
  const qc = useQueryClient();
  const { user: me } = useAuth();
  const held = useMemo(() => new Set(me?.permissions ?? []), [me]);

  const { data: roles = [], isLoading, error } = useQuery({ queryKey: ['roles'], queryFn: rolesApi.list });

  const startRoles = user.roles.map((r) => r.id);
  const [roleIds, setRoleIds] = useState<number[]>(startRoles);
  const [scope, setScope] = useState<usersApi.EntityScope>(user.entityScope ?? 'ALL');
  const [status, setStatus] = useState(user.status);
  const [formError, setFormError] = useState<string | null>(null);

  // a role can only be given by someone who has every permission in it
  const canGive = (r: rolesApi.RoleSummary) => r.permissions.every((p) => held.has(p));

  const resulting = useMemo(() => {
    const perms = new Set(roles.filter((r) => roleIds.includes(r.id)).flatMap((r) => r.permissions));
    return [...perms].sort();
  }, [roles, roleIds]);

  const save = useMutation({
    mutationFn: async () => {
      if (!sameSet(roleIds, startRoles)) await usersApi.setRoles(user.id, roleIds);
      if (scope !== user.entityScope) await usersApi.setScope(user.id, scope);
      if (status !== user.status) await usersApi.setStatus(user.id, status);
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['users'] });
      qc.invalidateQueries({ queryKey: ['roles'] });
      onClose();
    },
  });

  function toggle(id: number) {
    setRoleIds((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]));
  }

  function submit(e: React.FormEvent) {
    e.preventDefault();
    if (roleIds.length === 0) return setFormError('Give the user at least one role.');
    setFormError(null);
    save.mutate();
  }

  const who = user.employee ? `${user.employee.firstName} ${user.employee.lastName}` : user.username;
  const changed = !sameSet(roleIds, startRoles) || scope !== user.entityScope || status !== user.status;

  return (
    <Modal title={`Edit access · ${who}`} open onClose={onClose} size="xl">
      <form onSubmit={submit} className="space-y-5">
        <div>
          <p className="label">Roles</p>
          {isLoading && <Loading />}
          <ErrorMessage error={error} />
          <div className="space-y-2">
            {roles.map((r) => {
              const allowed = canGive(r) || roleIds.includes(r.id);
              return (
                <label
                  key={r.id}
                  className={`flex items-start gap-3 rounded-lg border px-3 py-2 ${roleIds.includes(r.id) ? 'border-brand-200 bg-brand-50' : 'border-slate-200'} ${allowed ? '' : 'opacity-50'}`}
                  title={allowed ? undefined : 'This role has permissions you do not have, so you cannot give it'}
                >
                  <input type="checkbox" className="mt-1" checked={roleIds.includes(r.id)} disabled={!allowed} onChange={() => toggle(r.id)} />
                  <span>
                    <span className="font-medium text-slate-900">{humanize(r.name)}</span>
                    <span className="ml-2 text-xs text-slate-500">{r.permissions.length} permissions</span>
                    {r.description && <span className="block text-sm text-slate-600">{r.description}</span>}
                  </span>
                </label>
              );
            })}
          </div>
        </div>

        <div className="grid gap-4 sm:grid-cols-2">
          <div>
            <label className="label" htmlFor="scope">Can see employees in</label>
            <select id="scope" className="input" value={scope} onChange={(e) => setScope(e.target.value as usersApi.EntityScope)}>
              {SCOPES.map((s) => <option key={s.value} value={s.value}>{s.label}</option>)}
            </select>
          </div>
          <div>
            <label className="label" htmlFor="status">Account</label>
            <select id="status" className="input" value={status} onChange={(e) => setStatus(e.target.value as 'active' | 'inactive')}>
              <option value="active">Active (can sign in)</option>
              <option value="inactive">Inactive (cannot sign in)</option>
            </select>
          </div>
        </div>

        <details className="rounded-lg border border-slate-200 px-3 py-2">
          <summary className="cursor-pointer text-sm font-medium text-slate-700">What this user will be able to do ({resulting.length} permissions)</summary>
          <div className="mt-2 flex flex-wrap gap-1.5">
            {resulting.map((p) => <span key={p} className="rounded bg-slate-100 px-2 py-0.5 font-mono text-xs text-slate-600">{p}</span>)}
          </div>
        </details>

        <p className="text-xs text-slate-500">When roles change, the user is signed out so the new access applies straight away.</p>

        <ErrorMessage error={formError ?? save.error} />

        <div className="flex justify-end gap-2 border-t border-slate-100 pt-4">
          <Button type="button" variant="secondary" onClick={onClose}>Cancel</Button>
          <Button type="submit" loading={save.isPending} disabled={!changed}>Save</Button>
        </div>
      </form>
    </Modal>
  );
}
