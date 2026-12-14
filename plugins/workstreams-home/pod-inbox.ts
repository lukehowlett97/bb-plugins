// Only fixed, read-only Team Kit commands run here. The CLI owns authentication.
// Never return CLI output, stderr, user-provided URLs or note bodies to bb.
import { execFile } from "node:child_process";
import { existsSync } from "node:fs";
import { homedir } from "node:os";
import { join } from "node:path";
import { promisify } from "node:util";
import { z } from "zod";

const pods = ["predict", "outcomes", "tools", "ops"] as const;
export type Pod = (typeof pods)[number];
const Ticket = z.object({
  id: z.string().regex(/^[a-zA-Z0-9_-]+$/).max(256),
  title: z.string().trim().min(1).max(512),
  updated_at: z.iso.datetime({ offset: true }).optional().catch(undefined),
});
const Inbox = z.object({
  pod: z.enum(pods),
  total: z.number().int().nonnegative().nullable(),
  tickets: z.array(Ticket).max(4),
});
export type Inbox = z.infer<typeof Inbox>;
export const podsRpc = {
  input: z.object({ refresh: z.boolean() }),
  output: z.array(Inbox),
};

const Response = z.object({
  total: z.number().int().nonnegative(),
  notes: z.array(z.unknown()),
});

export function parseInbox(pod: Pod, stdout: string): Inbox {
  const { total, notes } = Response.parse(JSON.parse(stdout));
  const tickets = notes.slice(0, 4).flatMap((note) => {
    const result = Ticket.safeParse(note);
    return result.success ? [result.data] : [];
  });
  return { pod, total, tickets };
}

const run = promisify(execFile);
async function readPod(pod: Pod, signal: AbortSignal): Promise<Inbox> {
  const name = pod + "-support";
  if (!existsSync(join(homedir(), ".measure", name + ".env")) && !process.env[pod.toUpperCase() + "_SUPPORT_API_KEY"]) {
    return { pod, total: null, tickets: [] };
  }
  const { stdout } = await run(join(homedir(), ".local/bin", name),
    ["inbox", "--open", "--tickets", "--limit", "4", "--json"],
    { signal, timeout: 5000, maxBuffer: 128 * 1024, encoding: "utf8" });
  return parseInbox(pod, stdout);
}

// Share one in-flight read across windows. Keep a failed pod distinct from an
// empty inbox, and its web link usable even when the local CLI is unavailable.
export function createPodReader(signal: AbortSignal, read = readPod) {
  let pending: Promise<Inbox[]> | undefined;
  let cached: Inbox[] = [];
  let expires = 0;
  return (refresh: boolean) => {
    if (pending) return pending;
    const started = Date.now();
    if (!refresh && started < expires) return Promise.resolve(cached);
    pending = Promise.all(pods.map(async (pod): Promise<Inbox> => {
      try {
        return await read(pod, signal);
      } catch {
        return { pod, total: null, tickets: [] };
      }
    })).then((result) => {
      cached = result;
      expires = started + 5 * 60_000;
      return result;
    }).finally(() => { pending = undefined; });
    return pending;
  };
}
