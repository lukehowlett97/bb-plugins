import { useEffect, useRef, useState } from "react";
import {
  experimental_Icon as Icon,
  experimental_ThreadActionsContextMenu as ThreadActionsContextMenu,
  experimental_useSidebarThreadSplit,
  useSettings,
  type PluginSidebarThread,
  type PluginThreadActionsInlineItem,
} from "@get-bb/plugin-sdk/app";
import { Compass, GmailLogo, LaneIcon, SlackLogo } from "./icons.tsx";
import { relativeTime } from "./lanes.ts";
import { SLACK_LIMIT, type Inboxes, type Notice } from "./inboxes.ts";
import type { Sidebar } from "./workstreams.ts";

type Panel = "chief" | "slack" | "gmail";
const interval = 5 * 60_000;

function useInboxes() {
  const enabled = useSettings().values?.inboxPreviews === true;
  const [data, setData] = useState<Inboxes | null>(null);
  useEffect(() => {
    if (!enabled) {
      setData(null);
      return;
    }
    const abort = new AbortController();
    let loading = false;
    let next = 0;
    const update = async () => {
      if (document.visibilityState === "hidden" || loading || Date.now() < next) return;
      loading = true;
      next = Date.now() + interval;
      try {
        const response = await fetch("/api/v1/plugins/thread-lanes/http/inboxes", {
          method: "POST", headers: { "Content-Type": "application/json" }, body: "{}",
          cache: "no-store", redirect: "error", signal: abort.signal,
        });
        if (!response.ok) throw Error("Inboxes unavailable");
        const snapshot: Inboxes | null = await response.json();
        if (!abort.signal.aborted) setData(snapshot);
      } catch {
        if (!abort.signal.aborted) setData(null);
      } finally { loading = false; }
    };
    void update();
    const timer = setInterval(update, 30_000);
    document.addEventListener("visibilitychange", update);
    return () => {
      abort.abort();
      clearInterval(timer);
      document.removeEventListener("visibilitychange", update);
    };
  }, [enabled]);
  return enabled ? data : null;
}

function Inbox({ source, data, now, seen, mark }: {
  source: "slack" | "gmail"; data: Inboxes; now: number; seen: number; mark: () => void;
}) {
  const slack = source === "slack";
  const items = slack ? data.slack : data.gmail?.items;
  const [expanded, setExpanded] = useState("");
  return (
    <div className="tl-updates">
      <div className="tl-caption">
        <span title={"Checked " + new Date(data.at).toLocaleTimeString()}>
          {slack ? "DMs and mentions · last 24h" : "Unread inbox · latest 6"}
        </span>
        {slack && !!items?.some(item => item.at > seen) &&
          <button type="button" onClick={mark}>Mark seen here</button>}
      </div>
      {!items ? <p>Preview unavailable. Check your {slack ? "Slack" : "Gmail"} connection in Codex.</p> :
        !items.length ? <p>{slack ? "No recent messages." : "No unread mail."}</p> :
        items.map((item: Notice) => (
          <div className="tl-message" key={item.url}>
            <button type="button" className="tl-preview" aria-expanded={expanded === item.url}
              onClick={() => setExpanded(expanded === item.url ? "" : item.url)}>
              <span className="tl-dot" data-new={!slack || item.at > seen} />
              <strong className="tl-title">{item.source}</strong>
              <span className="tl-time">{!!item.at && relativeTime(item.at, now)}</span>
              <span className="tl-subject">{item.title}</span>
            </button>
            {expanded === item.url && <div className="tl-detail">
              {item.preview && <p>{item.preview}</p>}
              <a href={item.url} target="_blank" rel="noopener noreferrer">Open in {slack ? "Slack" : "Gmail"} ↗</a>
            </div>}
          </div>
        ))}
    </div>
  );
}

function readSeen(key: string) {
  try {
    const value = Number(localStorage.getItem(key));
    return value > 0 && value <= Date.now() ? value : 0;
  } catch { return 0; }
}

