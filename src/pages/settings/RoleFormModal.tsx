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

const moduleOf = (p: string) => p.split(':')[0];
const actionOf = (p: string) => p.split(':').slice(1).join(':');

interface Props {
  role?: rolesApi.RoleSummary; // edit this role; leave empty to add a new one
  users?: usersApi.PortalUser[]; // shown as "Give this role to" when adding
  onClose: () => void;
}

export function RoleFormModal({ role, users = [], onClose }: Props) {
  const qc = useQueryClient();
  const { user: me } = useAuth();
  const held = useMemo(() => new Set(me?.permissions ?? []), [me]);

  const [name, setName] = useState(role?.name ?? '');
  const [description, setDescription] = useState(role?.description ?? '');
  const [picked, setPicked] = useState<Set<string>>(new Set(role?.permissions ?? []));
  const [assignTo, setAssignTo] = useState<Set<number>>(new Set());
  const [formError, setFormError] = useState<string | null>(null);

  const { data: permissions = [], isLoading, error } = useQuery({ queryKey: ['roles', 'permissions'], queryFn: rolesApi.listPermissions });

  const groups = useMemo(() => {
    const byModule = new Map<string, string[]>();
    for (const p of permissions) byModule.set(moduleOf(p.name), [...(byModule.get(moduleOf(p.name)) ?? []), p.name]);
    return [...byModule.entries()];
  }, [permissions]);

  // you can only give out access you have yourself, and you cannot change your own roles
  const assignable = users.filter((u) => u.status === 'active' && u.id !== me?.id);

  const save = useMutation({
    mutationFn: async () => {
      const input = { name: name.trim(), description: description.trim() || null, permissions: [...picked] };
      if (role) return rolesApi.update(role.id, input);
      const created = await rolesApi.create(input);
      for (const u of assignable.filter((x) => assignTo.has(x.id))) {
        await usersApi.setRoles(u.id, [...new Set([...u.roles.map((r) => r.id), created.id])]);
      }
      return created;
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['roles'] });
      qc.invalidateQueries({ queryKey: ['users'] });
      onClose();
    },
  });

  function toggle(p: string) {
    if (!held.has(p)) return;
    setPicked((prev) => {
      const next = new Set(prev);
      if (next.has(p)) next.delete(p);
      else next.add(p);
      return next;
    });
  }

  function toggleModule(perms: string[]) {
    const usable = perms.filter((p) => held.has(p));
    const allOn = usable.every((p) => picked.has(p));
    setPicked((prev) => {
      const next = new Set(prev);
      for (const p of usable) {
        if (allOn) next.delete(p);
        else next.add(p);
      }
      return next;
    });
  }

  function submit(e: React.FormEvent) {
    e.preventDefault();
    if (name.trim().length < 2) return setFormError('Enter a role name (at least 2 characters).');
    if (picked.size === 0) return setFormError('Choose at least one permission.');
    setFormError(null);
    save.mutate();
  }

  return (
    <Modal title={role ? `Edit role · ${role.name}` : 'Add role'} open onClose={onClose} size="lg">
      <form onSubmit={submit} className="space-y-5">
        <div className="grid gap-4 sm:grid-cols-2">
          <div>
            <label className="label" htmlFor="role-name">Role name</label>
            <input
              id="role-name"
              className="input"
              value={name}
              maxLength={50}
              disabled={role?.builtIn}
              onChange={(e) => setName(e.target.value)}
              placeholder="e.g. Recruitment Officer"
            />
            {role?.builtIn && <p className="mt-1 text-xs text-slate-500">Built-in roles keep their name.</p>}
          </div>
          <div>
            <label className="label" htmlFor="role-desc">Description</label>
            <input id="role-desc" className="input" value={description} maxLength={255} onChange={(e) => setDescription(e.target.value)} placeholder="What this role is for" />
          </div>
        </div>

        <div>
          <div className="mb-2 flex items-center justify-between">
            <p className="label mb-0">Permissions</p>
            <span className="text-xs text-slate-500">{picked.size} selected</span>
          </div>
          {isLoading && <Loading />}
          <ErrorMessage error={error} />
          <div className="max-h-80 space-y-3 overflow-y-auto rounded-lg border border-slate-200 p-3">
            {groups.map(([module, perms]) => {
              const usable = perms.filter((p) => held.has(p));
              const allOn = usable.length > 0 && usable.every((p) => picked.has(p));
              return (
                <div key={module}>
                  <label className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wide text-slate-600">
                    <input type="checkbox" checked={allOn} disabled={usable.length === 0} onChange={() => toggleModule(perms)} />
                    {humanize(module)}
                  </label>
                  <div className="mt-1 flex flex-wrap gap-x-5 gap-y-1 pl-6">
                    {perms.map((p) => (
                      <label key={p} className={`flex items-center gap-1.5 text-sm ${held.has(p) ? 'text-slate-700' : 'text-slate-400'}`} title={held.has(p) ? p : 'You do not have this permission, so you cannot give it'}>
                        <input type="checkbox" checked={picked.has(p)} disabled={!held.has(p)} onChange={() => toggle(p)} />
                        {humanize(actionOf(p))}
                      </label>
                    ))}
                  </div>
                </div>
              );
            })}
          </div>
          <p className="mt-1 text-xs text-slate-500">Greyed-out permissions are ones you do not have yourself, so you cannot give them.</p>
        </div>

        {!role && assignable.length > 0 && (
          <div>
            <p className="label">Give this role to (optional)</p>
            <div className="max-h-40 space-y-1 overflow-y-auto rounded-lg border border-slate-200 p-3">
              {assignable.map((u) => (
                <label key={u.id} className="flex items-center gap-2 text-sm text-slate-700">
                  <input
                    type="checkbox"
                    checked={assignTo.has(u.id)}
                    onChange={() =>
                      setAssignTo((prev) => {
                        const next = new Set(prev);
                        if (next.has(u.id)) next.delete(u.id);
                        else next.add(u.id);
                        return next;
                      })
                    }
                  />
                  <span className="font-medium">{u.employee ? `${u.employee.firstName} ${u.employee.lastName}` : u.username}</span>
                  <span className="text-xs text-slate-500">{u.email}</span>
                </label>
              ))}
            </div>
            <p className="mt-1 text-xs text-slate-500">They keep their current roles and get this one as well.</p>
          </div>
        )}

        {role && role.userCount > 0 && (
          <p className="rounded-lg bg-amber-50 px-3 py-2 text-sm text-amber-800">
            {role.userCount} user{role.userCount === 1 ? '' : 's'} have this role. They will be signed out and get the new access when they sign in again.
          </p>
        )}

        <ErrorMessage error={formError ?? save.error} />

        <div className="flex justify-end gap-2 border-t border-slate-100 pt-4">
          <Button type="button" variant="secondary" onClick={onClose}>Cancel</Button>
          <Button type="submit" loading={save.isPending}>{role ? 'Save changes' : 'Add role'}</Button>
        </div>
      </form>
    </Modal>
  );
}
