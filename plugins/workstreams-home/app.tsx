import { useCallback, useEffect, useState } from "react";
import { Chats } from "./chats";
import { Pods } from "./pods";
import { NewThreadRail } from "./new-thread-rail";
import { byPriority } from "./home";
import "./app.css";
import {
  definePluginApp, experimental_Icon as Icon, experimental_usePluginId, UrlLink,
  useBbNavigate, useComposer, useRealtime, useRpc, useSettings,
} from "@get-bb/plugin-sdk/app";
import type { rpcContract, Workstream } from "./server";

type Result = { dir: string; workstreams: Workstream[]; pending: boolean; error: string | null };

function useWorkstreams() {
  const rpc = useRpc<typeof rpcContract>();
  const [data, setData] = useState<Result | null>(null);
  const [failed, setFailed] = useState<string | null>(null);
  const load = useCallback(() => {
    rpc.call("list").then(
      (r) => {
        setData(r);
        setFailed(null);
      },
      (err: unknown) => setFailed(err instanceof Error ? err.message : String(err)),
    );
  }, [rpc]);
  useEffect(() => {
    load();
    // Notes change while bb is in the background; re-read when it comes back.
    const onFocus = () => load();
    window.addEventListener("focus", onFocus);
    return () => window.removeEventListener("focus", onFocus);
  }, [load]);
  // The server says when Claude's short lines have landed.
  useRealtime("summaries", () => load());
  return { data, failed };
}

function shortDate(iso: string | null): string | null {
  if (!iso) return null;
  const d = new Date(iso + "T00:00:00");
  if (Number.isNaN(d.getTime())) return iso;
  // Whole calendar days between that date and today, both at local midnight.
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  const days = Math.round((today.getTime() - d.getTime()) / 86_400_000);
  if (days <= 0) return "today";
  if (days === 1) return "yesterday";
  if (days < 7) return `${days}d ago`;
  return d.toLocaleDateString(undefined, { day: "numeric", month: "short" });
}

function prompt(ws: Workstream): string {
  return `Pick up the "${ws.group}" workstream. Read the Now block in ${ws.path} first, then carry on from its Next line.`;
}

function usePins() {
  const key = experimental_usePluginId() + ":pins";
  const [pins, setPins] = useState<string[]>(() => {
    try {
      const saved: unknown = JSON.parse(localStorage.getItem(key) ?? "[]");
      if (Array.isArray(saved)) return saved.filter(p => typeof p === "string");
    } catch { /* Storage may be disabled. */ }
    return [];
  });
  function toggle(group: string) {
    const next = pins.includes(group) ? pins.filter(p => p !== group) : [...pins, group];
    setPins(next);
    try { localStorage.setItem(key, JSON.stringify(next)); } catch { /* Keep in memory. */ }
  }
  return { pins, toggle };
}

function Card({ ws, pinned, onPin }: { ws: Workstream; pinned: boolean; onPin: () => void }) {
  const composer = useComposer();
  const action = (pinned ? "Unpin " : "Pin ") + ws.group;
  return (
    <article className="wh-card">
      <button type="button" className="wh-resume" title={[ws.full, "Add to your draft"].filter(Boolean).join("\n\n")}
        onClick={() => {
          composer.insert(prompt(ws), { at: "end", block: true });
          composer.focus();
        }}>
        <span className="wh-card-head">
          <strong className="wh-title">{ws.group}</strong>
          <time dateTime={ws.updated ?? undefined}>{shortDate(ws.updated)}</time>
        </span>
        {ws.status && <span className="wh-status">{ws.status}</span>}
        {ws.next && <span className="wh-next">
          <Icon name="ArrowRight" aria-label="Next" />{ws.next}
        </span>}
        {ws.blocker && <span className="wh-blocker">
          <Icon name="Clock" aria-label="Waiting on" />{ws.blocker}
        </span>}
        {!ws.status && !ws.next && !ws.blocker && <span className="wh-status">Open workstream in composer</span>}
      </button>
      <button type="button" className="wh-icon wh-pin" aria-label={action} title={action} aria-pressed={pinned} onClick={onPin}>
        <Icon name="Pin" />
      </button>
    </article>
  );
}

