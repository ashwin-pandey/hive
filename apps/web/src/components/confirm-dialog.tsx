import { useEffect, useRef } from 'react';
import type { ReactElement } from 'react';

export function ConfirmDialog(props: {
  open: boolean; title: string; body: string; confirmLabel: string;
  onConfirm: () => void; onCancel: () => void; testid: string;
}): ReactElement | null {
  const { open, title, body, confirmLabel, onConfirm, onCancel, testid } = props;
  const ref = useRef<HTMLDialogElement>(null);

  useEffect(() => {
    const el = ref.current;
    if (!open || !el) return;
    if (!el.open) {
      // jsdom has no showModal; fall back to the plain open attribute there.
      if (typeof el.showModal === 'function') el.showModal();
      else el.setAttribute('open', '');
    }
    const onCancelEvent = (event: Event): void => {
      event.preventDefault();
      onCancel();
    };
    el.addEventListener('cancel', onCancelEvent);
    return () => el.removeEventListener('cancel', onCancelEvent);
  }, [open, onCancel]);

  if (!open) return null;

  return (
    <dialog ref={ref} data-testid={testid} aria-labelledby={testid + '-title'}>
      <h2 id={testid + '-title'}>{title}</h2>
      <p>{body}</p>
      <button type="button" className="btn btn-destructive" data-testid={testid + '-confirm'} onClick={onConfirm}>
        {confirmLabel}
      </button>
      <button type="button" className="btn btn-secondary" data-testid={testid + '-cancel'} onClick={onCancel}>
        Cancel
      </button>
    </dialog>
  );
}
