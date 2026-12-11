// Count-plus-word text that reads correctly for one and for many, e.g. "1 duty", "3 duties".

/** "1 duty" when count is 1, otherwise "<count> <plural>" ("0 duties", "2 duties"). */
export function pluralize(count: number, singular: string, plural: string): string {
  return `${count} ${count === 1 ? singular : plural}`;
}
