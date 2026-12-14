import { useEffect, useMemo, useRef, useState } from "react";
import {
  experimental_Icon as Icon, experimental_useRpcQuery, experimental_ThreadStatusGlyph as Glyph, experimental_useSidebarThreads,
} from "@get-bb/plugin-sdk/app";
import type { PluginRpcContract } from "@get-bb/plugin-sdk";
import { z } from "zod/mini";
import { age, chatLists, needsYou, type Filter } from "./home";

// Share bb's cached Focus Board queries with Thread Lanes when installed.
// Missing methods leave the normal bb thread list intact.
const marks = {
  done_list: { input: z.null(), output: z.looseObject({ doneIds: z.array(z.string()) }) },
  park_list: { input: z.null(), output: z.looseObject({ parkedIds: z.array(z.string()) }) },
} satisfies PluginRpcContract;

export function Chats() {
  const board = { pluginId: "focus-board", contract: marks, input: null };
  const done = experimental_useRpcQuery({ ...board, method: "done_list" }).data?.doneIds;
  const parked = experimental_useRpcQuery({ ...board, method: "park_list" }).data?.parkedIds;
  const { status, threads } = experimental_useSidebarThreads();
  const [now, setNow] = useState(Date.now);
  const [filter, setFilter] = useState<Filter>("recent");
  const [query, setQuery] = useState<string | null>(null);
  const searchButton = useRef<HTMLButtonElement>(null);
  const results = useRef<HTMLDivElement>(null);
  const lists = useMemo(() => chatLists(threads, query ?? "", new Set([...(done ?? []), ...(parked ?? [])])),
    [threads, query, done, parked]);
  const rows = query === null && filter === "recent" ? lists.recent.slice(0, 20) : lists[filter];
  useEffect(() => {
    const timer = window.setInterval(() => setNow(Date.now()), 30_000);
    return () => window.clearInterval(timer);
  }, []);

  function closeSearch() {
    setQuery(null);
    requestAnimationFrame(() => searchButton.current?.focus());
  }

  const toggle = (key: Exclude<Filter, "recent">, label: string) => (
    <button type="button" className="wh-toggle" aria-pressed={filter === key}
      onClick={() => setFilter(filter === key ? "recent" : key)}>
      {label} <span>{lists[key].length}</span>
    </button>
  );

  return (
    <section className="wh-panel wh-chats" aria-label="Recent chats">
      <div className="wh-head">
        {query === null ? (
          <>
            <h3>Recent chats</h3>
            {toggle("attention", "Needs you")}
            {toggle("unread", "Unread")}
            <button type="button" className="wh-icon" aria-label="Search chats" title="Search chats"
              ref={searchButton} onClick={() => { setFilter("recent"); setQuery(""); }}>
              <Icon name="Search" />
            </button>
          </>
        ) : (
          <>
            <Icon name="Search" />
            <input type="search" aria-label="Search chat titles" placeholder="Search chat titles…" autoFocus
              value={query} onChange={e => setQuery(e.target.value)}
              onKeyDown={e => {
                if (e.nativeEvent.isComposing) return;
                if (e.key === "Escape") { e.preventDefault(); e.stopPropagation(); closeSearch(); }
                if (e.key === "Enter" || e.key === "ArrowDown") {
                  e.preventDefault();
                  e.stopPropagation();
                  const first = results.current?.querySelector("a");
                  if (e.key === "Enter") first?.click();
                  else first?.focus();
                }
              }} />
            <button type="button" className="wh-icon" aria-label="Close search" onClick={closeSearch}>
              <Icon name="X" />
            </button>
          </>
        )}
      </div>
      <div className="wh-list" key={filter + ":" + query} ref={results}>
        {rows.length === 0 && (
          <p className="wh-empty" role="status">
            {status === "loading" ? "Loading chats…" : status === "error" ? "Couldn’t load chats."
              : query ? "No matching chats." : filter === "attention" ? "No chats need your attention."
              : filter === "unread" ? "You’re all caught up." : "Your recent chats will appear here."}
          </p>
        )}
        {rows.map(chat => (
          <a key={chat.id} href={chat.href} className="wh-chat" data-unread={chat.isUnread}
            title={[chat.displayTitle, chat.indicatorLabel].filter(Boolean).join(" · ")}>
            <span className="wh-glyph">
              {chat.indicator !== "none" ? <Glyph indicator={chat.indicator} size="compact" />
                : <Icon name={chat.isPinned ? "Pin" : "MessageSquare"} aria-hidden />}
            </span>
            <span className="wh-title">{chat.displayTitle}</span>
            {needsYou(chat) && <span className="wh-needs">Needs you</span>}
            <time dateTime={new Date(chat.updatedAt).toISOString()}>{age(chat.updatedAt, now)}</time>
          </a>
        ))}
      </div>
    </section>
  );
}
