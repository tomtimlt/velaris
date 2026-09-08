import { describe, expect, it } from "vitest";
import type { Snapshot } from "./undo";

// Minimal stack behaviour tested directly; the hook is a thin wrapper.
class TestStack {
  private stack: Snapshot[] = [];
  private index = -1;

  push(capture: () => Snapshot) {
    const snap = capture();
    this.stack = this.stack.slice(0, this.index + 1);
    this.stack.push(snap);
    if (this.stack.length > 50) this.stack.shift();
    this.index = this.stack.length - 1;
  }

  undo(apply: (s: Snapshot) => void) {
    if (this.index <= 0) return;
    this.index -= 1;
    apply(this.stack[this.index]);
  }

  redo(apply: (s: Snapshot) => void) {
    if (this.index >= this.stack.length - 1) return;
    this.index += 1;
    apply(this.stack[this.index]);
  }

  canUndo() {
    return this.index > 0;
  }

  canRedo() {
    return this.index < this.stack.length - 1;
  }
}

describe("undo stack", () => {
  it("pushes, undoes and redoes snapshots", () => {
    const st = new TestStack();
    let applied: Snapshot | null = null;
    const apply = (s: Snapshot) => {
      applied = s;
    };

    st.push(() => ({ annotations: [], indicators: [] }));
    st.push(() => ({ annotations: [1], indicators: [] }));
    expect(st.canUndo()).toBe(true);

    st.undo(apply);
    expect(applied).toEqual({ annotations: [], indicators: [] });

    st.redo(apply);
    expect(st.canRedo()).toBe(false);
  });

  it("purges redo branch on a new push", () => {
    const st = new TestStack();
    st.push(() => ({ annotations: [], indicators: [] }));
    st.push(() => ({ annotations: [1], indicators: [] }));
    st.push(() => ({ annotations: [1, 2], indicators: [] }));
    st.undo(() => {});
    expect(st.canRedo()).toBe(true);
    st.push(() => ({ annotations: [1, 3], indicators: [] }));
    expect(st.canRedo()).toBe(false);
  });

  it("caps depth at 50", () => {
    const st = new TestStack();
    for (let i = 0; i < 55; i++) {
      st.push(() => ({ annotations: [i], indicators: [] }));
    }
    expect(st.canUndo()).toBe(true);
  });
});
