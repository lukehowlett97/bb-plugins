import { useCallback, useId, useLayoutEffect, useRef, useState, type KeyboardEvent } from "react";
import { createPortal } from "react-dom";
import {
  experimental_threadDisplayTitle,
  experimental_useSidebarThreads,
  experimental_useThread,
  useBbNavigate,
  type ExperimentalThreadHeaderTitleProps,
  type PluginSidebarThread as Thread,
} from "@get-bb/plugin-sdk/app";
import { useBoardGroups, useBoardMarks } from "./board-marks.ts";
import { LaneIcon } from "./icons.tsx";
import { LANES, laneOf, relativeTime, type BoardMarks } from "./lanes.ts";
import { stackedStyles } from "./stacked-styles.ts";
import { useNow } from "./use-now.ts";
import { workstreamOf, type BoardGroups } from "./workstreams.ts";

function Emblem({ name }: { name?: string }) {
  const gradient = useId();
  const hues = [214, 169, 37, 263, 17, 338];
  let hash = 0;
  for (const char of name ?? "") hash = (hash * 31 + char.charCodeAt(0)) >>> 0;
  const hue = hues[hash % hues.length];
  const saturation = name ? "85%" : "10%";
  return (
    <svg viewBox="0 0 40 40" className="tl-emblem" aria-hidden="true">
      <defs>
        <linearGradient id={gradient} x2="1" y2="1">
          <stop stopColor={`hsl(${hue} ${saturation} 82%)`} />
          <stop offset="1" stopColor={`hsl(${hue} ${saturation} 58%)`} />
        </linearGradient>
      </defs>
      <path d="M7 4.5h16a5.5 5.5 0 0 1 5.5 5.5v8a5.5 5.5 0 0 1-5.5 5.5h-8L7 29v-5.5A5.5 5.5 0 0 1 1.5 18v-8A5.5 5.5 0 0 1 7 4.5Z"
        fill={`hsl(${hue} ${saturation} 74%)`} opacity=".7" />
      <path d="M15 12.5h18a5 5 0 0 1 5 5v9a5 5 0 0 1-5 5h-1v5l-7-5H15a5 5 0 0 1-5-5v-9a5 5 0 0 1 5-5Z"
        fill={`url(#${gradient})`} stroke="white" strokeOpacity=".8" strokeWidth="1.25" />
      <path d="M24 14.8c.8 4.8 2 6.1 7.1 7.2-5.1.9-6.4 2.3-7.1 7-1-4.7-2.3-6.1-7.2-7 4.8-1.1 6.2-2.4 7.2-7.2Z" fill="white" />
    </svg>
  );
}

function laneFor(thread: Thread, now: number, marks: BoardMarks) {
  const id = laneOf(thread, now, marks);
  return LANES.find(lane => lane.id === id)!;
}

// Build shortcuts only when the menu is open. Keep family links across workstream
// boundaries, but never treat all unassigned threads as one workstream.
function shortcuts(current: Thread, threads: readonly Thread[], board?: BoardGroups) {
  const group = workstreamOf(board, current.id);
  const family: Thread[] = [], related: Thread[] = [], others: Thread[] = [];
  const newest = (a: Thread, b: Thread) => b.updatedAt - a.updatedAt;
  for (const row of threads) {
    if (row.id === current.id || row.isArchived || row.isHidden) continue;
    if (row.id === current.parentThreadId || row.parentThreadId === current.id) family.push(row);
    else if (group && board?.memberships[row.id] === group.id) related.push(row);
    else others.push(row);
  }
  family.sort((a, b) => Number(b.id === current.parentThreadId) - Number(a.id === current.parentThreadId) || newest(a, b));
  const near = [...family, ...related.sort(newest)].slice(0, 6);
  return { near, recent: others.sort(newest).slice(0, near.length ? 3 : 6) };
}

interface TitleData {
  current: Thread;
  threads: readonly Thread[];
  board?: BoardGroups;
  marks: BoardMarks;
  now: number;
}

