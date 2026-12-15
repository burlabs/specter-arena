export const ABILITY_SLOTS = [
  { id: 'attack', label: 'Attack', unlockLevel: 1 },
  { id: 'cast', label: 'Cast', unlockLevel: 2 },
  { id: 'ultimate', label: 'Ultimate', unlockLevel: 5 },
  { id: 'exalted', label: 'Exalted Ultimate', unlockLevel: 10 },
] as const;

export type AbilitySlotId = (typeof ABILITY_SLOTS)[number]['id'];
