import type { PluginSidebarThread } from "@get-bb/plugin-sdk/app";
import { buildLanes, LANES, type BoardMarks, type LaneDef } from "./lanes.ts";

export interface BoardGroups {
  groups: Record<string, { name: string }>;
  memberships: Record<string, string>;
}

export interface WorkstreamRows {
  key: string;
  name: string;
  threads: PluginSidebarThread[];
}

export interface LaneRows {
  lane: LaneDef;
  threads: PluginSidebarThread[];
  workstreams: WorkstreamRows[];
}

const UNGROUPED = "ungrouped";

/** Newest first within a state, both for headings and for threads under them. */
export function buildSidebar(
  threads: readonly PluginSidebarThread[],
  now: number,
  marks: BoardMarks,
  board: BoardGroups | undefined,
  filter: string,
  search: string,
) {
  const visible = threads.filter((t) => !t.isHidden && !t.isArchived);
  const names = new Map<string, string>();
  const assignment = new Map<string, string>();
  if (board) {
    for (const t of visible) {
      const id = board.memberships[t.id];
      const name = id && Object.hasOwn(board.groups, id) && board.groups[id].name.trim();
      if (name) {
        const key = "group:" + id;
        names.set(key, name);
        assignment.set(t.id, key);
      }
    }
  }
  // No board (or no assigned threads) leaves the ordinary flat lanes intact.
  const nested = names.size > 0;
  const options = Array.from(names).sort((a, b) => a[1].localeCompare(b[1]));
  if (nested && assignment.size < visible.length) {
    names.set(UNGROUPED, "Ungrouped");
    options.push([UNGROUPED, "Ungrouped"]);
  }
  const scope = names.has(filter) ? filter : "";
  const term = search.trim().toLowerCase();
  const keyOf = (t: PluginSidebarThread) => assignment.get(t.id) ?? UNGROUPED;
  const matching = visible.filter((t) => {
    const key = keyOf(t);
    if (scope && scope !== key) return false;
    return !term || t.displayTitle.toLowerCase().includes(term) || names.get(key)?.toLowerCase().includes(term);
  });

  const byLane = buildLanes(matching, now, marks);
  const lanes: LaneRows[] = [];
  for (const lane of LANES) {
    const list = byLane.get(lane.id)!;
    if (!list.length) continue;
    const workstreams = new Map<string, WorkstreamRows>();
    if (nested && !scope && lane.id !== "pinned") {
      for (const thread of list) {
        const key = keyOf(thread);
        let group = workstreams.get(key);
        if (!group) {
          group = { key: lane.id + "/" + key, name: names.get(key)!, threads: [] };
          workstreams.set(key, group);
        }
        group.threads.push(thread);
      }
    }
    lanes.push({ lane, threads: list, workstreams: Array.from(workstreams.values()) });
  }
  return { lanes, options, scope, total: matching.length };
}
