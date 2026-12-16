// Thread Lanes groups the live sidebar by activity, then Focus Board workstream.
// It registers an `experimental_threadList` replacement. Pick it (or bb's own
// list) under Settings → Appearance → Sidebar.
import { useEffect, useLayoutEffect, useMemo, useState, type ReactNode, type SyntheticEvent } from "react";
import {
  definePluginApp,
  experimental_Icon as Icon,
  experimental_THREAD_ACTION_GROUPS as ACTION_GROUPS,
  experimental_ThreadActionsContextMenu as ThreadActionsContextMenu,
  experimental_ThreadStatusGlyph as ThreadStatusGlyph,
  experimental_useSidebarThreadSplit,
  experimental_useSidebarThreads,
  ThreadTitle,
  useSidebarThreadRowStatus,
  type PluginSidebarThread,
  type PluginThreadActionsInlineItem,
  type PluginThreadListProps,
} from "@get-bb/plugin-sdk/app";
import { useBoardGroups, useBoardMarkActions, useBoardMarks } from "./board-marks.ts";
import { relativeTime } from "./lanes.ts";
import { buildSidebar, type LaneRows, type ThreadBranch } from "./workstreams.ts";
import { styles } from "./styles.ts";

const COLLAPSE_KEY = "thread-lanes:collapsed";

// BB's icon set varies by release. Draw the lane and fold glyphs that
// otherwise resolve to the host's generic bolt on 0.52.
const paths: Record<string, string> = {
  Activity: "M3 12h4l3-8 4 16 3-8h4",
  MessageCircleWarning: "M21 11a9 9 0 0 1-13 8l-5 2 1.6-5.1A9 9 0 1 1 21 11ZM12 7v5m0 3v.1",
  History: "M4 11a8 8 0 1 1 2 7M4 5v6h6M12 8v5l3 2",
  List: "M4 6h16M4 12h16M4 18h10",
  Branch: "M6 8v8m0-3c7 0 12 0 12-5M3 5a3 3 0 1 0 6 0 3 3 0 1 0-6 0M3 19a3 3 0 1 0 6 0 3 3 0 1 0-6 0M15 5a3 3 0 1 0 6 0 3 3 0 1 0-6 0",
  ParkingSquare: "M5 3h14q2 0 2 2v14q0 2-2 2H5q-2 0-2-2V5q0-2 2-2ZM10 17V7h3a3 3 0 0 1 0 6h-3",
  ChevronsUpDown: "m6 9 6-6 6 6M6 15l6 6 6-6",
  ChevronsDownUp: "m6 3 6 6 6-6M6 21l6-6 6 6",
};

function LaneIcon({ name }: { name: string }) {
  return paths[name] ? (
    <svg className="tl-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor"
      strokeLinecap="round" strokeLinejoin="round" strokeWidth="1.9" aria-hidden>
      <path d={paths[name]} />
    </svg>
  ) : <Icon name={name} className="tl-icon" aria-hidden />;
}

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

function pathToThread(roots: ThreadBranch[], active: string): string[] | undefined {
  for (const branch of roots) {
    if (!branch.contextOnly && branch.thread.id === active) return [];
    if (!branch.children.length) continue;
    const path = pathToThread(branch.children, active);
    if (path) return [branch.key, ...path];
  }
}

// Filtered views start open. Navigating to a thread temporarily reveals its
// path, but an explicit click can fold it again, including the active lane.
function useFolds(lanes: LaneRows[], active: string | null, scope: string, term: string) {
  const [saved, setSaved] = useState(readCollapsed);
  const [temporary, setTemporary] = useState<Record<string, boolean>>({});
  const [revealed, setRevealed] = useState<string[]>([]);
  const filtered = !!(scope || term);
  const containsActive = (t: PluginSidebarThread) => t.id === active;
  const current = lanes.find((row) => row.threads.some(containsActive));
  const group = current?.workstreams.find((group) => group.threads.some(containsActive));
  const ancestors = current && active ? pathToThread(group?.roots ?? current.roots, active) ?? [] : [];
  const path = current ? [current.lane.id, ...(group ? [group.key] : []), ...ancestors] : [];
  // Polling rebuilds the tree. Re-open only on navigation or a real path change.
  const pathKey = JSON.stringify(path);

  useLayoutEffect(() => setTemporary({}), [scope, term]);
  useLayoutEffect(() => {
    setRevealed(path);
  }, [active, pathKey]);

  function open(key: string, defaultClosed = false) {
    if (revealed.includes(key)) return true;
    return filtered ? !temporary[key] : !(saved[key] ?? defaultClosed);
  }
  function fold(keys: string[], closed: boolean) {
    const changes = Object.fromEntries(keys.map((key) => [key, closed]));
    setRevealed((previous) => previous.filter((key) => !keys.includes(key)));
    if (filtered) {
      setTemporary({ ...temporary, ...changes });
      return;
    }
    const next = { ...saved, ...changes };
    setSaved(next);
    try {
      localStorage.setItem(COLLAPSE_KEY, JSON.stringify(next));
    } catch {
      // Storage can be disabled. The window still remembers the choice.
    }
  }
  const expand = lanes.every(({ lane }) => !open(lane.id, lane.collapsedByDefault));
  function toggleAll() {
    const keys: string[] = [];
    function includeBranches(roots: ThreadBranch[]) {
      for (const branch of roots) {
        if (!branch.children.length) continue;
        keys.push(branch.key);
        includeBranches(branch.children);
      }
    }
    for (const { lane, workstreams, roots } of lanes) {
      keys.push(lane.id);
      if (!expand) continue;
      includeBranches(roots);
      for (const group of workstreams) {
        keys.push(group.key);
        includeBranches(group.roots);
      }
    }
    fold(keys, !expand);
  }
  return { open, fold, expand, toggleAll, ancestors };
}