export function Chief({ thread, now, active, onNavigate, onDecision, decisions, menu }: {
  thread: PluginSidebarThread; now: number; active: boolean;
  onNavigate: () => void; onDecision: () => void;
  decisions: Sidebar["decisions"]; menu: PluginThreadActionsInlineItem[];
}) {
  const [panel, setPanel] = useState<Panel | null>(null);
  const card = useRef<HTMLElement>(null);
  const split = experimental_useSidebarThreadSplit(thread.id);
  const data = useInboxes();
  const seenKey = "thread-lanes:slack-seen:" + thread.id;
  const [seen, setSeen] = useState(() => readSeen(seenKey));
  const count = decisions.length;
  const slack = data?.slack;
  const newCount = slack?.filter(item => item.at > seen).length;
  const toggle = (name: Panel) => setPanel(panel === name ? null : name);
  const mark = () => {
    const latest = slack?.[0]?.at;
    if (!latest) return;
    setSeen(latest);
    try { localStorage.setItem(seenKey, String(latest)); } catch { /* This tab only. */ }
  };
  const age = relativeTime(thread.updatedAt, now);
  return (
    <section className="tl-chief" ref={card} aria-label="Pinned Chief of Staff" onKeyDown={event => {
      if (event.key !== "Escape" || !panel) return;
      event.stopPropagation();
      card.current?.querySelector<HTMLButtonElement>('.tl-sources button[aria-expanded="true"]')?.focus();
      setPanel(null);
    }}>
      <div className="tl-sources" data-inboxes={!!data}>
        <div className="tl-chief-main" data-current={active} data-open={panel === "chief"}>
          <ThreadActionsContextMenu thread={thread} inline={menu}>
            <a {...split.splitProps} href={thread.href} onClick={onNavigate}
              data-sidebar-thread-id={thread.id} data-sidebar-thread-shortcut-target=""
              aria-label="Chief of Staff" aria-current={active ? "page" : undefined}
              title={thread.indicatorLabel || "Open Chief of Staff"} className="tl-chief-link">
              <span className="tl-compass" data-unread={thread.isUnread}><Compass /></span>
              <span className="tl-chief-title">Chief of Staff <Icon name="Pin" className="tl-icon" aria-hidden /></span>
            </a>
          </ThreadActionsContextMenu>
          <button type="button" className="tl-decisions" data-many={count >= 10} aria-label={"Decisions waiting · " + count}
            aria-expanded={panel === "chief"} onClick={() => toggle("chief")}>
            <strong data-clear={!count}>{count ? count + (count === 1 ? " decision" : " decisions") : "All clear"}</strong>
            <span className="tl-age"> · {age}{age !== "now" && <span className="tl-ago"> ago</span>}</span>
            <Icon name="ChevronRight" className="tl-icon tl-chev" aria-hidden />
          </button>
        </div>
        {data && <>
          <button className="tl-inbox" type="button" onClick={() => toggle("slack")}
            title="New DMs and mentions here in the last 24 hours. Independent of Slack read state."
            aria-expanded={panel === "slack"}>
            <span><SlackLogo />{newCount === undefined ? "–" : newCount === SLACK_LIMIT ? newCount + "+" : newCount}</span>Slack
          </button>
          <button className="tl-inbox" type="button" onClick={() => toggle("gmail")}
            title={data.gmail ? data.gmail.count + " unread inbox messages" : "Gmail unavailable"}
            aria-expanded={panel === "gmail"}>
            <span><GmailLogo />{data.gmail ? data.gmail.count > 99 ? "99+" : data.gmail.count : "–"}</span>Gmail
          </button>
        </>}
      </div>
      {panel === "chief" && <div className="tl-updates">
        {!count && <p>No threads need your input.</p>}
        {decisions.map(({ thread: target, group }) => (
          <a className="tl-decision" key={target.id} href={target.href} onClick={() => { setPanel(null); onDecision(); }}>
            <LaneIcon name="MessageCircleWarning" />
            <span><small>{group ?? "Needs you"}</small><span className="tl-title">{target.displayTitle}</span></span>
            <Icon name="ArrowRight" className="tl-icon" aria-hidden />
          </a>
        ))}
      </div>}
      {panel && panel !== "chief" && data &&
        <Inbox key={panel} source={panel} data={data} now={now} seen={seen} mark={mark} />}
    </section>
  );
}
