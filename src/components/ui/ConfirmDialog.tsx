import type { ReactNode } from 'react';
import { Button } from './Button';
import { ErrorMessage } from './Feedback';
import { Modal } from './Modal';

// Small popup that asks before anything is deleted. Replaces the browser's built-in confirm box at the top of the screen.
export function ConfirmDialog({
  open,
  title,
  message,
  confirmLabel = 'Delete',
  loading = false,
  error,
  onConfirm,
  onCancel,
}: {
  open: boolean;
  title: string;
  message: ReactNode;
  confirmLabel?: string;
  loading?: boolean;
  error?: unknown;
  onConfirm: () => void;
  onCancel: () => void;
}) {
  return (
    <Modal title={title} open={open} onClose={onCancel} size="sm">
      <div className="space-y-4">
        <p className="text-sm text-slate-600">{message}</p>
        <ErrorMessage error={error} />
        <div className="flex justify-end gap-2">
          <Button variant="secondary" onClick={onCancel} disabled={loading}>Cancel</Button>
          <Button variant="danger" loading={loading} onClick={onConfirm}>{confirmLabel}</Button>
        </div>
      </div>
    </Modal>
  );
}