function Switcher({ current, threads, board, marks, now, anchor, id, close }: TitleData & {
  anchor: HTMLButtonElement;
  id: string;
  close: () => void;
}) {
  const menu = useRef<HTMLDivElement>(null);
  const navigate = useBbNavigate();
  const { near, recent } = shortcuts(current, threads, board);
  const group = workstreamOf(board, current.id);

  useLayoutEffect(() => {
    const popup = menu.current!;
    const place = () => {
      const rect = anchor.getBoundingClientRect();
      const top = rect.bottom + 6;
      popup.style.top = top + "px";
      popup.style.left = Math.max(8, Math.min(rect.left, window.innerWidth - popup.offsetWidth - 8)) + "px";
      popup.style.maxHeight = `min(70dvh, calc(100dvh - ${top + 8}px))`;
    };
    place();
    popup.querySelector<HTMLElement>('[aria-current="page"]')?.focus({ preventScroll: true });
    const outside = (event: Event) => {
      const target = event.target as Node;
      if (!popup.contains(target) && !anchor.contains(target)) close();
    };
    document.addEventListener("pointerdown", outside, true);
    document.addEventListener("focusin", outside, true);
    window.addEventListener("resize", place);
    return () => {
      document.removeEventListener("pointerdown", outside, true);
      document.removeEventListener("focusin", outside, true);
      window.removeEventListener("resize", place);
    };
  }, [anchor, close]);

  function keyDown(event: KeyboardEvent<HTMLDivElement>) {
    const { key } = event;
    if (key === "Escape" || key === "Tab") {
      if (key === "Escape") event.preventDefault();
      event.stopPropagation();
      anchor.focus();
      close();
      return;
    }
    if (!["ArrowDown", "ArrowUp", "Home", "End"].includes(key)) return;
    event.preventDefault();
    event.stopPropagation();
    const items = Array.from(event.currentTarget.querySelectorAll<HTMLButtonElement>("button"));
    const index = items.indexOf(document.activeElement as HTMLButtonElement);
    const next = key === "Home" ? 0 : key === "End" ? items.length - 1 : index + (key === "ArrowDown" ? 1 : -1);
    items[(next + items.length) % items.length].focus();
  }

  function choice(thread: Thread) {
    const active = current.id === thread.id;
    const lane = laneFor(thread, now, marks);
    const stream = workstreamOf(board, thread.id);
    const relation = thread.id === current.parentThreadId ? "Parent" : thread.parentThreadId === current.id ? "Child" : "";
    const detail = [relation, stream?.id !== group?.id && (stream?.name ?? "Ungrouped")].filter(Boolean).join(" · ");
    return (
      <button key={thread.id} type="button" role="menuitem" tabIndex={-1}
        aria-current={active ? "page" : undefined} data-lane={lane.id}
        title={thread.displayTitle + " · " + lane.label}
        onClick={() => {
          close();
          anchor.focus({ preventScroll: true });
          if (!active) navigate.toThread(thread.id);
        }}>
        <LaneIcon name={lane.icon} />
        <span className="tl-switch-text">
          <span>{thread.displayTitle}</span>{detail && <small>{detail}</small>}
        </span>
        {active ? <LaneIcon name="Check" /> : <time>{relativeTime(thread.updatedAt, now)}</time>}
      </button>
    );
  }
  return createPortal(
    <div ref={menu} role="menu" id={id} aria-label="Switch thread" className="tl-switch" onKeyDown={keyDown}>
      <div className="tl-switch-label"><LaneIcon name="Layers" />{group?.name ?? "Current thread"}</div>
      {choice(current)}
      {near.map(choice)}
      {recent.length > 0 && <>
        <div className="tl-switch-label">{group ? "Other workstreams" : "Recent threads"}</div>
        {recent.map(choice)}
      </>}
    </div>, document.body,
  );
}

// Some panes, including archived threads, have no live sidebar row.
function FallbackTitle({ threadId }: { threadId: string }) {
  const { thread } = experimental_useThread(threadId);
  const title = thread ? experimental_threadDisplayTitle(thread) : "Thread";
  return <span className="block truncate" title={title}>{title}</span>;
}

// Only the timer needs a per-second update, and only in its first minute.
function RunTime({ start }: { start: number }) {
  const now = useNow(Date.now() - start < 60_000 ? 1000 : 30_000);
  const seconds = Math.max(0, Math.floor((now - start) / 1000));
  return seconds < 60 ? seconds + "s" : relativeTime(start, now);
}

function TitleButton(data: TitleData) {
  const { current, board, marks, now, threads } = data;
  const menuId = useId();
  const [anchor, setAnchor] = useState<HTMLButtonElement | null>(null);
  const close = useCallback(() => setAnchor(null), []);
  const lane = laneFor(current, now, marks);
  const group = workstreamOf(board, current.id);
  const parent = current.parentThreadId && threads.find(t =>
    t.id === current.parentThreadId && t.id !== current.id && !t.isArchived && !t.isHidden);
  const context = [group?.name ?? (board && "Ungrouped"), parent && parent.displayTitle].filter(Boolean).join(" › ");
  const running = lane.id === "working" && current.experimental_statusChangedAt > 0 && current.status === "active";
  const age = relativeTime(current.updatedAt, now);
  const label = [current.displayTitle, context, lane.label].filter(Boolean).join(" · ");
  return <>
    <style>{stackedStyles}</style>
    <button type="button" className="tl-stacked" aria-haspopup="menu" aria-expanded={!!anchor}
      aria-controls={anchor ? menuId : undefined} title={label} aria-label={"Switch thread · " + label}
      onClick={e => setAnchor(anchor ? null : e.currentTarget)}
      onKeyDown={e => {
        if (e.key !== "ArrowDown") return;
        e.preventDefault();
        e.stopPropagation();
        setAnchor(e.currentTarget);
      }}>
      <Emblem name={group?.name} />
      <span className="tl-stack-lines">
        <span className="tl-stack-title">
          <span className="tl-stack-clip">{current.displayTitle}</span>
          <LaneIcon name="ChevronDown" />
        </span>
        <span className="tl-stack-meta">
          {context && <span className="tl-stack-clip">{context}</span>}
          <span className="tl-stack-status" data-lane={lane.id}>
            <LaneIcon name={lane.icon} />{lane.label}
          </span>
          <span className="tl-stack-age">
            {running ? <RunTime key={current.experimental_statusChangedAt} start={current.experimental_statusChangedAt} /> :
              age === "now" ? age : age + " ago"}
          </span>
        </span>
      </span>
    </button>
    {anchor && <Switcher {...data} anchor={anchor} id={menuId} close={close} />}
  </>;
}

export function StackedTitle({ threadId }: ExperimentalThreadHeaderTitleProps) {
  const { threads } = experimental_useSidebarThreads();
  const board = useBoardGroups();
  const marks = useBoardMarks();
  const current = threads.find(t => t.id === threadId);
  const now = useNow(30_000);
  if (!current || current.isHidden || current.isArchived) return <FallbackTitle threadId={threadId} />;
  return <TitleButton key={threadId} current={current} threads={threads} board={board} marks={marks} now={now} />;
}
