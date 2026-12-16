// Reads workstreams and reads/writes manual marks (Done, Parked) through Focus Board's
// RPC. The contract mirrors the methods bb-plugin-focus-board registers; when
// that plugin is missing or older (no park_* methods), the marks are just
// empty and the sidebar still works.
import { useEffect, useMemo, useState } from "react";
import {
  experimental_showErrorToast as showErrorToast,
  experimental_useRpcMutation,
  experimental_useRpcQuery,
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

type ReadMethod = "done_list" | "park_list" | "groups_list";
// The header and sidebar subscribe independently to the same BB query cache.
// Only one of them should force a refresh for each method.
const pollers: Record<ReadMethod, Set<() => void>> = {
  done_list: new Set(), park_list: new Set(), groups_list: new Set(),
};

function usePolled<M extends ReadMethod>(method: M) {
  const query = experimental_useRpcQuery({
    contract: focusBoardContract,
    pluginId: FOCUS_BOARD_PLUGIN_ID,
    method,
    input: null,
  });
  const { refetch } = query;
  useEffect(() => {
    const observers = pollers[method];
    const refresh = () => {
      if (document.visibilityState !== "hidden" && observers.values().next().value === refresh) void refetch();
    };
    observers.add(refresh);
    const id = setInterval(refresh, POLL_MS);
    document.addEventListener("visibilitychange", refresh);
    return () => {
      observers.delete(refresh);
      clearInterval(id);
      document.removeEventListener("visibilitychange", refresh);
    };
  }, [method, refetch]);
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

type DoneChange = { id: string; done: boolean; wasParked: boolean };

// BB shares optimistic marks but pendingInputs is local to each mutation hook.
// Lock just the affected thread across both surfaces and share its Undo notice.
const saving = new Set<string>();
const listeners = new Set<(change?: DoneChange) => void>();

async function save(id: string, write: () => Promise<unknown>, change?: DoneChange) {
  if (saving.has(id)) return;
  saving.add(id);
  for (const notify of listeners) notify();
  let confirmed: DoneChange | undefined;
  try {
    await write();
    confirmed = change;
  } finally {
    saving.delete(id);
    for (const notify of listeners) notify(confirmed);
  }
}

export function useBoardMarkActions(marks: ReturnType<typeof useBoardMarks>) {
  const [last, setLast] = useState<DoneChange | null>(null);
  const [pending, setPending] = useState(() => new Set(saving));
  useEffect(() => {
    const notify = (change?: DoneChange) => {
      setPending(new Set(saving));
      if (change) setLast(change);
    };
    listeners.add(notify);
    notify();
    return () => { listeners.delete(notify); };
  }, []);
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

  // Discard stale Undo if another surface has since changed this thread.
  const change = last && marks.done.has(last.id) === last.done && !marks.parked.has(last.id) ? last : null;
  return {
    pending,
    change,
    setLast,
    async toggleDone(id: string) {
      if (!marks.canDone || pending.has(id)) return;
      const done = !marks.done.has(id);
      const wasParked = marks.parked.has(id);
      try {
        await save(id, () => setDone.mutate({ threadId: id, done }), { id, done, wasParked });
      } catch (error) {
        showErrorToast({ error, fallbackMessage: "Couldn’t update Done on the Focus Board" });
      }
    },
    async undo() {
      if (!change || pending.has(change.id)) return;
      const { id: threadId, done, wasParked } = change;
      try {
        await save(threadId, () => wasParked
          ? setParked.mutate({ threadId, parked: true })
          : setDone.mutate({ threadId, done: !done }));
        setLast((current) => current === change ? null : current);
      } catch (error) {
        showErrorToast({ error, fallbackMessage: "Couldn’t undo the change on the Focus Board" });
      }
    },
    async toggleParked(threadId: string) {
      if (!marks.canPark || pending.has(threadId)) return;
      await save(threadId, () => setParked.mutate({ threadId, parked: !marks.parked.has(threadId) }));
    },
  };
}
