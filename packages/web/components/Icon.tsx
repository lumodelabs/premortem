const paths = {
  check: 'M4.5 10.5l3.5 3.5 7.5-8', cross: 'M5 5l10 10M15 5L5 15', skip: 'M5 10h10',
  warning: 'M10 3L18 17H2ZM10 8v4M10 14.6v.1', copy: 'M7 7h9v9H7ZM4 13V4h9', open: 'M5 8l5 5 5-5', nested: 'M5 3v8h11M12 7l4 4-4 4',
  sun: 'M10 6.500a3.500 3.500 0 1 0 0 7a3.500 3.500 0 1 0 0-7M10 1.500v1.500M10 17v1.500M1.500 10h1.500M17 10h1.500M4 4l1 1M15 15l1 1M16 4l-1 1M5 15l-1 1', moon: 'M16.500 12A7 7 0 0 1 8 3.500A7 7 0 1 0 16.500 12Z',
} as const;
export type IconName = keyof typeof paths;

export function Icon({ name, className = 'size-[18px]' }: { name: IconName; className?: string }) {
  return (
    <svg viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" aria-hidden className={`flex-none ${className}`}>
      <path d={paths[name]} />
    </svg>
  );
}