type Marks = ReturnType<typeof useBoardMarks>;
type MarkActions = ReturnType<typeof useMarkActions>;

// A lane move unmounts the original control. Keep keyboard users on the
// same thread, or offer Undo when the destination lane is collapsed.
function useMarkActions(marks: Marks) {
  const actions = useBoardMarkActions(marks);
  const [focus, setFocus] = useState<{ list: Element; control: HTMLElement; threadId: string } | null>(null);
  useLayoutEffect(() => {
    // The mutation can resolve before React re-enables the new checkbox.
    if (!focus || actions.pending.has(focus.threadId)) return;
    setFocus(null);
    const { list, control, threadId } = focus;
    if (!list.isConnected || (document.activeElement !== document.body && document.activeElement !== control)) return;
    const targets = list.querySelectorAll<HTMLInputElement | HTMLButtonElement>(".tl-check input, .tl-notice button");
    Array.from(targets).find((target) => target.value === threadId)?.focus();
  }, [focus, actions.pending]);
  async function activate(event: SyntheticEvent<HTMLElement>, threadId: string, save: () => Promise<void>) {
    const { currentTarget: control, nativeEvent } = event;
    // Keyboard-generated clicks have detail 0. Never scroll a pointer user to Done.
    const keyboard = "detail" in nativeEvent ? nativeEvent.detail === 0 : control.matches(":focus-visible");
    const list = keyboard && control === document.activeElement ? control.closest(".tl-root") : null;
    await save();
    if (list) setFocus({ list, control, threadId });
  }
  return { ...actions, activate };
}

function ThreadRow({
  thread,
  active,
  now,
  onNavigate,
  marks,
  actions,
  children,
}: {
  thread: PluginSidebarThread;
  active: boolean;
  now: number;
  onNavigate: () => void;
  marks: Marks;
  actions: MarkActions;
  children?: ReactNode;
}) {
  const split = experimental_useSidebarThreadSplit(thread.id);
  const rowStatus = useSidebarThreadRowStatus(thread.id);
  const done = marks.done.has(thread.id);
  const label = done ? "Mark not done" : "Mark done";
  const time = <span className="tl-time">{relativeTime(thread.updatedAt, now)}</span>;
  return (
    <ThreadActionsContextMenu thread={thread} inline={markMenu(thread, marks, actions)}>
      <div className="tl-row" data-done={done}>
        <a
          {...split.splitProps}
          className="tl-link"
          href={thread.href}
          aria-current={active ? "page" : undefined}
          aria-label={thread.indicatorLabel ? `${thread.displayTitle}, ${thread.indicatorLabel}` : thread.displayTitle}
          data-sidebar-thread-id={thread.id}
          data-sidebar-thread-shortcut-target=""
          data-unread={thread.isUnread}
          title={thread.displayTitle}
          onClick={onNavigate}
        >
          <span className="tl-glyph">
            <ThreadStatusGlyph indicator={thread.indicator} rowStatus={rowStatus} size="compact" />
          </span>
          <span className="tl-title">
            <ThreadTitle threadId={thread.id} />
          </span>
          {!children && time}
        </a>
        {children && <>{children}{time}</>}
        {marks.canDone && (
          <label className="tl-check" title={label}>
            <input
              type="checkbox"
              value={thread.id}
              aria-label={`${label} · ${thread.displayTitle}`}
              checked={done}
              disabled={actions.pending.has(thread.id)}
              onChange={(event) => void actions.activate(event, thread.id, () => actions.toggleDone(thread.id))}
            />
            <svg viewBox="0 0 14 14" aria-hidden="true">
              <path d="m2.4 7.2 3 3 6-6.5" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" />
            </svg>
          </label>
        )}
      </div>
    </ThreadActionsContextMenu>
  );
}

