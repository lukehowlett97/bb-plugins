// Only bounded, display-ready fields cross the plugin boundary. The connector
// can also return entire emails, attachment descriptors and reply addresses.
import { z } from "zod";

export type Notice = { source: string; title: string; preview: string; at: number; url: string };
export type Inboxes = {
  at: number;
  slack: Notice[] | null;
  gmail: { count: number; items: Notice[] | null } | null;
};

const clean = (s: string, size = 140) => s.replace(/[\p{Cc}\s]+/gu, " ").trim().slice(0, size);
const sender = (s: string) => clean(s.replace(/\s*<[^<>]+>.*$/, "").replace(/^"|"$/g, "") || s, 70);

const inboxLabels = z.object({
  labels: z.array(z.object({ id: z.string(), messagesUnread: z.number().int().nonnegative().optional() })),
});
const emailSearch = z.object({
  emails: z.array(z.object({
    from_: z.string(), subject: z.string(), snippet: z.string(),
    is_read: z.boolean(), labels: z.array(z.string()), email_ts: z.string().nullish(),
    display_url: z.string().regex(/^https:\/\/mail\.google\.com\/mail\/[^\s\\]+$/),
  })).max(6),
});

export function gmailNotices(labels: unknown, results: unknown): Inboxes["gmail"] {
  const count = inboxLabels.safeParse(labels).data?.labels.find(l => l.id === "INBOX")?.messagesUnread;
  if (count === undefined) return null;
  if (!count) return { count, items: [] };
  const mail = emailSearch.safeParse(results).data;
  const items = mail?.emails.filter(m => !m.is_read && m.labels.includes("INBOX")).map(m => ({
    source: sender(m.from_), title: clean(m.subject) || "(No subject)", preview: clean(m.snippet, 300),
    at: Date.parse(m.email_ts ?? "") || 0, url: m.display_url,
  }));
  return { count, items: items?.length ? items : null };
}

export const SLACK_LIMIT = 20;
export function slackNotices(raw: unknown): Notice[] | null {
  const result = z.object({ results: z.string().max(500_000) }).safeParse(raw).data?.results;
  if (!result) return null;
  const blocks = result.split(/^### Result \d+ of \d+\s*$/m).slice(1);
  if (!blocks.length) return /No (?:messages|results|matches) found|Messages \(0 results?\)/i.test(result) ? [] : null;
  const items = new Map<string, Notice>();
  for (const block of blocks.slice(0, SLACK_LIMIT)) {
    const [header, body] = block.split(/^Text:[ \t]*/m, 2);
    const author = header.match(/^From: (.+?)\s+\(ID: [A-Z0-9]+\)/m)?.[1];
    const channel = header.match(/^Channel: (.+?) \(ID: ([A-Z0-9]+)\)/m);
    const stamp = header.match(/^Message_ts: (\d{10}\.\d{6})/m)?.[1];
    const url = header.match(/^Permalink: \[link\]\((https:\/\/[\w-]+\.slack\.com\/archives\/[A-Z0-9]+\/p\d{16})(?:\?[^)\s]*)?\)/m)?.[1];
    if (!author || !channel || !stamp || !url || body === undefined ||
      !url.endsWith("/" + channel[2] + "/p" + stamp.replace(".", ""))) return null;
    const text = clean(body.replace(/^> ?/gm, "").replace(/\n---\s*$/, ""), 400);
    const where = channel[2].startsWith("D") ? "DM" : clean(channel[1], 35);
    items.set(url, { source: sender(author) + " · " + where, title: text || "Open message",
      preview: "", at: Math.floor(Number(stamp) * 1000), url });
  }
  return [...items.values()].sort((a, b) => b.at - a.at);
}
