// Reads and writes the Focus Board's manual marks (Done, Parked) through its
// RPC. The contract mirrors the methods bb-plugin-focus-board registers; when
// that plugin is missing or older (no park_* methods), the marks are just
// empty and the sidebar still works.
import { useEffect, useMemo } from "react";
import {
  experimental_useRpcMutation,
  experimental_useRpcQuery,
} from "@get-bb/plugin-sdk/app";
import { defineRpcContract } from "@get-bb/plugin-sdk";
import { z } from "zod";
import type { BoardMarks } from "./lanes.ts";

export const FOCUS_BOARD_PLUGIN_ID = "focus-board";
const POLL_MS = 15_000;

export const focusBoardContract = defineRpcContract({
  done_list: {
    input: z.null(),
    output: z.object({ doneIds: z.array(z.string()) }).passthrough(),
  },
  done_set: {
    input: z.object({ threadId: z.string().min(1), done: z.boolean() }),
    output: z.unknown(),
  },
  park_list: {
    input: z.null(),
    output: z.object({ parkedIds: z.array(z.string()) }).passthrough(),
  },
  park_set: {
    input: z.object({ threadId: z.string().min(1), parked: z.boolean() }),
    output: z.unknown(),
  },
});

function usePolled<M extends "done_list" | "park_list">(method: M) {
  const query = experimental_useRpcQuery({
    contract: focusBoardContract,
    pluginId: FOCUS_BOARD_PLUGIN_ID,
    method,
    input: null,
  });
  const { refetch } = query;
  useEffect(() => {
    const id = setInterval(() => void refetch(), POLL_MS);
    return () => clearInterval(id);
  }, [refetch]);
  return query;
}

export function useBoardMarks(): BoardMarks & { canPark: boolean } {
  const done = usePolled("done_list");
  const parked = usePolled("park_list");
  const doneIds = done.data?.doneIds;
  const parkedIds = parked.data?.parkedIds;
  // An older Focus Board has no park_* methods: hide Park rather than offer
  // an action that can only fail.
  const canPark = parkedIds !== undefined;
  return useMemo(
    () => ({ done: new Set(doneIds ?? []), parked: new Set(parkedIds ?? []), canPark }),
    [doneIds, parkedIds, canPark],
  );
}

export function useBoardMarkActions() {
  const setDone = experimental_useRpcMutation({
    contract: focusBoardContract,
    pluginId: FOCUS_BOARD_PLUGIN_ID,
    method: "done_set",
  });
  const setParked = experimental_useRpcMutation({
    contract: focusBoardContract,
    pluginId: FOCUS_BOARD_PLUGIN_ID,
    method: "park_set",
  });
  return {
    setDone: (threadId: string, value: boolean) => setDone.mutate({ threadId, done: value }),
    setParked: (threadId: string, value: boolean) => setParked.mutate({ threadId, parked: value }),
  };
}
