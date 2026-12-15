// Reads workstreams and reads/writes manual marks (Done, Parked) through Focus Board's
// RPC. The contract mirrors the methods bb-plugin-focus-board registers; when
// that plugin is missing or older (no park_* methods), the marks are just
// empty and the sidebar still works.
import { useEffect, useMemo, useState } from "react";
import {
  experimental_showErrorToast as showErrorToast,
  experimental_useRpcMutation,
  experimental_useRpcQuery,
  type PluginSidebarThread,
} from "@get-bb/plugin-sdk/app";
import { defineRpcContract } from "@get-bb/plugin-sdk";
import { z } from "zod";
import type { BoardMarks } from "./lanes.ts";

export const FOCUS_BOARD_PLUGIN_ID = "focus-board";
const POLL_MS = 15_000;

export const focusBoardContract = defineRpcContract({
  groups_list: {
    input: z.null(),
    output: z.object({
      groups: z.record(z.string(), z.object({ name: z.string() })),
      memberships: z.record(z.string(), z.string()),
    }),
  },
  done_list: {
    input: z.null(),
    output: z.object({ doneIds: z.array(z.string()) }).passthrough(),
  },
  done_set: {
    input: z.object({ threadId: z.string().min(1), done: z.boolean() }),
    output: z.object({ done: z.boolean() }),
  },
  park_list: {
    input: z.null(),
    output: z.object({ parkedIds: z.array(z.string()) }).passthrough(),
  },
  park_set: {
    input: z.object({ threadId: z.string().min(1), parked: z.boolean() }),
    output: z.object({ parked: z.boolean() }),
  },
});

function usePolled<M extends "done_list" | "park_list" | "groups_list">(method: M) {
  const query = experimental_useRpcQuery({
    contract: focusBoardContract,
    pluginId: FOCUS_BOARD_PLUGIN_ID,
    method,
    input: null,
  });
  const { refetch } = query;
  useEffect(() => {
    const refresh = () => {
      if (document.visibilityState !== "hidden") void refetch();
    };
    const id = setInterval(refresh, POLL_MS);
    document.addEventListener("visibilitychange", refresh);
    return () => {
      clearInterval(id);
      document.removeEventListener("visibilitychange", refresh);
    };
  }, [refetch]);
  return query;
}

export function useBoardGroups() {
  return usePolled("groups_list").data;
}

export function useBoardMarks(): BoardMarks & { canDone: boolean; canPark: boolean } {
  const done = usePolled("done_list");
  const parked = usePolled("park_list");
  const doneIds = done.data?.doneIds;
  const parkedIds = parked.data?.parkedIds;
  // Wait for Parked on first load so Undo can restore a park. Older boards
  // without park_list can still use Done after the request settles.
  const canDone = doneIds !== undefined && !parked.isLoading;
  return useMemo(
    () => ({
      done: new Set(doneIds), parked: new Set(parkedIds),
      canDone, canPark: parkedIds !== undefined,
    }),
    [doneIds, parkedIds, canDone],
  );
}

function withMark(ids: string[], id: string, marked: boolean): string[] {
  if (ids.includes(id) === marked) return ids;
  return marked ? [...ids, id] : ids.filter((item) => item !== id);
}

type DoneChange = { id: string; title: string; done: boolean; wasParked: boolean };

export function useBoardMarkActions(marks: ReturnType<typeof useBoardMarks>) {
  const [last, setLast] = useState<DoneChange | null>(null);
  // Mirror the board's mutually exclusive marks immediately. BB rolls back
  // just the failed write and reconciles successful ones on the next poll.
  const setDone = experimental_useRpcMutation({
    contract: focusBoardContract,
    pluginId: FOCUS_BOARD_PLUGIN_ID,
    method: "done_set",
    optimistic({ threadId, done }, cache) {
      cache.update("done_list", null, (data) => ({
        ...data, doneIds: withMark(data.doneIds, threadId, done),
      }));
      if (done) cache.update("park_list", null, (data) => ({
        ...data, parkedIds: withMark(data.parkedIds, threadId, false),
      }));
    },
  });
  const setParked = experimental_useRpcMutation({
    contract: focusBoardContract,
    pluginId: FOCUS_BOARD_PLUGIN_ID,
    method: "park_set",
    optimistic({ threadId, parked }, cache) {
      cache.update("park_list", null, (data) => ({
        ...data, parkedIds: withMark(data.parkedIds, threadId, parked),
      }));
      if (parked) cache.update("done_list", null, (data) => ({
        ...data, doneIds: withMark(data.doneIds, threadId, false),
      }));
    },
  });

  const pending = new Set([...setDone.pendingInputs, ...setParked.pendingInputs].map((p) => p.threadId));
  // Discard stale Undo if another surface has since changed this thread.
  const change = last && marks.done.has(last.id) === last.done && !marks.parked.has(last.id) ? last : null;
  return {
    pending,
    change,
    setLast,
    async toggleDone({ id, displayTitle }: PluginSidebarThread) {
      if (!marks.canDone || pending.has(id)) return;
      const done = !marks.done.has(id);
      const wasParked = marks.parked.has(id);
      try {
        await setDone.mutate({ threadId: id, done });
        setLast({ id, title: displayTitle, done, wasParked });
      } catch (error) {
        showErrorToast({ error, fallbackMessage: "Couldn’t update Done on the Focus Board" });
      }
    },
    async undo() {
      if (!change || pending.has(change.id)) return;
      const { id: threadId, done, wasParked } = change;
      try {
        if (wasParked) await setParked.mutate({ threadId, parked: true });
        else await setDone.mutate({ threadId, done: !done });
        setLast((current) => current === change ? null : current);
      } catch (error) {
        showErrorToast({ error, fallbackMessage: "Couldn’t undo the change on the Focus Board" });
      }
    },
    async toggleParked(threadId: string) {
      if (!marks.canPark || pending.has(threadId)) return;
      await setParked.mutate({ threadId, parked: !marks.parked.has(threadId) });
    },
  };
}
