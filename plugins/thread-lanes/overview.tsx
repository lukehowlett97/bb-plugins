import { useEffect, useRef, useState, type ReactNode } from "react";
import { experimental_Icon as Icon } from "@get-bb/plugin-sdk/app";
import { LaneIcon } from "./icons.tsx";
import { LANES, type LaneId } from "./lanes.ts";
import type { Sidebar } from "./workstreams.ts";

const states = LANES.filter(l => l.id !== "pinned");
const FOLD = "thread-lanes:summary-folded";

function Workstreams({ sidebar, choose }: { sidebar: Sidebar; choose: (key: string) => void }) {
  const { scope, options, shortcuts } = sidebar;
  const row = useRef<HTMLDivElement>(null);
  const [more, setMore] = useState(false);
  const [limit, setLimit] = useState(2);
  useEffect(() => {
    if (!row.current || typeof ResizeObserver === "undefined") return;
    const observer = new ResizeObserver(([entry]) => setLimit(entry.contentRect.width < 330 ? 1 : 2));
    observer.observe(row.current);
    return () => observer.disconnect();
  }, []);
  const names = new Map(options);
  const keys = [...shortcuts];
  if (scope && !keys.includes(scope)) keys.unshift(scope);
  const visible = more ? keys : keys.slice(0, limit);
  if (scope && !visible.includes(scope)) visible[limit - 1] = scope;
  const select = (key: string) => { choose(key); setMore(false); };
  return (
    <div className="tl-workstreams">
      <label className="tl-picker" title="Filter by any workstream">
        <LaneIcon name="Filter" />
        {shortcuts.length ? "Active workstreams" : "Workstreams"}
        <Icon name="ChevronDown" className="tl-icon" aria-hidden />
        <select aria-label="Filter by workstream" value={scope} onChange={e => select(e.currentTarget.value)}>
          <option value="">All workstreams</option>
          {options.map(([key, name]) => <option key={key} value={key}>{name}</option>)}
        </select>
      </label>
      <div className="tl-chips" ref={row} data-wrap={more}>
        {["", ...visible].map(key => (
          <button type="button" key={key} aria-pressed={key === scope} title={names.get(key) ?? "All workstreams"}
            onClick={() => select(scope === key ? "" : key)}>
            {scope === key && <LaneIcon name="Check" />}
            <span className="tl-title">{names.get(key) ?? "All"}</span>
          </button>
        ))}
        {keys.length > limit && <button className="tl-more" type="button" aria-expanded={more}
          aria-label={more ? "Show fewer workstreams" : "Show all active workstreams"} onClick={() => setMore(!more)}>
          {more ? "Less" : "+" + (keys.length - limit)}
          <Icon name={more ? "ChevronUp" : "ChevronDown"} className="tl-icon" aria-hidden />
        </button>}
      </div>
    </div>
  );
}

export function Overview({ sidebar, laneFilter, setLaneFilter, setFilter, term, clear, children }: {
  sidebar: Sidebar;
  laneFilter: LaneId | "";
  setLaneFilter: (key: LaneId | "") => void;
  setFilter: (key: string) => void;
  term: string;
  clear: () => void;
  children: ReactNode;
}) {
  const [folded, setFolded] = useState(() => {
    try { return localStorage.getItem(FOLD) === "1"; } catch { return false; }
  });
  const { lanes, scope, options, allCount } = sidebar;
  const filtered = !!(term || scope || laneFilter);
  const counts = new Map(lanes.map(row => [row.lane.id, row.threads.length]));
  const total = laneFilter ? counts.get(laneFilter) ?? 0 :
    sidebar.total - (counts.get("pinned") ?? 0);
  function toggle() {
    setFolded(!folded);
    try { localStorage.setItem(FOLD, folded ? "0" : "1"); } catch { /* Window only. */ }
  }
  const flag = (lane: typeof states[number]) => (
    <span className="tl-flag" key={lane.id} data-lane={lane.id} title={lane.label}>
      <LaneIcon name={lane.icon} />{counts.get(lane.id) ?? 0}
    </span>
  );
  return (
    <div className="tl-overview">
      <div className="tl-top">
        <button type="button" className="tl-summary" aria-expanded={!folded} onClick={toggle}>
          <LaneIcon name="Layers" />
          <span>{total}{filtered && " of " + allCount} {allCount === 1 ? "thread" : "threads"}</span>
          {folded && !filtered && <span className="tl-mini">{states.slice(0, 3).map(flag)}</span>}
          <Icon name="ChevronRight" className="tl-icon tl-chev" aria-hidden />
        </button>
        {filtered && <button type="button" className="tl-clear" aria-label="Clear filters" onClick={clear}>Clear</button>}
        {children}
      </div>
      {!folded && <>
        <div className="tl-stats">
          {states.map(lane => (
            <button type="button" key={lane.id} data-lane={lane.id}
              aria-label={lane.label + " · " + (counts.get(lane.id) ?? 0)}
              aria-pressed={lane.id === laneFilter} disabled={!counts.get(lane.id) && lane.id !== laneFilter}
              onClick={() => setLaneFilter(lane.id === laneFilter ? "" : lane.id)}>
              {flag(lane)}<span>{lane.label}</span>
            </button>
          ))}
        </div>
        {options.length > 0 && <Workstreams sidebar={sidebar} choose={setFilter} />}
      </>}
    </div>
  );
}
