/** Shared class names. */
const base = 'inline-flex min-h-11 items-center justify-center gap-2.5 rounded-full border-[1.5px] px-[18px] label whitespace-nowrap transition-colors duration-100 disabled:cursor-not-allowed';
export const btn = `${base} border-edge text-ink hover:border-ink`;
export const btnGo = `${base} border-ink bg-ink text-page hover:bg-mute hover:border-mute disabled:border-dashed disabled:border-edge disabled:bg-transparent disabled:text-mute`;
export const link = 'inline-flex min-h-11 items-center gap-1.5 label text-ink underline decoration-[1.5px] underline-offset-[5px] hover:decoration-[3px]';
export const inline = 'font-semibold underline decoration-[1.5px] underline-offset-4 hover:decoration-[3px]';
/** Several <details> side by side. The open one takes a full row. */
export const drawer = 'group min-w-0 open:basis-full';
