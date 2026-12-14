import type { PluginSidebarThread } from "@get-bb/plugin-sdk/app";
import type { Workstream } from "./server";

export type Filter = "recent" | "unread" | "attention";

type Chat = Pick<PluginSidebarThread,
  "id" | "status" | "activity" | "isPinned" | "isArchived" | "isHidden" | "isUnread" | "updatedAt" | "displayTitle" |
  "hasPendingInteraction" | "indicator" | "queuedWork">;

// Include failed sends and errors, consistent with the sidebar's Needs you lane.
export function needsYou(chat: Chat) {
  return chat.hasPendingInteraction || chat.indicator === "waiting-for-input" ||
    chat.indicator === "queued-failed" || chat.indicator === "unread-error" || chat.queuedWork === "failed";
}

function working(t: Chat) {
  return ["active", "starting", "stopping", "pending"].includes(t.status) ||
    t.activity.backgroundAgents > 0 || t.activity.backgroundCommands > 0 || t.activity.workflows > 0;
}

export function chatLists<T extends Chat>(threads: readonly T[], query: string, filed: ReadonlySet<string>) {
  const term = query.trim().toLowerCase();
  const recent = threads
    .filter(t => {
      if (t.isArchived || t.isHidden) return false;
      if (term) return t.displayTitle.toLowerCase().includes(term);
      return !filed.has(t.id) || t.isPinned || needsYou(t) || working(t);
    })
    .sort((a, b) => b.updatedAt - a.updatedAt);
  return { recent, attention: recent.filter(needsYou), unread: recent.filter(t => t.isUnread && !needsYou(t) && !working(t) && !t.isPinned) };
}

export function age(timestamp: number, now: number) {
  const minutes = Math.floor((now - timestamp) / 60_000);
  if (minutes < 1) return "now";
  if (minutes < 60) return minutes + "m";
  if (minutes < 1440) return Math.floor(minutes / 60) + "h";
  if (minutes < 7 * 1440) return Math.floor(minutes / 1440) + "d";
  return new Date(timestamp).toLocaleDateString(undefined, { day: "numeric", month: "short" });
}

export function byPriority<T extends Pick<Workstream, "group" | "blocker">>(
  streams: readonly T[], pins: readonly string[], waiting: boolean,
) {
  // The server already orders by recency. Keep that order within each group.
  return streams.filter(ws => !waiting || ws.blocker)
    .sort((a, b) => Number(pins.includes(b.group)) - Number(pins.includes(a.group)));
}