function doneAction(id: string, marks: Marks, actions: ReturnType<typeof useBoardMarkActions>) {
  if (!marks.canDone) return null;
  const done = marks.done.has(id);
  return {
    label: done ? "Mark not done" : "Mark done",
    icon: done ? "RotateCcw" : "CircleCheck",
    disabled: actions.pending.has(id),
    run: () => actions.toggleDone(id),
  };
}

/** Park / Done entries for a row's right-click menu, written to the Focus Board. */
function markMenu(
  thread: PluginSidebarThread,
  marks: Marks,
  actions: MarkActions,
): PluginThreadActionsInlineItem[] {
  const parked = marks.parked.has(thread.id);
  const items: PluginThreadActionsInlineItem[] = [];
  if (actions.pending.has(thread.id)) return items;
  if (marks.canPark) {
    items.push({
      key: "thread-lanes/park",
      group: ACTION_GROUPS.state,
      action: {
        label: parked ? "Unpark" : "Park",
        icon: parked ? "ArchiveRestore" : "ParkingSquare",
        run: () => actions.toggleParked(thread.id),
      },
    });
  }
  const action = doneAction(thread.id, marks, actions);
  if (action) {
    items.push({
      key: "thread-lanes/done",
      group: ACTION_GROUPS.state,
      action,
    });
  }
  return items;
}

function Heading({ label, icon, count, expanded, selected, toggle }: {
  label: string;
  icon?: string;
  count: number;
  expanded: boolean;
  selected: boolean;
  toggle: () => void;
}) {
  return (
    <button type="button" className="tl-head" aria-expanded={expanded} data-current={selected} onClick={toggle}>
      <Icon name="ChevronRight" className="tl-icon tl-chev" aria-hidden />
      {icon && <LaneIcon name={icon} />}
      <span className="tl-title" title={label}>{label}</span>
      {(icon || count > 1 || !expanded) && <span className="tl-count">{count}</span>}
    </button>
  );
}

function Lane({
  row: { lane, threads, workstreams, roots }, folds, activeThreadId, ...props
}: {
  row: LaneRows;
  folds: ReturnType<typeof useFolds>;
  activeThreadId: string | null;
  now: number;
  onNavigate: () => void;
  marks: Marks;
  actions: MarkActions;
}) {
  const active = (t: PluginSidebarThread) => t.id === activeThreadId;
  function renderBranch({ key, thread, contextOnly, children }: ThreadBranch): ReactNode {
    const count = children.length;
    const expanded = folds.open(key);
    const label = `${count} child ${count === 1 ? "thread" : "threads"} of ${thread.displayTitle}`;
    const toggle = count > 0 && (
      <button type="button" className={contextOnly ? "tl-source" : "tl-branch-toggle"}
        title={label} aria-label={label} aria-expanded={expanded} data-current={folds.ancestors.includes(key)}
        onClick={() => folds.fold([key], expanded)}>
        {contextOnly && <><LaneIcon name="Branch" /><span className="tl-title">From {thread.displayTitle}</span></>}
        <span className="tl-count">{count}</span>
        <Icon name="ChevronRight" className="tl-icon tl-chev" aria-hidden />
      </button>
    );
    return (
      <div className="tl-node" key={key}>
        {contextOnly ? toggle : (
          <ThreadRow thread={thread} active={active(thread)} {...props}>{toggle}</ThreadRow>
        )}
        {expanded && count > 0 && (
          <div className="tl-children" role="group" aria-label={label}>
            {children.map(renderBranch)}
          </div>
        )}
      </div>
    );
  }
  const rows = (list: ThreadBranch[]) => <div className="tl-rows">{list.map(renderBranch)}</div>;
  const expanded = folds.open(lane.id, lane.collapsedByDefault);
  return (
    <section className="tl-lane" data-lane={lane.id} aria-label={lane.label}>
      <Heading label={lane.label} icon={lane.icon} count={threads.length} expanded={expanded}
        selected={threads.some(active)} toggle={() => folds.fold([lane.id], expanded)} />
      {expanded && (workstreams.length === 0 ? rows(roots) : workstreams.map((group) => {
        const open = folds.open(group.key);
        return (
          <div className="tl-stream" key={group.key} role="group" aria-label={group.name}>
            <Heading label={group.name} count={group.threads.length} expanded={open}
              selected={group.threads.some(active)} toggle={() => folds.fold([group.key], open)} />
            {open && rows(group.roots)}
          </div>
        );
      }))}
    </section>
  );
}

