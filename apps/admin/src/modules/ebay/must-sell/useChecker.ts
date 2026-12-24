import { useCallback, useEffect, useRef, useState } from "react";

/** The switch "This computer checks prices" in the extension on this computer. */
export interface CheckerState {
  /** missing: no extension here, or one from before the checker. Both stay silent. */
  extension: "looking" | "missing" | "ready";
  on: boolean;
  /** Why it is off, or "offline". */
  note: string | null;
  error: string | null;
  /** What was just asked for. Null: nothing is pending. */
  asked: boolean | null;
  /** When it was last switched on this page. Null again when it changed by itself. */
  switchedAt: number | null;
}

export const NOT_ASKED: CheckerState = { extension: "looking", on: false, note: null, error: null, asked: null, switchedAt: null };

const FIND_MS = 3000;
/** Switching on can renew the sign-in first, which takes about 40 seconds. */
const SWITCH_MS = 90_000;
const LOOK_AGAIN_MS = 60_000;

/** Talks to the extension through messages on this page. They carry no number, so one question at a time. */
export function connectChecker(page: Window, onChange: (state: CheckerState) => void) {
  let state = NOT_ASKED;
  let switching: ReturnType<typeof setTimeout>;
  const update = (patch: Partial<CheckerState>) => onChange((state = { ...state, ...patch }));
  const post = (message: Record<string, unknown>) => page.postMessage(message, page.location.origin);

  const onMessage = (event: MessageEvent) => {
    if (event.source !== page || event.origin !== page.location.origin || event.data?.type !== "MUST_SELL_CHECKER_STATE") return;
    const { success, on, note, error } = event.data.payload ?? {};
    // "Fine, it is off" is no answer to "turn on": it belongs to an earlier question.
    if (state.asked !== null && success && on !== state.asked) return;
    clearTimeout(switching);
    const answer = typeof on === "boolean" ? { on, note: note ?? null, error: null } : { error: error || "The extension could not answer. Refresh this page and try again." };
    const switchedAt = state.asked !== null && success ? Date.now() : on === state.on ? state.switchedAt : null;
    update({ extension: "ready", asked: null, switchedAt, ...answer });
  };

  page.addEventListener("message", onMessage);
  post({ type: "GET_MUST_SELL_CHECKER" });
  const finding = setTimeout(() => state.extension === "looking" && update({ extension: "missing" }), FIND_MS);
  // It can stop by itself, for example when another computer takes over.
  const looking = setInterval(() => state.asked === null && post({ type: "GET_MUST_SELL_CHECKER" }), LOOK_AGAIN_MS);

  return {
    turn(on: boolean) {
      if (state.asked !== null) return;
      update({ asked: on });
      post({ type: "SET_MUST_SELL_CHECKER", on });
      switching = setTimeout(() => update({ asked: null, error: "The extension did not answer. Refresh this page and try again." }), SWITCH_MS);
    },
    close() {
      page.removeEventListener("message", onMessage);
      clearTimeout(finding);
      clearTimeout(switching);
      clearInterval(looking);
    },
  };
}

export function useChecker() {
  const [state, setState] = useState(NOT_ASKED);
  const link = useRef<ReturnType<typeof connectChecker>>();
  useEffect(() => {
    link.current = connectChecker(window, setState);
    return () => link.current?.close();
  }, []);
  const turn = useCallback((on: boolean) => link.current?.turn(on), []);
  return { state, turn };
}
