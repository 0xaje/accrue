import { useState, type ReactNode } from 'react';

export function DeskSections({ panels, initial = 'Overview' }: { panels: Record<string, ReactNode>; initial?: string }) {
  const [current, select] = useState(initial);
  return <>
    <nav aria-label="Dashboard" className="my-6 flex flex-wrap gap-1 border-b border-line pb-4">
      {Object.keys(panels).map(item => (
        <button key={item} aria-pressed={current === item} onClick={() => select(item)}
          className={`focus-ring rounded-full px-3 py-2 text-sm font-medium sm:px-5 ${current === item ? 'bg-ink text-paper' : 'hover:bg-paper-2'}`}>
          {item}
        </button>
      ))}
    </nav>
    {/* Keep forms and pending transaction feedback mounted when switching panels. */}
    {Object.entries(panels).map(([name, panel]) =>
      <section key={name} aria-label={name} hidden={name !== current}>{panel}</section>
    )}
  </>;
}
