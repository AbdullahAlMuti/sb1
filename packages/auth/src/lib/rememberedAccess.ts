// The last confirmed "active" answer from check-subscription-v2, kept in this
// browser so a returning subscriber sees the dashboard at once while the server
// is asked again. It only decides what to show for that moment: the server's
// answer always replaces it, and the data itself is protected on the server.

const KEY = 'ss:last-access';
const MAX_AGE_MS = 24 * 60 * 60 * 1000;

interface Answer {
  access: string;
  subscriptionEnd: string | null;
}

type Store = Pick<Storage, 'getItem' | 'setItem' | 'removeItem'>;

function browserStore(): Store | null {
  try {
    return typeof localStorage === 'undefined' ? null : localStorage;
  } catch {
    return null; // storage blocked by the browser
  }
}

export function forgetAccess(store = browserStore()): void {
  try {
    store?.removeItem(KEY);
  } catch {
    // nothing to clear
  }
}

/** Keeps an "active" answer; any other answer clears what was kept. */
export function rememberAccess(userId: string, answer: Answer, now = Date.now(), store = browserStore()): void {
  if (answer.access !== 'active') return forgetAccess(store);
  try {
    store?.setItem(KEY, JSON.stringify({ userId, savedAt: now, answer }));
  } catch {
    // storage full or blocked: the next visit waits for the server
  }
}

/** The kept answer, if it belongs to this user, is under a day old and has not ended. */
export function recallAccess<T extends Answer>(userId: string, now = Date.now(), store = browserStore()): T | null {
  try {
    const kept = JSON.parse(store?.getItem(KEY) ?? 'null');
    if (!kept || kept.userId !== userId || kept.answer?.access !== 'active') return null;
    const age = now - kept.savedAt;
    if (!(age >= 0 && age < MAX_AGE_MS)) return null;
    const end = kept.answer.subscriptionEnd;
    if (end && !(new Date(end).getTime() > now)) return null;
    return kept.answer as T;
  } catch {
    return null;
  }
}
