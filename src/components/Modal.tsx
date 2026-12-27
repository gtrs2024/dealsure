import { useEffect, useRef, type ReactNode } from 'react';
import { cn } from '../lib/utils';

interface ModalProps {
  label: string;
  onClose: () => void;
  /** Stops Escape from closing it, for example while a payment is being locked. */
  isBusy?: boolean;
  className?: string;
  children: ReactNode;
}

export function Modal({ label, onClose, isBusy, className, children }: ModalProps) {
  const dialog = useRef<HTMLDialogElement>(null);

  useEffect(() => {
    if (!dialog.current!.open) dialog.current!.showModal();
  }, []);

  return (
    <dialog
      ref={dialog}
      aria-label={label}
      onCancel={(event) => isBusy && event.preventDefault()}
      onClose={onClose}
      className={cn('m-auto max-h-[92vh] w-[calc(100%-2rem)] max-w-lg rounded-3xl backdrop:bg-black/60', className)}
    >
      {children}
    </dialog>
  );
}
