import { useId, type InputHTMLAttributes, type TextareaHTMLAttributes } from 'react';
import { cn } from '../lib/utils';

export const fieldStyle =
  'block w-full rounded-xl border border-gray-300 bg-white px-4 py-3 text-base text-black transition-shadow placeholder:text-gray-500 focus:border-black focus:outline-none focus:ring-1 focus:ring-black';

const labelStyle = 'mb-1 block font-medium text-gray-700';

type FieldProps = InputHTMLAttributes<HTMLInputElement> & { label: string };

/** A labelled input. `className` styles the box around both. */
export function Field({ label, className, ...props }: FieldProps) {
  const id = useId();
  return (
    <div className={className}>
      <label htmlFor={id} className={labelStyle}>{label}</label>
      <input id={id} type="text" className={cn(fieldStyle, props.readOnly && 'bg-paper')} {...props} />
    </div>
  );
}

type TextAreaProps = TextareaHTMLAttributes<HTMLTextAreaElement> & { label: string; hint?: string };

export function TextArea({ label, hint, className, ...props }: TextAreaProps) {
  const id = useId();
  return (
    <div className={className}>
      <label htmlFor={id} className={labelStyle}>{label}</label>
      <textarea id={id} rows={3} className={fieldStyle} aria-describedby={hint && `${id}-hint`} {...props} />
      {hint && <p id={`${id}-hint`} className="mt-1 text-sm text-quiet">{hint}</p>}
    </div>
  );
}

type CheckFieldProps = Omit<InputHTMLAttributes<HTMLInputElement>, 'type'> & { label: string };

/** A tick box with its sentence. The whole sentence can be pressed. */
export function CheckField({ label, className, ...props }: CheckFieldProps) {
  return (
    <label className={cn('flex cursor-pointer items-start gap-3 leading-snug text-black', className)}>
      <input type="checkbox" className="mt-0.5 h-5 w-5 shrink-0 cursor-pointer accent-black focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-black" {...props} />
      <span>{label}</span>
    </label>
  );
}
