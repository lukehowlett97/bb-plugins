// bb-plugin-thread-lanes — a sidebar thread list grouped into the Focus
// Board's attention lanes: Pinned, Needs you, Unread, Working, idle threads by
// age (Recent, Today, Earlier), then the Focus Board's manual Parked and Done.
//
// It registers an `experimental_threadList` replacement. Pick it (or bb's own
// list) under Settings → Appearance → Sidebar.
import { useEffect, useMemo, useState } from "react";
import {
  definePluginApp,
  experimental_THREAD_ACTION_GROUPS as ACTION_GROUPS,
  experimental_ThreadActionsContextMenu as ThreadActionsContextMenu,
  experimental_ThreadStatusGlyph as ThreadStatusGlyph,
  experimental_useSidebarThreadSplit,
  experimental_useSidebarThreads,
  ThreadTitle,
  useSidebarThreadRowStatus,
  type PluginSidebarThread,
  type PluginThreadActionsInlineItem,
  type PluginThreadActionTarget,
  type PluginThreadListProps,
} from "@get-bb/plugin-sdk/app";
import { useBoardMarkActions, useBoardMarks } from "./board-marks.ts";
import { buildLanes, LANES, relativeTime, type BoardMarks, type LaneDef } from "./lanes.ts";

const COLLAPSE_KEY = "thread-lanes:collapsed";

const CSS = `
.tl-root { display: flex; flex-direction: column; padding: 4px 6px 12px; gap: 2px; }
.tl-lane-head {
  display: flex; align-items: center; gap: 6px; width: 100%;
  padding: 6px 6px 4px; margin-top: 4px; border: 0; background: none; cursor: pointer;
  font-size: 11px; font-weight: 600; letter-spacing: 0.02em; text-transform: uppercase;
  color: var(--muted-foreground); text-align: left; border-radius: var(--radius, 6px);
}
.tl-lane-head:hover { color: var(--foreground); }
.tl-chev { width: 10px; display: inline-block; transition: transform 120ms; }
.tl-chev[data-open="false"] { transform: rotate(-90deg); }
.tl-count { margin-left: auto; font-weight: 500; font-variant-numeric: tabular-nums; }
.tl-row {
  display: flex; align-items: center; gap: 8px; min-height: 30px; padding: 4px 8px;
  border-radius: var(--radius, 6px); color: var(--foreground); text-decoration: none;
  font-size: 13px;
}
.tl-row:hover { background: var(--sidebar-accent, var(--accent)); }
.tl-row[aria-current="page"] { background: var(--sidebar-accent, var(--accent)); font-weight: 500; }
.tl-row[data-child="true"] { padding-left: 20px; }
.tl-glyph { width: 16px; flex: none; display: inline-flex; justify-content: center; }
.tl-title { flex: 1; min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.tl-row[data-unread="true"] .tl-title { font-weight: 600; }
.tl-time { flex: none; font-size: 11px; color: var(--muted-foreground); font-variant-numeric: tabular-nums; }
.tl-empty { padding: 12px 8px; font-size: 12px; color: var(--muted-foreground); }
`;

function useNow(intervalMs: number): number {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const id = setInterval(() => setNow(Date.now()), intervalMs);
    return () => clearInterval(id);
  }, [intervalMs]);
  return now;
}

function readCollapsed(): Record<string, boolean> {
  try {
    const raw = localStorage.getItem(COLLAPSE_KEY);
    const parsed: unknown = raw ? JSON.parse(raw) : {};
    if (!parsed || typeof parsed !== "object") return {};
    const out: Record<string, boolean> = {};
    for (const [k, v] of Object.entries(parsed)) if (typeof v === "boolean") out[k] = v;
    return out;
  } catch {
    return {};
  }
}

function useCollapsed(): [Record<string, boolean>, (id: string, value: boolean) => void] {
  const [state, setState] = useState(readCollapsed);
  const set = (id: string, value: boolean) =>
    setState((prev) => {
      const next = { ...prev, [id]: value };
      try {
        localStorage.setItem(COLLAPSE_KEY, JSON.stringify(next));
      } catch {
        /* storage full or blocked: keep it in memory */
      }
      return next;
    });
  return [state, set];
}

function actionTarget(thread: PluginSidebarThread): PluginThreadActionTarget {
  const env = thread.environment;
  return {
    id: thread.id,
    projectId: thread.projectId,
    parentThreadId: thread.parentThreadId,
    parentNotifications: thread.parentNotifications,
    archivedAt: thread.archivedAt,
    pinnedAt: thread.pinnedAt,
    sectionId: thread.sectionId,
    isUnread: thread.isUnread,
    status: thread.status,
    environment: env && env.id ? { id: env.id, path: env.path } : null,
  };
}

