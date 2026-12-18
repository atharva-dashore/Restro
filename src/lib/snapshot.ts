/** Data as one server had it: `seq` only counts within one server run (`origin`), `at` is when it was read. */
export type Snapshot<T> = { data: T; origin: string; seq: number; at: number };

export function newest<T>(a: Snapshot<T> | undefined, b: Snapshot<T>): Snapshot<T> {
  if (!a) return b;
  const bIsNewer = a.origin === b.origin ? b.seq > a.seq : b.at > a.at;
  return bIsNewer ? b : a;
}
