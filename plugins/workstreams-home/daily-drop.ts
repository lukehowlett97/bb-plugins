import { execFile } from "node:child_process";
import { homedir } from "node:os";
import { join } from "node:path";
import { promisify } from "node:util";
import type { BbPluginApi } from "@get-bb/plugin-sdk";
import { z } from "zod";

export const dailyDropRpc = {
  input: z.null(),
  output: z.discriminatedUnion("kind", [
    z.object({ kind: z.literal("page"), url: z.string() }),
    z.object({ kind: z.literal("chat"), threadId: z.string() }),
    z.object({ kind: z.literal("unverified"), url: z.string() }),
  ]),
};
type Destination = z.infer<typeof dailyDropRpc.output>;

const london = new Intl.DateTimeFormat("en-CA", { timeZone: "Europe/London", dateStyle: "short" });
const weekday = new Intl.DateTimeFormat("en-GB", { timeZone: "Europe/London", weekday: "long" });

export function londonDay(date: Date) {
  return london.format(date);
}

// The daily page is replaced at the same URL. Only its rendered date identifies
// the briefing. An upload timestamp could instead be a design change.
export function briefingDate(html: string) {
  const page = /<div\b[^>]*\bid=["']top["'][^>]*>/i.exec(html)?.[0];
  return z.iso.date().parse(page?.match(/\sdata-date=["']([^"']+)["']/i)?.[1]);
}

const run = promisify(execFile);
async function readDate(slug: string, signal: AbortSignal) {
  try {
    const { stdout } = await run(join(homedir(), ".local/bin/drop"), ["get", slug],
      { signal, timeout: 10_000, maxBuffer: 4 * 1024 * 1024, encoding: "utf8" });
    return briefingDate(stdout);
  } catch (error) {
    if (error instanceof Error && "stderr" in error && /^error: HTTP 404:/.test(String(error.stderr))) return null;
    // Avoid exposing the private page, CLI stderr or credentials through RPC.
    throw new Error("Unable to check the briefing date.");
  }
}

type SDK = BbPluginApi["sdk"];
type Chat = Pick<Awaited<ReturnType<SDK["threads"]["list"]>>[number],
  "id" | "title" | "titleFallback" | "createdAt" | "status" | "originPluginId">;
type DayHost = {
  projects: { list(input: { includePersonal: true }): Promise<{ id: string; kind: string }[]> };
  threads: {
    list(input: Parameters<SDK["threads"]["list"]>[0]): Promise<Chat[]>;
    spawn(input: Parameters<SDK["threads"]["spawn"]>[0]): Promise<{ id: string }>;
  };
};

async function newDay(host: DayHost, now: Date, signal: AbortSignal) {
  const project = (await host.projects.list({ includePersonal: true })).find(p => p.kind === "personal");
  if (!project) throw new Error("No personal project for /new-day.");
  const today = londonDay(now);
  const [year, month, day] = today.split("-");
  const title = weekday.format(now) + " | " + day + "-" + month + "-" + year.slice(-2);

  // Include manual runs. An idle briefing can be waiting for agreement on the plan.
  const limit = 200;
  for (let offset = 0; ; offset += limit) {
    const rows = await host.threads.list({ projectId: project.id, archived: false, hasParent: false, limit, offset, signal });
    const existing = rows.find(t => t.status !== "error" && londonDay(new Date(t.createdAt)) === today &&
      (/^\/new-day(?:\s|$)/.test(t.titleFallback ?? "") || (t.originPluginId === "workstreams-home" && t.title === title)));
    if (existing) return existing.id;
    if (rows.length < limit) break;
  }
  signal.throwIfAborted();
  const thread = await host.threads.spawn({
    projectId: project.id,
    environment: { type: "project-default" },
    providerId: "claude-code",
    title,
    prompt: "/new-day",
  });
  return thread.id;
}

// Share a click across windows until the check and any thread creation finish.
// Never cache the answer: the user may just have approved the plan and published.
export function createDailyDrop(host: DayHost, signal: AbortSignal, check = readDate, clock = () => new Date()) {
  let pending: Promise<Destination> | undefined;

  async function resolve(slug: string): Promise<Destination> {
    if (!/^[a-z0-9][a-z0-9_-]*$/i.test(slug)) throw new Error("Invalid Daily Drop slug.");
    const url = "https://drop.measureprotocol.com/i/" + slug + "/";
    let date;
    try {
      date = await check(slug, signal);
    } catch {
      return { kind: "unverified", url };
    }
    const now = clock();
    if (date === londonDay(now)) return { kind: "page", url };
    if (date && date > londonDay(now)) return { kind: "unverified", url };
    return { kind: "chat", threadId: await newDay(host, now, signal) };
  }

  return (slug: string) => {
    pending ??= resolve(slug).finally(() => { pending = undefined; });
    return pending;
  };
}
