/** Shared class names. */
const base = 'inline-flex min-h-11 items-center justify-center gap-2.5 rounded-full border-[1.5px] px-[18px] label whitespace-nowrap select-none transition-[color,background-color,border-color,transform] duration-150 ease-out motion-safe:active:scale-[.97] disabled:cursor-not-allowed motion-safe:disabled:active:scale-100';
export const btn = `${base} border-edge text-ink hover:border-ink hover:bg-panel active:bg-rule`;
export const btnGo = `${base} border-ink bg-ink text-page hover:bg-mute hover:border-mute active:bg-ink active:border-ink disabled:border-dashed disabled:border-edge disabled:bg-transparent disabled:text-mute`;
export const link = 'inline-flex min-h-11 items-center gap-1.5 label text-ink underline decoration-edge decoration-[1.5px] underline-offset-[5px] transition-[text-decoration-color,opacity] duration-200 ease-out hover:decoration-ink active:opacity-60';
export const inline = 'font-semibold underline decoration-edge decoration-[1.5px] underline-offset-4 transition-[text-decoration-color,opacity] duration-200 ease-out hover:decoration-ink active:opacity-60';
/** Several <details> side by side. The open one takes a full row. */
export const drawer = 'group min-w-0 open:basis-full';