function ThreadRow({
  thread,
  active,
  now,
  onNavigate,
  menu,
}: {
  thread: PluginSidebarThread;
  active: boolean;
  now: number;
  onNavigate: () => void;
  menu: readonly PluginThreadActionsInlineItem[];
}) {
  const split = experimental_useSidebarThreadSplit(thread.id);
  const rowStatus = useSidebarThreadRowStatus(thread.id);
  const target = useMemo(() => actionTarget(thread), [thread]);
  return (
    <ThreadActionsContextMenu thread={target} inline={menu}>
      <a
        {...split.splitProps}
        className="tl-row"
        href={thread.href}
        aria-current={active ? "page" : undefined}
        aria-label={thread.indicatorLabel ? `${thread.displayTitle}, ${thread.indicatorLabel}` : thread.displayTitle}
        data-unread={thread.isUnread ? "true" : "false"}
        data-child={thread.parentThreadId ? "true" : "false"}
        title={thread.displayTitle}
        onClick={() => onNavigate()}
      >
        <span className="tl-glyph">
          <ThreadStatusGlyph indicator={thread.indicator} rowStatus={rowStatus} size="compact" />
        </span>
        <span className="tl-title">
          <ThreadTitle threadId={thread.id} />
        </span>
        <span className="tl-time">{relativeTime(thread.updatedAt, now)}</span>
      </a>
    </ThreadActionsContextMenu>
  );
}

type MarkActions = ReturnType<typeof useBoardMarkActions>;

/** Park / Done entries for a row's right-click menu, written to the Focus Board. */
function markMenu(
  threadId: string,
  marks: BoardMarks & { canPark: boolean },
  actions: MarkActions,
): PluginThreadActionsInlineItem[] {
  const parked = marks.parked.has(threadId);
  const done = marks.done.has(threadId);
  const items: PluginThreadActionsInlineItem[] = [
    {
      key: "thread-lanes/park",
      group: ACTION_GROUPS.state,
      action: {
        label: parked ? "Unpark" : "Park",
        icon: parked ? "ArchiveRestore" : "ParkingSquare",
        run: async () => { await actions.setParked(threadId, !parked); },
      },
    },
    {
      key: "thread-lanes/done",
      group: ACTION_GROUPS.state,
      action: {
        label: done ? "Mark not done" : "Mark done",
        icon: done ? "Undo2" : "CircleCheck",
        run: async () => { await actions.setDone(threadId, !done); },
      },
    },
  ];
  return marks.canPark ? items : items.slice(1);
}

function Lane({
  lane,
  threads,
  open,
  onToggle,
  activeThreadId,
  now,
  onNavigate,
  marks,
  actions,
}: {
  lane: LaneDef;
  threads: readonly PluginSidebarThread[];
  open: boolean;
  onToggle: () => void;
  activeThreadId: string | null;
  now: number;
  onNavigate: () => void;
  marks: BoardMarks & { canPark: boolean };
  actions: MarkActions;
}) {
  return (
    <section aria-label={lane.label}>
      <button type="button" className="tl-lane-head" aria-expanded={open} onClick={onToggle}>
        <span className="tl-chev" data-open={open ? "true" : "false"}>▾</span>
        {lane.label}
        <span className="tl-count">{threads.length}</span>
      </button>
      {open &&
        threads.map((t) => (
          <ThreadRow
            key={t.id}
            thread={t}
            active={t.id === activeThreadId}
            now={now}
            onNavigate={onNavigate}
            menu={markMenu(t.id, marks, actions)}
          />
        ))}
    </section>
  );
}

function LanesList({ activeThreadId, onNavigate }: PluginThreadListProps) {
  const { status, threads } = experimental_useSidebarThreads();
  const now = useNow(30_000);
  const [collapsed, setCollapsed] = useCollapsed();
  const marks = useBoardMarks();
  const actions = useBoardMarkActions();
  const lanes = useMemo(() => buildLanes(threads, now, marks), [threads, now, marks]);

  if (status === "loading") return <div className="tl-empty">Loading threads…</div>;
  if (status === "error") return <div className="tl-empty">Couldn't load threads.</div>;

  return (
    <div className="tl-root">
      <style>{CSS}</style>
      {LANES.map((lane) => {
        const list = lanes.get(lane.id) ?? [];
        if (list.length === 0) return null;
        // The open thread's lane always shows, so the selection never hides.
        const holdsActive = activeThreadId !== null && list.some((t) => t.id === activeThreadId);
        const isCollapsed = collapsed[lane.id] ?? lane.collapsedByDefault;
        return (
          <Lane
            key={lane.id}
            lane={lane}
            threads={list}
            open={!isCollapsed || holdsActive}
            onToggle={() => setCollapsed(lane.id, !isCollapsed)}
            activeThreadId={activeThreadId}
            now={now}
            onNavigate={onNavigate}
            marks={marks}
            actions={actions}
          />
        );
      })}
    </div>
  );
}

export default definePluginApp((app) => {
  app.slots.experimental_threadList({
    id: "lanes",
    title: "Lanes",
    description: "Threads grouped like the Focus Board: Needs you, Unread, Working, by age, then Parked and Done.",
    component: LanesList,
  });
});
