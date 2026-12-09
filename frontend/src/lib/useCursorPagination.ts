import { useCallback, useState } from "react";

/** Paginación prev/next con pila de cursores (keyset). El cursor de la página 1 es `undefined`. */
export function useCursorPagination() {
  const [stack, setStack] = useState<(string | undefined)[]>([undefined]);
  const cursor = stack[stack.length - 1];

  const next = useCallback((nextCursor: string | null | undefined) => {
    if (nextCursor) setStack((s) => [...s, nextCursor]);
  }, []);
  const prev = useCallback(() => setStack((s) => (s.length > 1 ? s.slice(0, -1) : s)), []);
  const reset = useCallback(() => setStack([undefined]), []);

  return { cursor, page: stack.length, hasPrev: stack.length > 1, next, prev, reset };
}
