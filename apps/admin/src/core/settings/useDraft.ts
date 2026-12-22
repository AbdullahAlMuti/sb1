import { useState } from "react";
import { nextEdit, type Edit } from "./draft";

/** The saved value with unsaved edits on top. */
export function useDraft<T>(saved: T, version: string) {
  const [edit, setEdit] = useState<Edit<T> | null>(null);
  return {
    value: edit ? edit.value : saved,
    /** Version the edit is based on; saving fails when the stored one has moved on. */
    base: edit?.base ?? version,
    dirty: edit !== null,
    set: (value: T) => setEdit((e) => nextEdit(e, saved, version, value)),
    discard: () => setEdit(null),
  };
}
