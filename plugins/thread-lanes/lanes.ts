// Lane classification for the sidebar, mirroring the Focus Board's Attention
// grouping. Show live work first, then requests for input and unread replies.
import type { PluginSidebarThread } from "@get-bb/plugin-sdk/app";

export type LaneId =
  | "pinned"
  | "attention"
  | "unread"
  | "working"
  | "recent"
  | "today"
  | "earlier"
  | "parked"
  | "done";

export interface LaneDef {
  id: LaneId;
  label: string;
  icon: string;
  /** Collapsed until the user opens it. */
  collapsedByDefault: boolean;
}

export const LANES: readonly LaneDef[] = [
  { id: "pinned", label: "Pinned", icon: "Pin", collapsedByDefault: false },
  { id: "working", label: "Working", icon: "Activity", collapsedByDefault: false },
  { id: "attention", label: "Needs you", icon: "MessageCircleWarning", collapsedByDefault: false },
  { id: "unread", label: "Unread", icon: "Mail", collapsedByDefault: false },
  { id: "recent", label: "Recent", icon: "History", collapsedByDefault: true },
  { id: "today", label: "Today", icon: "Calendar", collapsedByDefault: true },
  { id: "earlier", label: "Earlier", icon: "List", collapsedByDefault: true },
  { id: "parked", label: "Parked", icon: "ParkingSquare", collapsedByDefault: false },
  { id: "done", label: "Done", icon: "CircleCheck", collapsedByDefault: true },
];

const HOUR = 60 * 60 * 1000;
const DAY = 24 * HOUR;

type LaneInput = Pick<
  PluginSidebarThread,
  | "status"
  | "activity"
  | "hasPendingInteraction"
  | "indicator"
  | "queuedWork"
  | "isUnread"
  | "isPinned"
  | "updatedAt"
>;

function hasBackgroundWork(thread: LaneInput): boolean {
  const a = thread.activity;
  if (!a) return false;
  return a.backgroundAgents > 0 || a.backgroundCommands > 0 || a.workflows > 0;
}

/** Manual board states from the Focus Board (`done_list`, `park_list`). */
export interface BoardMarks {
  done: ReadonlySet<string>;
  parked: ReadonlySet<string>;
}

export const NO_MARKS: BoardMarks = { done: new Set(), parked: new Set() };

/** The live state lane, ignoring pins and marks: attention › working › unread › idle. */
export function stateLane(thread: LaneInput, now: number): Exclude<LaneId, "pinned" | "parked" | "done"> {
  if (
    thread.hasPendingInteraction ||
    thread.indicator === "waiting-for-input" ||
    thread.indicator === "unread-error" ||
    thread.indicator === "queued-failed" ||
    thread.queuedWork === "failed"
  ) {
    return "attention";
  }
  if (
    thread.status === "active" ||
    thread.status === "starting" ||
    thread.status === "stopping" ||
    thread.status === "pending" ||
    hasBackgroundWork(thread)
  ) {
    return "working";
  }
  if (thread.isUnread) return "unread";
  const age = Math.max(0, now - thread.updatedAt);
  if (age < HOUR) return "recent";
  if (age < DAY) return "today";
  return "earlier";
}

/**
 * Pinned wins; then a thread that needs you or is working shows live, even
 * when parked or done, so nothing running hides at the bottom. Otherwise a
 * Parked or Done mark holds it in that lane.
 */
export function laneOf(thread: LaneInput & { id: string }, now: number, marks: BoardMarks = NO_MARKS): LaneId {
  if (thread.isPinned) return "pinned";
  const live = stateLane(thread, now);
  if (live === "attention" || live === "working") return live;
  if (marks.parked.has(thread.id)) return "parked";
  if (marks.done.has(thread.id)) return "done";
  return live;
}

/** Groups visible threads into lanes, newest-updated first within each lane. */
export function buildLanes<T extends LaneInput & { id: string; isHidden: boolean; isArchived: boolean }>(
  threads: readonly T[],
  now: number,
  marks: BoardMarks = NO_MARKS,
): Map<LaneId, T[]> {
  const out = new Map<LaneId, T[]>(LANES.map((l) => [l.id, []]));
  for (const t of threads) {
    if (t.isHidden || t.isArchived) continue;
    out.get(laneOf(t, now, marks))!.push(t);
  }
  for (const list of out.values()) list.sort((a, b) => b.updatedAt - a.updatedAt);
  return out;
}

export function relativeTime(ms: number, now: number): string {
  const s = Math.max(0, Math.round((now - ms) / 1000));
  if (s < 60) return "now";
  const m = Math.round(s / 60);
  if (m < 60) return `${m}m`;
  const h = Math.round(m / 60);
  if (h < 24) return `${h}h`;
  const d = Math.round(h / 24);
  if (d < 7) return `${d}d`;
  return `${Math.round(d / 7)}w`;
}
