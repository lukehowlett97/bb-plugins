import type { PluginSidebarThread } from "@get-bb/plugin-sdk/app";
import { buildLanes, LANES, laneOf, type BoardMarks, type LaneDef } from "./lanes.ts";

export interface BoardGroups {
  groups: Record<string, { name: string }>;
  memberships: Record<string, string>;
}

export function workstreamOf(board: BoardGroups | undefined, threadId: string) {
  const id = board?.memberships[threadId];
  if (!board || !id || !Object.hasOwn(board.groups, id)) return;
  const name = board.groups[id].name.trim();
  return name ? { id, name } : undefined;
}

export interface WorkstreamRows {
  key: string;
  name: string;
  threads: PluginSidebarThread[];
  roots: ThreadBranch[];
}

export interface LaneRows {
  lane: LaneDef;
  threads: PluginSidebarThread[];
  workstreams: WorkstreamRows[];
  roots: ThreadBranch[];
}

export interface ThreadBranch {
  key: string;
  thread: PluginSidebarThread;
  contextOnly: boolean;
  children: ThreadBranch[];
}

// Place each newest-first result with its ancestors on the first encounter.
// This keeps a family together at its latest activity, even for a newer child.
// Stop at the section boundary. An outside parent supplies a heading only.
function threadTree(section: string, list: PluginSidebarThread[], visible: Map<string, PluginSidebarThread>) {
  const local = new Map(list.map((t) => [t.id, t]));
  const placed = new Map<string, ThreadBranch>();
  const roots: ThreadBranch[] = [];
  for (const thread of list) {
    if (placed.has(thread.id)) continue;
    const chain = new Set<string>();
    let id: string | null = thread.id;
    // A missing, archived or hidden parent leaves a top-level row. Also
    // break malformed loops rather than losing an entire family.
    while (id && visible.has(id) && !placed.has(id) && !chain.has(id)) {
      chain.add(id);
      id = local.get(id)?.parentThreadId ?? null;
    }
    let siblings = (id && placed.get(id)?.children) || roots;
    for (const ancestor of Array.from(chain).reverse()) {
      const branch: ThreadBranch = {
        key: section + "/thread:" + ancestor,
        thread: visible.get(ancestor)!,
        contextOnly: !local.has(ancestor),
        children: [],
      };
      placed.set(ancestor, branch);
      siblings.push(branch);
      siblings = branch.children;
    }
  }
  return roots;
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
  const byId = new Map(visible.map((t) => [t.id, t]));
  const chief = visible.find(t => t.isPinned && /^chief of staff$/i.test(t.displayTitle.trim()));
  const ordinary = visible.filter(t => t !== chief);
  const names = new Map<string, string>();
  const assignment = new Map<string, string>();
  if (board) {
    for (const t of ordinary) {
      const stream = workstreamOf(board, t.id);
      if (stream) {
        const key = "group:" + stream.id;
        names.set(key, stream.name);
        assignment.set(t.id, key);
      }
    }
  }
  // No board (or no assigned threads) leaves the ordinary flat lanes intact.
  const nested = names.size > 0;
  const options = Array.from(names).sort((a, b) => a[1].localeCompare(b[1]));
  if (nested && assignment.size < ordinary.length) {
    names.set(UNGROUPED, "Ungrouped");
    options.push([UNGROUPED, "Ungrouped"]);
  }
  const scope = names.has(filter) ? filter : "";
  const term = search.trim().toLowerCase();
  const keyOf = (t: PluginSidebarThread) => assignment.get(t.id) ?? UNGROUPED;
  // Keep global decisions and workstream shortcuts stable while filtering.
  const activity = new Map<string, number>();
  const decisions: { thread: PluginSidebarThread; group?: string }[] = [];
  let allCount = 0;
  for (const t of ordinary) {
    if (t.isPinned) continue;
    allCount++;
    const lane = laneOf(t, now, marks);
    const key = keyOf(t);
    if (lane === "attention") decisions.push({ thread: t, group: names.get(key) });
    if (key !== UNGROUPED && lane !== "earlier" && lane !== "parked" && lane !== "done") {
      activity.set(key, Math.max(t.updatedAt, activity.get(key) ?? 0));
    }
  }
  decisions.sort((a, b) => b.thread.updatedAt - a.thread.updatedAt);
  const shortcuts = [...activity.keys()].sort((a, b) => activity.get(b)! - activity.get(a)!);
  const matching = ordinary.filter((t) => {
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
          group = { key: lane.id + "/" + key, name: names.get(key)!, threads: [], roots: [] };
          workstreams.set(key, group);
        }
        group.threads.push(thread);
      }
    }
    for (const group of workstreams.values()) group.roots = threadTree(group.key, group.threads, byId);
    const roots = workstreams.size ? [] : threadTree(lane.id, list, byId);
    lanes.push({ lane, threads: list, workstreams: Array.from(workstreams.values()), roots });
  }
  return { lanes, options, scope, total: matching.length, chief, decisions, shortcuts, allCount };
}

export type Sidebar = ReturnType<typeof buildSidebar>;
