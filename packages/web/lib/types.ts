import type { SimulationResult } from '@lumode/premortem-core';

// The one SimulationResult is the core's. The names below are slices of it, for the components.
export type { SimulationResult };
export type Failure = SimulationResult['failures'][number];
export type AccountUpdate = SimulationResult['accountUpdates'][number];
export type UpdateStatus = AccountUpdate['status'];
export type Authorization = AccountUpdate['authorization'];
export type DiffEntry = SimulationResult['diff'][number];
export type AccountUpdateRef = number | 'fee-payer';

/** Things SimulationResult does not carry. Read them from the submitted tx JSON. */
export type UpdateDetails = {
  callDepth: number;
  fields: { label: string; value: string }[];
};
export type TxDetails = Record<number, UpdateDetails>;

export type Snippet = {
  path: string;
  lines: { n: number; text: string; hit?: boolean }[];
};
