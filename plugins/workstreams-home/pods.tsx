import { useCallback, useEffect, useRef, useState } from "react";
import { experimental_Icon as Icon, UrlLink, useRpc } from "@get-bb/plugin-sdk/app";
import type { Inbox, Pod } from "./pod-inbox";
import { age } from "./home";
import type { rpcContract } from "./server";

const boards = [
  { id: "predict", name: "Predict", icon: "ChartColumn" },
  { id: "outcomes", name: "Outcomes", icon: "Target" },
  { id: "tools", name: "Tools", icon: "Settings" },
  { id: "ops", name: "Ops", icon: "Layers" },
] as const;

function notebook(id: Pod) {
  return "https://" + id + "-support.measureprotocol.com/notebook/";
}

function boardLink(id: Pod) {
  return notebook(id) + (id === "ops" ? "" : "board/");
}

function Updated({ date }: { date?: string }) {
  if (!date) return null;
  const time = new Date(date);
  const label = age(time.getTime(), Date.now());
  return <time dateTime={date} title={time.toLocaleString()}>
    {/^\d+[mhd]$/.test(label) ? label + " ago" : label}
  </time>;
}

function useInboxes() {
  const rpc = useRpc<typeof rpcContract>();
  const [inboxes, setInboxes] = useState<Inbox[]>();
  const [busy, setBusy] = useState(false);
  const loading = useRef(false);
  const load = useCallback(async (refresh = false) => {
    if (loading.current) return;
    loading.current = true;
    setBusy(true);
    try {
      setInboxes(await rpc.call("pods", { refresh }));
    } catch {
      setInboxes([]);
    } finally {
      loading.current = false;
      setBusy(false);
    }
  }, [rpc]);

  useEffect(() => {
    const check = () => { if (!document.hidden) void load(); };
    check();
    window.addEventListener("focus", check);
    const timer = window.setInterval(check, 5 * 60_000);
    return () => {
      window.removeEventListener("focus", check);
      window.clearInterval(timer);
    };
  }, [load]);

  return { inboxes, busy, refresh: () => load(true) };
}

export function Pods() {
  const { inboxes, busy, refresh } = useInboxes();
  const [selected, setSelected] = useState<Pod | null>(null);
  const board = boards.find(b => b.id === selected);
  const inbox = inboxes?.find(i => i.pod === selected);
  const backButton = useRef<HTMLButtonElement>(null);
  const triggers = useRef(new Map<Pod, HTMLButtonElement>());

  function back() {
    setSelected(null);
    if (selected) requestAnimationFrame(() => triggers.current.get(selected)?.focus());
  }

  return (
    <section className="wh-panel wh-pods" aria-label="Support pods"
      onKeyDown={event => {
        if (event.key === "Escape" && selected) { event.stopPropagation(); back(); }
      }}>
      <div className="wh-head">
        {board ? (
          <>
            <button type="button" className="wh-icon" ref={backButton} aria-label="Back to support pods" onClick={back}>
              <Icon name="ArrowLeft" />
            </button>
            <h3>{board.name}</h3>
            <UrlLink className="wh-eng" href={boardLink(board.id)}>
              {board.id === "ops" ? "Notebook" : "Board"} <Icon name="ArrowUpRight" />
            </UrlLink>
          </>
        ) : (
          <>
            <h3>Support pods</h3>
            <UrlLink href="https://eng-support.measureprotocol.com/notebook/pods/" className="wh-eng" title="Engineering pods overview">
              Engineering <Icon name="ArrowUpRight" />
            </UrlLink>
          </>
        )}
        <button type="button" className="wh-icon" aria-label="Refresh pod tickets" title="Refresh pod tickets"
          onClick={refresh} disabled={busy}>
          <Icon name="RotateCcw" />
        </button>
      </div>
      {board ? (
        <div className="wh-list" aria-label="Recent open tickets">
          {inbox?.tickets.length ? inbox.tickets.map(t => (
            <UrlLink key={t.id} className="wh-ticket" title={t.title}
              href={notebook(board.id) + "n/" + encodeURIComponent(t.id)}>
              <span>{t.title}</span><Updated date={t.updated_at} /><Icon name="ArrowUpRight" />
            </UrlLink>
          )) : <p className="wh-empty">{inbox?.total === 0 ? "No open tickets." : "Ticket previews unavailable."}</p>}
        </div>
      ) : (
        <div className="wh-list" aria-busy={busy}>
          {boards.map(({ id, name, icon }) => {
            const pod = inboxes?.find(i => i.pod === id);
            const latest = pod?.tickets[0];
            const label = "Recent tickets in " + name;
            return (
              <div className="wh-pod" key={id}>
                <UrlLink className="wh-board" href={boardLink(id)}
                  title={"Open " + name + (id === "ops" ? " notebook" : " board")}>
                  <span data-pod={id}><Icon name={icon} /></span>{name}<Icon name="ArrowUpRight" />
                </UrlLink>
                {latest ? (
                  <button type="button" className="wh-latest" aria-label={label}
                    title={latest.title} ref={el => { if (el) triggers.current.set(id, el); else triggers.current.delete(id); }}
                    onClick={() => { setSelected(id); requestAnimationFrame(() => backButton.current?.focus()); }}>
                    Latest <Updated date={latest.updated_at} /><Icon name="ChevronRight" />
                  </button>
                ) : <span className="wh-missing" title="Open the pod directly or retry with Refresh">
                  {!inboxes ? "…" : pod?.total === 0 ? "All clear" : "Unavailable"}
                </span>}
              </div>
            );
          })}
        </div>
      )}
    </section>
  );
}
