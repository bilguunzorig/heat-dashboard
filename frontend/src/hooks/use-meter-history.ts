"use client";

import { useEffect, useState } from "react";
import { getReadings, type Reading } from "@/lib/api";

type History = { id: number; revision: number; rows: Reading[]; error: string };
const empty: Reading[] = [];

// Keep the same meter visible on refresh, never show another meter's samples.
export function useMeterHistory(id: number | null, revision = 0) {
  const [history, setHistory] = useState<History | null>(null);
  useEffect(() => {
    if (id === null) return;
    const controller = new AbortController();
    getReadings(id, controller.signal)
      .then((rows) => {
        if (!controller.signal.aborted) setHistory({ id, revision, rows, error: "" });
      })
      .catch((error) => {
        if (!controller.signal.aborted) {
          setHistory((last) => ({
            id, revision, rows: last?.id === id ? last.rows : empty, error: String(error),
          }));
        }
      });
    return () => controller.abort();
  }, [id, revision]);

  const current = history?.id === id ? history : null;
  return {
    rows: current?.rows ?? empty,
    loading: id !== null && current?.revision !== revision,
    error: current?.revision === revision ? current.error : "",
  };
}
