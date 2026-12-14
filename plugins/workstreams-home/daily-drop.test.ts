import assert from "node:assert/strict";
import { test } from "node:test";
import { briefingDate, createDailyDrop, londonDay } from "./daily-drop.ts";

const clock = () => new Date("2026-07-15T23:15:00Z"); // Thursday the 16th in London
const signal = new AbortController().signal;
const thread = {
  id: "morning", createdAt: +clock(), status: "idle" as const,
  title: "Thursday | 16-07-26", titleFallback: "/new-day", originPluginId: null,
};

type Host = Parameters<typeof createDailyDrop>[0];

function host(list: Host["threads"]["list"] = async () => []) {
  const starts: Parameters<Host["threads"]["spawn"]>[0][] = [];
  return {
    starts,
    projects: { list: async () => [{ kind: "standard", id: "repo" }, { kind: "personal", id: "me" }] },
    threads: { list, spawn: async (input) => { starts.push(input); return { id: "started" }; } },
  } satisfies Host & { starts: typeof starts };
}

test("Daily Drop uses the briefing date in London, including the summer midnight boundary", () => {
  assert.equal(londonDay(clock()), "2026-07-16");
  assert.equal(londonDay(new Date("2026-12-14T23:59:00Z")), "2026-12-14");
  const doc = '<div data-date="2026-02-01"></div><div class="page" id="top" data-date="2026-07-16">';
  assert.equal(briefingDate(doc), "2026-07-16");
  assert.throws(() => briefingDate('<div id="top" data-date="2026-02-31">'));
  assert.throws(() => briefingDate("Please sign in"));
});

test("today’s briefing opens immediately without touching chats", async () => {
  const api = host(async () => assert.fail("should not inspect chat history"));
  const click = createDailyDrop(api, signal, async () => "2026-07-16", clock);
  assert.deepEqual(await click("test-day"), { kind: "page", url: "https://drop.measureprotocol.com/i/test-day/" });
  assert.equal(api.starts.length, 0);
});

test("a missing or stale page starts one personal /new-day run even across concurrent clicks", async () => {
  for (const date of [null, "2026-07-15"]) {
    const api = host(async () => [{ ...thread, createdAt: +clock() - 86400000 }]);
    let published = date;
    const click = createDailyDrop(api, signal, async () => published, clock);
    const [a, b] = await Promise.all([click("test-day"), click("test-day")]);
    assert.deepEqual(a, { kind: "chat", threadId: "started" });
    assert.deepEqual(b, a);
    assert.deepEqual(api.starts, [{
      projectId: "me", environment: { type: "project-default" }, title: "Thursday | 16-07-26",
      providerId: "claude-code", prompt: "/new-day",
    }]);
    published = "2026-07-16";
    assert.equal((await click("test-day")).kind, "page");
  }
});

test("reuse a manual run awaiting plan approval or a new plugin run without a title fallback", async () => {
  for (const existing of [thread, { ...thread, status: "active" as const, titleFallback: null, originPluginId: "workstreams-home" }]) {
    const api = host(async ({offset, limit}) => offset ? [existing] : Array(limit).fill({ ...thread, titleFallback: "unrelated" }));
    const click = createDailyDrop(api, signal, async () => "2026-07-15", clock);
    assert.deepEqual(await click("test-day"), { kind: "chat", threadId: "morning" });
    assert.equal(api.starts.length, 0);
  }
});

test("invalid settings, future pages and failed Drop checks cannot start a new day", async () => {
  const api = host();
  const click = createDailyDrop(api, signal, async () => { throw new Error("private stderr"); }, clock);
  await assert.rejects(click("../other"), /Invalid/);
  assert.deepEqual(await click("test-day"), { kind: "unverified", url: "https://drop.measureprotocol.com/i/test-day/" });
  const future = createDailyDrop(api, signal, async () => "2026-07-17", clock);
  assert.equal((await future("test-day")).kind, "unverified");
  assert.equal(api.starts.length, 0);
});
