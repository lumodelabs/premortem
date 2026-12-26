import type { UpdateStatus } from './types';

/** What one step looks like on the line. The shape says the status before you read a word. */
export type Beat =
  | 'solid'    // passed: a full heartbeat
  | 'broken'   // failed: the beat snaps, then a red flat line
  | 'faint'    // cancelled, not run or waiting: the beat it would have had, dotted
  | 'writing'  // running now
  | 'cut';     // no connection: the line itself is broken

/** What the line does after the beat, down to the next step. */
export type Run = 'solid' | 'flat' | 'faint';

export const beatFor: Record<UpdateStatus, Beat> = { ok: 'solid', failed: 'broken', cancelled: 'faint', 'not-run': 'faint' };
export const runFor: Record<Beat, Run> = { solid: 'solid', broken: 'flat', faint: 'faint', writing: 'faint', cut: 'faint' };

/** Drawn in a 200 x 124 box with the line at x = 60. The box stretches with its lane, the stroke does not. */
export const full = 'M60 0V16C60 21 71.2 23 71.2 28S60 35 60 40V47L51.4 51L146 56L34.2 62L60 67V76C60 83 78.9 86 78.9 93S60 103 60 110V124';
export const paths: Record<Beat, { line: string; flat?: string }> = {
  solid: { line: full },
  faint: { line: full },
  writing: { line: full },
  // The beat comes back to the line (60, 62) and the red line goes on from there.
  broken: { line: 'M60 0V40L51 45L106 50L60 62', flat: 'M60 62V124.5' },
  cut: { line: 'M60 0V40L38 50M82 66L60 76V86' },
};
