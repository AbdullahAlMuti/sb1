/** An edit that is not saved yet, with the version of the saved value it started from. */
export interface Edit<T> {
  value: T;
  base: string;
}

export const same = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b);

/** The next edit; a value put back to the saved one is no edit. The first change fixes the base. */
export function nextEdit<T>(edit: Edit<T> | null, saved: T, version: string, value: T): Edit<T> | null {
  if (same(value, saved)) return null;
  return { value, base: edit?.base ?? version };
}

/** An older value as the audit log keeps it: JSON text. */
export function readOld<T>(raw: string | null): T | null {
  if (raw == null) return null;
  try {
    return JSON.parse(raw) as T;
  } catch {
    return null;
  }
}

export class ChangedElsewhere extends Error {
  constructor() {
    super("Someone else saved this in the meantime. Discard your changes to see the new version.");
  }
}
