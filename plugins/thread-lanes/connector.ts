// Codex's app server owns sign-in. Start a read-only ephemeral context, make
// only the three fixed connector calls below and exit. No prompt or agent turn.
import { spawn } from "node:child_process";
import { homedir } from "node:os";
import { createInterface } from "node:readline";
import { z } from "zod";
import { gmailNotices, slackNotices, SLACK_LIMIT, type Inboxes } from "./inboxes.ts";

const envelope = z.object({
  id: z.number(), result: z.unknown().optional(), error: z.unknown().optional(),
});
const toolReply = z.object({
  isError: z.boolean().optional(), structuredContent: z.unknown().optional(),
  content: z.array(z.object({ text: z.string().optional() })).optional(),
});

export async function readConnectedApps(signal: AbortSignal): Promise<Inboxes> {
  const cwd = homedir();
  const child = spawn("codex", ["app-server", "--stdio"], {
    cwd, stdio: ["pipe", "pipe", "ignore"], windowsHide: true,
  });
  const lines = createInterface({ input: child.stdout });
  const pending = new Map<number, (value: unknown) => void>();
  let stopped = false, sequence = 0;
  const stop = () => {
    if (stopped) return;
    stopped = true;
    for (const resolve of pending.values()) resolve(null);
    pending.clear();
    lines.close();
    child.stdin.end();
    child.kill();
  };
  child.once("error", stop);
  child.stdin.on("error", stop);
  child.stdout.on("error", stop);
  child.once("exit", stop);
  const timer = setTimeout(stop, 25_000);
  signal.addEventListener("abort", stop, { once: true });
  lines.on("line", line => {
    try {
      const msg = JSON.parse(line);
      if (msg.method) {
        // Never consent to prompts from a connector or start a tool on its behalf.
        if (msg.id != null) stop();
        return;
      }
      const reply = envelope.parse(msg);
      pending.get(reply.id)?.(reply.error ? null : reply.result);
      pending.delete(reply.id);
    } catch { stop(); }
  });
  const send = (value: unknown) => child.stdin.write(JSON.stringify(value) + "\n");
  function request(method: string, params: unknown) {
    return new Promise<unknown>(resolve => {
      if (stopped || signal.aborted) return resolve(null);
      pending.set(++sequence, resolve);
      send({ id: sequence, method, params });
    });
  }
  try {
    if (!await request("initialize", {
      clientInfo: { name: "thread-lanes", version: "0.7.0" }, capabilities: { experimentalApi: true },
    })) throw Error("Codex unavailable");
    send({ method: "initialized" });
    const { thread } = z.object({ thread: z.object({ id: z.string() }) })
      .parse(await request("thread/start", { ephemeral: true, sandbox: "read-only", cwd }));
    async function read(tool: string, args: object) {
      const reply = toolReply.safeParse(await request("mcpServer/tool/call", {
        threadId: thread.id, server: "codex_apps", tool, arguments: args,
      })).data;
      if (!reply || reply.isError) return null;
      if (reply.structuredContent != null) return reply.structuredContent;
      try { return JSON.parse(reply.content?.[0]?.text ?? ""); } catch { return null; }
    }
    const [slack, labels, mail] = await Promise.all([
      read("slack.slack_search_public_and_private", {
        filters: "to:me", content_types: "messages", after: String(Math.floor(Date.now() / 1000) - 86400),
        include_context: false, include_bots: false, sort: "timestamp", sort_dir: "desc",
        limit: SLACK_LIMIT, natural_language_query: "", response_format: "detailed",
      }),
      read("gmail.list_labels", { label_names: ["INBOX"] }),
      read("gmail.search_emails", { label_ids: ["INBOX", "UNREAD"], max_results: 6 }),
    ]);
    return { at: Date.now(), slack: slackNotices(slack), gmail: gmailNotices(labels, mail) };
  } finally {
    clearTimeout(timer);
    signal.removeEventListener("abort", stop);
    stop();
  }
}
