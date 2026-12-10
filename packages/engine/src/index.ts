// Public API of the allocation engine: pure functions, no I/O, same input gives the same output.
export { allocate } from './allocate';
export { checkEligibility } from './eligibility';
export { diffVersions } from './diff';
export { indexSessions, staffLoad } from './load';
export { DEFAULT_REQUIRED, requiredFor } from './required';
export type { RoomType } from './required';
export { suggestReplacements } from './replacements';
export { formatRange, formatTime, overlaps } from './time';
export * from './types';
