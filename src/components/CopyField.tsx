import { useState } from 'react';
import { Check, Copy } from 'lucide-react';
import { Button } from './Button';
import { Field } from './Field';

/** A value to share, with a button that copies it. */
export function CopyField({ label, value }: { label: string; value: string }) {
  const [isCopied, setIsCopied] = useState(false);

  const copy = () => {
    navigator.clipboard.writeText(value);
    setIsCopied(true);
    setTimeout(() => setIsCopied(false), 2000);
  };

  return (
    <div className="flex items-end gap-2">
      <Field label={label} value={value} readOnly className="min-w-0 flex-1" />
      <Button variant="outline" className="h-[3.1rem] w-28 px-0" onClick={copy}>
        {isCopied ? <><Check className="mr-2 h-4 w-4" />Copied</> : <><Copy className="mr-2 h-4 w-4" />Copy</>}
      </Button>
    </div>
  );
}