function DailyDrop() {
  const { values } = useSettings();
  const rpc = useRpc<typeof rpcContract>();
  const navigate = useBbNavigate();
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState<{ text: string; url?: string }>();
  if (!String(values?.dailyDropSlug ?? "").trim()) return null;

  async function open() {
    setNotice(undefined);
    setBusy(true);
    try {
      const target = await rpc.call("dailyDrop");
      if (target.kind === "chat") navigate.toThread(target.threadId);
      else if (target.kind === "unverified") setNotice({ text: "Couldn’t verify today’s date.", url: target.url });
      else if (!navigate.openUrl(target.url)) setNotice({ text: "Today’s briefing is ready.", url: target.url });
    } catch {
      setNotice({ text: "Couldn’t open Daily Drop. Try again." });
    } finally {
      setBusy(false);
    }
  }

  return (
    <>
      <button type="button" className="wh-daily" title="Open today’s briefing or run /new-day"
        onClick={open} disabled={busy} aria-busy={busy}>
        <Icon name={busy ? "RotateCcw" : "Calendar"} aria-hidden />
        {busy ? "Checking…" : "Daily Drop"}
      </button>
      {notice && <span className="wh-daily-note" role="status">
        {notice.text} {notice.url && <UrlLink href={notice.url}>Open page ↗</UrlLink>}
        <button type="button" aria-label="Dismiss" className="wh-icon" onClick={() => setNotice(undefined)}><Icon name="X" /></button>
      </span>}
    </>
  );
}

function Workstreams() {
  const { data, failed } = useWorkstreams();
  const [all, setAll] = useState(false);
  const [waiting, setWaiting] = useState(false);
  const { pins, toggle } = usePins();
  const streams = data?.workstreams ?? [];
  const sorted = byPriority(streams, pins, waiting);
  const limit = Math.max(4, sorted.filter(ws => pins.includes(ws.group)).length);
  const notice = failed ?? (!data ? "Loading workstreams…" : data.error ??
    (!streams.length ? "No visible workstreams in " + data.dir : waiting && !sorted.length ? "No workstreams are waiting." : null));

  return (
    <section aria-label="Workstreams">
      <div className="wh-head wh-stream-head">
        <h3>Workstreams</h3>
        <div className="wh-filters">
          {streams.length > 0 && (
            <button type="button" className="wh-toggle" aria-pressed={waiting} onClick={() => setWaiting(!waiting)}>
              Waiting <span>{streams.filter(ws => ws.blocker).length}</span>
            </button>
          )}
          {sorted.length > limit && (
            <button type="button" className="wh-all" aria-expanded={all} onClick={() => setAll(!all)}>
              {all ? "Show less" : "Show all " + sorted.length}<Icon name={all ? "ChevronUp" : "ChevronDown"} />
            </button>
          )}
        </div>
      </div>
      {notice ? <p className="wh-empty" role="status">{notice}</p> : (
        <div className="wh-grid">
          {sorted.slice(0, all ? undefined : limit).map(ws =>
            <Card key={ws.path} ws={ws} pinned={pins.includes(ws.group)} onPin={() => toggle(ws.group)} />
          )}
        </div>
      )}
    </section>
  );
}

function Home() {
  return (
    <div className="ws-home">
      <DailyDrop />
      <div className="wh-top"><Chats /><Pods /></div>
      <Workstreams />
    </div>
  );
}

export default definePluginApp((app) => {
  app.slots.experimental_appOverlay({ id: "new-thread-rail", component: NewThreadRail });
  app.slots.homepageSection({
    id: "workstreams",
    title: "Jump back in",
    component: Home,
  });
});
