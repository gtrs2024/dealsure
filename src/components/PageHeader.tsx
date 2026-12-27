import type { ReactNode } from 'react';

interface PageHeaderProps {
  title: string;
  text: string;
  /** Sits beside the title, such as the page's main button. */
  children?: ReactNode;
}

export function PageHeader({ title, text, children }: PageHeaderProps) {
  return (
    <header className="flex flex-wrap items-end justify-between gap-x-6 gap-y-4">
      <div>
        <h2 className="text-[2.5rem] font-bold leading-none tracking-tight text-balance text-black">{title}</h2>
        <p className="mt-2 text-lg leading-snug text-quiet">{text}</p>
      </div>
      {children}
    </header>
  );
}
