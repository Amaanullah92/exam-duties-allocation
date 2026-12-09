// How many invigilators a session room needs (FR-05, BR-05).
import type { RoomType } from '../../generated/prisma/enums';

/** Invigilators needed by room type when the session room has no override. */
export const DEFAULT_REQUIRED: Record<RoomType, number> = {
  CLASSROOM: 1,
  LAB: 2,
  SYNDICATE: 2,
};

/** The override if one is set, otherwise the default for the room type. */
export function requiredFor(requiredOverride: number | null, roomType: RoomType): number {
  return requiredOverride ?? DEFAULT_REQUIRED[roomType];
}
