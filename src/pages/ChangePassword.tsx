// First sign-in after a login is created or its password is reset: the user chooses their own password
import { zodResolver } from '@hookform/resolvers/zod';
import { useMutation } from '@tanstack/react-query';
import { useForm } from 'react-hook-form';
import { useNavigate } from 'react-router-dom';
import { z } from 'zod';
import * as authApi from '../api/auth';
import { useAuth } from '../auth/useAuth';
import { Button } from '../components/ui/Button';
import { ErrorMessage } from '../components/ui/Feedback';

const schema = z.object({
  currentPassword: z.string().min(1, 'Enter the temporary password from your email'),
  // same policy as the backend: 8+ characters with an uppercase letter, a lowercase letter and a number
  newPassword: z.string().min(8, 'At least 8 characters').max(72)
    .regex(/[A-Z]/, 'Add an uppercase letter').regex(/[a-z]/, 'Add a lowercase letter').regex(/[0-9]/, 'Add a number'),
  confirm: z.string(),
}).refine((v) => v.newPassword === v.confirm, { message: 'Passwords do not match', path: ['confirm'] });
type Values = z.infer<typeof schema>;

export default function ChangePassword() {
  const navigate = useNavigate();
  const { user, refreshUser, logout } = useAuth();
  const { register, handleSubmit, formState: { errors } } = useForm<Values>({ resolver: zodResolver(schema) });

  const change = useMutation({
    mutationFn: (v: Values) => authApi.changeOwnPassword(v.currentPassword, v.newPassword),
    onSuccess: async () => {
      await refreshUser(); // the account no longer needs a new password
      navigate('/', { replace: true });
    },
  });

  return (
    <div className="flex min-h-screen items-center justify-center bg-slate-50 px-4">
      <div className="w-full max-w-md space-y-5 rounded-xl border border-slate-200 bg-white p-6 shadow-sm">
        <div>
          <h1 className="text-lg font-semibold text-slate-900">Choose your password</h1>
          <p className="mt-1 text-sm text-slate-600">
            Signed in as {user?.email}. Enter the temporary password from your email, then choose your own password.
            You will use your new password from now on.
          </p>
        </div>

        <form onSubmit={handleSubmit((v) => change.mutate(v))} noValidate className="space-y-4">
          <div>
            <label className="label" htmlFor="currentPassword">Temporary password</label>
            <input id="currentPassword" type="password" className="input" autoComplete="current-password" {...register('currentPassword')} />
            {errors.currentPassword && <p className="mt-1 text-xs text-red-600">{errors.currentPassword.message}</p>}
          </div>
          <div>
            <label className="label" htmlFor="newPassword">New password</label>
            <input id="newPassword" type="password" className="input" autoComplete="new-password" {...register('newPassword')} />
            {errors.newPassword && <p className="mt-1 text-xs text-red-600">{errors.newPassword.message}</p>}
          </div>
          <div>
            <label className="label" htmlFor="confirm">Confirm new password</label>
            <input id="confirm" type="password" className="input" autoComplete="new-password" {...register('confirm')} />
            {errors.confirm && <p className="mt-1 text-xs text-red-600">{errors.confirm.message}</p>}
          </div>

          <ErrorMessage error={change.error} />
          <div className="flex items-center justify-between gap-3">
            <button type="button" className="text-sm text-slate-500 hover:underline" onClick={() => void logout()}>Sign out</button>
            <Button type="submit" loading={change.isPending}>Save password</Button>
          </div>
        </form>
      </div>
    </div>
  );
}
