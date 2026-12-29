import type { SpecterV4 } from '../contracts/types';

/**
 * The Specter fields the Arena reads. A `specter.v4` record satisfies it, so the Arena does not name a wire version.
 * It is presentation input only.
 */
export type ArenaSpecter = Omit<SpecterV4, 'contractVersion' | 'assignedBy'>;

/** The shape `SpecterPortrait` still asks for. It reads art fields only and never the wire version. */
export const asPortraitRecord = (specter: ArenaSpecter): ArenaSpecter & { contractVersion: 4 } => ({ contractVersion: 4, ...specter });
