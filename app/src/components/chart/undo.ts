/**
 * Undo/redo stack for annotations + indicators.
 *
 * Highcharts has no built-in undo. We capture lightweight snapshots before
 * every mutation and replay them on demand.
 */
import { useCallback, useRef, useState } from "react";
import type { IndicatorInstance } from "./types";

export type Snapshot = {
  annotations: unknown[];
  indicators: IndicatorInstance[];
};

const MAX_DEPTH = 50;

export function useUndoStack(
  capture: () => Snapshot,
  apply: (s: Snapshot) => void,
): {
  push: () => void;
  undo: () => void;
  redo: () => void;
  canUndo: boolean;
  canRedo: boolean;
} {
  const [index, setIndex] = useState(-1);
  const [length, setLength] = useState(0);
  const stack = useRef<Snapshot[]>([]);

  const push = useCallback(() => {
    const snap = capture();
    // Drop redo branch.
    stack.current = stack.current.slice(0, index + 1);
    stack.current.push(snap);
    if (stack.current.length > MAX_DEPTH) stack.current.shift();
    setIndex(stack.current.length - 1);
    setLength(stack.current.length);
  }, [capture, index]);

  const undo = useCallback(() => {
    if (index <= 0) return;
    const next = index - 1;
    apply(stack.current[next]);
    setIndex(next);
  }, [apply, index]);

  const redo = useCallback(() => {
    if (index >= length - 1) return;
    const next = index + 1;
    apply(stack.current[next]);
    setIndex(next);
  }, [apply, index, length]);

  return { push, undo, redo, canUndo: index > 0, canRedo: index < length - 1 };
}
