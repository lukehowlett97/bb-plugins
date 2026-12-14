import assert from "node:assert/strict";
import { test } from "node:test";
import { age, byPriority, chatLists } from "./home.ts";
import { createPodReader, parseInbox, type Pod } from "./pod-inbox.ts";
import { blockerText, firstClause, parseNote } from "./server.ts";

const base = {
  id: "chat", displayTitle: "A Visit", updatedAt: 5, isArchived: false, isHidden: false, isPinned: false,
  isUnread: false, status: "idle", hasPendingInteraction: false, queuedWork: "none", indicator: "none",
  activity: { backgroundAgents: 0, backgroundCommands: 0, workflows: 0, planMode: 0 },
} as const;

test("recent chats are newest first, leaving filed chats accessible in search only", () => {
  const rows = [
    base, { ...base, id: "old", updatedAt: 1 }, { ...base, id: "new", updatedAt: 9 },
    { ...base, id: "archived", isArchived: true }, { ...base, id: "hidden", isHidden: true },
    { ...base, id: "parked", displayTitle: "A different title" },
  ];
  const filed = new Set(["chat", "parked"]);
  assert.deepEqual(chatLists(rows, "", filed).recent.map(t => t.id), ["new", "old"]);
  assert.deepEqual(chatLists(rows, " VISit ", filed).recent.map(t => t.id), ["new", "chat", "old"]);
  assert.equal(rows[0].id, "chat");
});

test("active work and failures stay visible even when filed, and have their own lanes", () => {
  const unread = { ...base, isUnread: true };
  const rows = [
    unread, { ...unread, id: "reply", hasPendingInteraction: true },
    { ...unread, id: "failed", queuedWork: "failed" as const },
    { ...unread, id: "error", indicator: "unread-error" as const },
    { ...unread, id: "active", status: "active" as const },
    { ...unread, id: "background", activity: { ...base.activity, workflows: 1 } },
    { ...unread, id: "done" },
  ];
  const lists = chatLists(rows, "", new Set(rows.slice(1).map(t => t.id)));
  assert.equal(lists.recent.length, 6);
  assert.deepEqual(lists.attention.map(t => t.id), ["reply", "failed", "error"]);
  assert.deepEqual(lists.unread, [unread]);
});

test("age never shows a future time or rounds into the next hour", () => {
  assert.equal(age(500, 0), "now");
  assert.equal(age(0, 3_599_999), "59m");
  assert.equal(age(0, 3_600_000), "1h");
  assert.equal(age(0, 86_400_000), "1d");
});

test("pins preserve recency within each group and the waiting filter still applies", () => {
  const rows = [{ group: "a", blocker: "A" }, { group: "b", blocker: null }, { group: "c", blocker: "C" }];
  assert.deepEqual(byPriority(rows, ["c", "b"], false).map(w => w.group), ["b", "c", "a"]);
  assert.deepEqual(byPriority(rows, ["c", "b"], true).map(w => w.group), ["c", "a"]);
});

test("home excludes only exact hidden group names before counting or summarising notes", () => {
  const note = '---\ngroup: "Drop"\n---\n## Now\n- **Waiting on:** Review';
  const hidden = new Set(["drop"]);
  assert.equal(parseNote(note, "drop.md")?.group, "Drop");
  assert.equal(parseNote(note, "drop.md", hidden), null);
  assert.equal(parseNote(note.replace("Drop", "Drop off"), "other.md", hidden)?.group, "Drop off");
});

test("unsummarised notes don't add placeholder or self-only blockers to Waiting", () => {
  for (const field of ["me: review the change", "Luke", "None.", "—", "N/A", null]) {
    assert.equal(blockerText(firstClause(field)), null);
  }
  assert.equal(blockerText(firstClause("Design feedback; draft ready")), "Design feedback");
});

test("pod previews preserve update times, discard private fields and reject unsafe note IDs", () => {
  const payload = {
    total: 212,
    notes: [
      { id: "safe-1", title: "Title", updated_at: "2026-12-14T15:30:00+00:00", body: "private", url: "https://other.invalid" },
      { id: "../elsewhere", title: "Bad path" },
      { id: "blank", title: " " },
      { id: "ok", title: " Another " },
      { id: "overflow", title: "Beyond the requested page" },
    ],
  };
  assert.deepEqual(parseInbox("predict", JSON.stringify(payload)), {
    pod: "predict", total: 212, tickets: [{ id: "safe-1", title: "Title", updated_at: "2026-12-14T15:30:00+00:00" }, { id: "ok", title: "Another" }],
  });
  assert.throws(() => parseInbox("ops", '{"notes":[]}'));
  assert.throws(() => parseInbox("ops", '{"notes":[],"total":-1}'));
});

test("inboxes share pending and cached reads, refresh on demand and isolate CLI failures", async () => {
  let calls = 0;
  const read = createPodReader(new AbortController().signal, async (pod: Pod) => {
    calls++;
    if (pod === "tools") throw new Error("private stderr");
    return { pod, total: 0, tickets: [] };
  });
  const first = read(false);
  assert.equal(first, read(true));
  const result = await first;
  assert.equal(calls, 4);
  assert.deepEqual(result.find(r => r.pod === "tools"), { pod: "tools", total: null, tickets: [] });
  assert.equal(result.find(r => r.pod === "ops")?.total, 0);
  assert.equal(await read(false), result);
  assert.equal(calls, 4);
  await read(true);
  assert.equal(calls, 8);
});
