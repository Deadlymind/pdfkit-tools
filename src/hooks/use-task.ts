"use client";

import { useCallback, useRef, useState } from "react";

import { type UiMessage, errorMessage, type OutputFile, UserFacingError, yieldToBrowser } from "@/lib/files";
import type { ProgressFn } from "@/lib/pdf/operations";

export type TaskState =
  | { status: "idle" }
  | { status: "running"; progress: number; label: UiMessage }
  | { status: "done"; outputs: OutputFile[] }
  | { status: "error"; message: UiMessage };

/** Runs a processing job and tracks its progress, result and errors. */
export function useTask() {
  const [state, setState] = useState<TaskState>({ status: "idle" });
  const runId = useRef(0);

  const run = useCallback(async (job: (progress: ProgressFn) => Promise<OutputFile[]>) => {
    const id = ++runId.current;
    setState({ status: "running", progress: 0, label: "Preparing…" });
    const progress: ProgressFn = (fraction, label) => {
      if (id !== runId.current) return;
      setState((prev) => ({
        status: "running",
        progress: Math.max(0, Math.min(1, fraction)),
        label: label ?? (prev.status === "running" ? prev.label : "Working…"),
      }));
    };
    try {
      // Let React paint the "running" state before heavy work starts.
      await yieldToBrowser();
      const outputs = await job(progress);
      if (id !== runId.current) return;
      setState({ status: "done", outputs });
    } catch (error) {
      if (id !== runId.current) return;
      if (!(error instanceof UserFacingError)) console.error(error);
      setState({
        status: "error",
        message: errorMessage(error, "Processing failed. The file may be damaged or use features that aren't supported."),
      });
    }
  }, []);

  const reset = useCallback(() => {
    runId.current++;
    setState({ status: "idle" });
  }, []);

  return { state, run, reset, busy: state.status === "running" };
}