function UndoNotice({ actions, title }: { actions: MarkActions; title?: string }) {
  const { change, setLast } = actions;
  const [focused, setFocused] = useState(false);
  useEffect(() => {
    if (!change || focused) return;
    const timer = setTimeout(() => setLast(null), 8000);
    return () => clearTimeout(timer);
  }, [change, focused, setLast]);
  if (!change) return null;
  return (
    <div className="tl-notice" role="status">
      <span className="tl-title" title={title}>
        {change.done ? "Marked done" : "Done cleared"}{title && ` · ${title}`}
      </span>
      <button
        type="button"
        value={change.id}
        disabled={actions.pending.has(change.id)}
        onClick={(event) => void actions.activate(event, change.id, actions.undo)}
        onFocus={() => setFocused(true)}
        onBlur={() => setFocused(false)}
      >
        Undo
      </button>
    </div>
  );
}

function LanesList({ activeThreadId, onNavigate }: PluginThreadListProps) {
  const { status, threads } = experimental_useSidebarThreads();
  const now = useNow(30_000);
  const groups = useBoardGroups();
  const marks = useBoardMarks();
  const actions = useMarkActions(marks);
  const [filter, setFilter] = useState("");
  const [search, setSearch] = useState<string | null>(null);
  const term = search?.trim() ?? "";
  const { lanes, options, scope, total } = useMemo(
    () => buildSidebar(threads, now, marks, groups, filter, term),
    [threads, now, marks, groups, filter, term],
  );
  const folds = useFolds(lanes, activeThreadId, scope, term);
  const foldLabel = folds.expand ? "Expand all" : "Collapse all";
  // Forget a deleted or newly empty group instead of silently reapplying it later.
  useEffect(() => { if (filter !== scope) setFilter(scope); }, [filter, scope]);

  if (status === "loading") return <div className="tl-empty">Loading threads…</div>;
  if (status === "error") return <div className="tl-empty">Couldn't load threads.</div>;

  return (
    <div className="tl-root">
      <style>{styles}</style>
      <div className="tl-toolbar">
        <div className="tl-top">
          <strong>Threads</strong>
          <button type="button" title="Search threads" aria-label="Search threads" aria-expanded={search !== null}
            onClick={() => setSearch(search === null ? "" : null)}>
            <Icon name="Search" className="tl-icon" aria-hidden />
          </button>
          <button type="button" title={foldLabel} aria-label={foldLabel} disabled={!total} onClick={folds.toggleAll}>
            <LaneIcon name={folds.expand ? "ChevronsUpDown" : "ChevronsDownUp"} />
          </button>
        </div>
        {search !== null && (
          <input autoFocus className="tl-search" type="search" value={search}
            placeholder="Find a thread or workstream" aria-label="Find a thread or workstream"
            onChange={(e) => setSearch(e.currentTarget.value)}
            onKeyDown={(e) => {
              if (e.key === "Escape") {
                e.preventDefault();
                e.stopPropagation();
                setSearch(null);
              }
            }} />
        )}
        {options.length > 0 && (
          <label className="tl-scope" data-filtered={!!scope}>
            <Icon name="Layers" className="tl-icon" aria-hidden />
            <span className="tl-title">{options.find(([key]) => key === scope)?.[1] ?? "All workstreams"}</span>
            <span className="tl-count">{total}</span>
            <Icon name="ChevronDown" className="tl-icon" aria-hidden />
            <select aria-label="Filter by workstream" value={scope} onChange={(e) => setFilter(e.currentTarget.value)}>
              <option value="">All workstreams</option>
              {options.map(([key, name]) => <option key={key} value={key}>{name}</option>)}
            </select>
          </label>
        )}
      </div>
      {lanes.map((row) => (
        <Lane key={row.lane.id} row={row} folds={folds} activeThreadId={activeThreadId}
          now={now} onNavigate={onNavigate} marks={marks} actions={actions} />
      ))}
      {!total && <div className="tl-empty">
        {scope || term ? <>No matching threads. <button type="button" onClick={() => {
          setFilter(""); setSearch(null);
        }}>Show all threads</button></> : "No threads"}
      </div>}
      {actions.change && <UndoNotice actions={actions}
        title={threads.find((t) => t.id === actions.change?.id)?.displayTitle} />}
    </div>
  );
}

export default definePluginApp((app) => {
  app.slots.experimental_threadAction({
    id: "done",
    title: "Mark done",
    icon: "CircleCheck",
    group: ACTION_GROUPS.state,
    placement: "header",
    useData() {
      const marks = useBoardMarks();
      return { marks, actions: useBoardMarkActions(marks) };
    },
    item({ thread, data }) {
      if (thread.isHidden || thread.archivedAt != null) return null;
      return doneAction(thread.id, data.marks, data.actions);
    },
  });
  app.slots.experimental_threadList({
    id: "lanes",
    title: "Lanes",
    description: "Threads grouped by activity, with collapsible workstreams, child threads and search.",
    component: LanesList,
  });
});
