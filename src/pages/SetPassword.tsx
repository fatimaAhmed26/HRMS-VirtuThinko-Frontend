// Opened from the emailed link: the user chooses their own password (the link works once)
import { zodResolver } from '@hookform/resolvers/zod';
import { useMutation } from '@tanstack/react-query';
import { useForm } from 'react-hook-form';
import { Link, useParams } from 'react-router-dom';
import { z } from 'zod';
import * as authApi from '../api/auth';
import { Button } from '../components/ui/Button';
import { ErrorMessage } from '../components/ui/Feedback';

const schema = z.object({
  // same policy as the backend: 8+ characters with an uppercase letter, a lowercase letter and a number
  password: z.string().min(8, 'At least 8 characters').max(72)
    .regex(/[A-Z]/, 'Add an uppercase letter').regex(/[a-z]/, 'Add a lowercase letter').regex(/[0-9]/, 'Add a number'),
  confirm: z.string(),
}).refine((v) => v.password === v.confirm, { message: 'Passwords do not match', path: ['confirm'] });
type Values = z.infer<typeof schema>;

export default function SetPassword() {
  const { token = '' } = useParams();
  const { register, handleSubmit, formState: { errors } } = useForm<Values>({ resolver: zodResolver(schema) });
  const save = useMutation({ mutationFn: (v: Values) => authApi.setPassword(token, v.password) });

  return (
    <div className="flex min-h-screen items-center justify-center bg-slate-50 px-4">
      <div className="w-full max-w-md space-y-5 rounded-xl border border-slate-200 bg-white p-6 shadow-sm">
        <h1 className="text-lg font-semibold text-slate-900">Choose your password</h1>

        {save.isSuccess ? (
          <div className="space-y-4">
            <p className="text-sm text-slate-700">Your password is set. You can sign in now.</p>
            <Link to="/login" className="inline-block rounded-lg bg-brand-600 px-4 py-2 text-sm font-medium text-white hover:bg-brand-700">Go to sign in</Link>
          </div>
        ) : (
          <form onSubmit={handleSubmit((v) => save.mutate(v))} noValidate className="space-y-4">
            <p className="text-sm text-slate-600">
              Use 8+ characters with an uppercase letter, a lowercase letter and a number.
            </p>
            <div>
              <label className="label" htmlFor="password">New password</label>
              <input id="password" type="password" className="input" autoComplete="new-password" {...register('password')} />
              {errors.password && <p className="mt-1 text-xs text-red-600">{errors.password.message}</p>}
            </div>
            <div>
              <label className="label" htmlFor="confirm">Confirm new password</label>
              <input id="confirm" type="password" className="input" autoComplete="new-password" {...register('confirm')} />
              {errors.confirm && <p className="mt-1 text-xs text-red-600">{errors.confirm.message}</p>}
            </div>
            <ErrorMessage error={save.error} />
            <Button type="submit" loading={save.isPending} className="w-full">Save password</Button>
          </form>
        )}
      </div>
    </div>
  );
}
