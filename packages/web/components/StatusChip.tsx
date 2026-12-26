import type { UpdateStatus } from '../lib/types';
import { Icon, type IconName } from './Icon';

const looks: Record<UpdateStatus, [string, IconName, string]> = {
  ok: ['Passed', 'check', 'text-alive'], failed: ['Failed', 'cross', 'text-dead'], cancelled: ['Cancelled', 'skip', 'text-ink'], 'not-run': ['Not run', 'skip', 'text-mute'],
};

/** A status is always an icon and a word. */
export function StatusChip({ status }: { status: UpdateStatus }) {
  const [word, icon, tone] = looks[status];
  return <span className={`inline-flex items-center gap-1.5 label whitespace-nowrap ${tone}`}><Icon name={icon} />{word}</span>;
}
