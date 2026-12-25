import type { ReactNode } from 'react';

export type DetailRow = { label: string; value: ReactNode; code?: boolean };

/** Everything about one step, as a plain list. */
export function StepDetails({ rows }: { rows: DetailRow[] }) {
  return (
    <dl>
      {rows.map((r) => (
        <div key={r.label} className="flex min-h-12 items-center justify-between gap-6 border-t border-rule py-2.5">
          <dt className="text-mute">{r.label}</dt>
          <dd className={`min-w-0 text-right [overflow-wrap:anywhere] ${r.code ? 'code' : ''}`}>{r.value}</dd>
        </div>
      ))}
    </dl>
  );
}
