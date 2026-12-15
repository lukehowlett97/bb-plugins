import assert from "node:assert/strict";
import { test } from "node:test";
import type { PluginSidebarThread } from "@get-bb/plugin-sdk/app";
import { NO_MARKS } from "./lanes.ts";
import { buildSidebar } from "./workstreams.ts";

const now = 1_800_000_000_000;
const fixture = (id: string, age: number, extra: Partial<PluginSidebarThread> = {}) => ({
  id, displayTitle: id, updatedAt: now - age, status: "active", ...extra,
} as PluginSidebarThread);
const threads = [
  fixture("old", 50), fixture("new", 5), fixture("other", 35), fixture("loose", 70),
  fixture("pin", 45, { isPinned: true }), fixture("input", 80, { hasPendingInteraction: true }),
  fixture("read me", 25, { isUnread: true, status: "idle" }),
  fixture("hidden", 10, { isHidden: true }), fixture("archived", 5, { isArchived: true }),
];
const board = {
  groups: { a: { name: "Zulu" }, b: { name: "Alpha" }, c: { name: "Private" } },
  memberships: { new: "a", old: "a", other: "b", loose: "removed", pin: "b", hidden: "c", archived: "c" },
};

test("states come first, counts exclude hidden and archived, and workstreams follow newest activity", () => {
  const { lanes, options, total } = buildSidebar(threads, now, NO_MARKS, board, "", "");
  assert.equal(total, 7);
  assert.deepEqual(options.map((o) => o[1]), ["Alpha", "Zulu", "Ungrouped"]);
  assert.deepEqual(lanes.map((l) => l.lane.id), ["pinned", "working", "attention", "unread"]);
  assert.equal(lanes[0].workstreams.length, 0);
  assert.deepEqual(lanes[1].workstreams.map((g) => [g.name, ...g.threads.map((t) => t.id)]),
    [["Zulu", "new", "old"], ["Alpha", "other"], ["Ungrouped", "loose"]]);
  assert.equal(new Set(lanes.flatMap((l) => l.threads.map((t) => t.id))).size, total);
});

test("a finished run moves to unread and keeps its workstream once", () => {
  const finished = threads.map((t) => t.id === "new" ? fixture(t.id, 0, { status: "idle", isUnread: true }) : t);
  const { lanes } = buildSidebar(finished, now, NO_MARKS, board, "", "");
  assert.equal(lanes[1].threads.length, 3);
  assert.equal(lanes[3].threads.length, 2);
  assert.equal(lanes[3].workstreams[0].name, "Zulu");
  assert.equal(lanes.flatMap((l) => l.threads).filter((t) => t.id === "new").length, 1);
});

test("search is case insensitive, applies within a workstream and can find ungrouped or pinned threads", () => {
  const ids = (scope: string, query: string) => buildSidebar(threads, now, NO_MARKS, board, scope, query)
    .lanes.flatMap((l) => l.threads.map((t) => t.id));
  assert.deepEqual(ids("", " zULU "), ["new", "old"]);
  assert.deepEqual(ids("group:b", "PIN"), ["pin"]);
  assert.deepEqual(ids("group:b", "new"), []);
  assert.deepEqual(ids("ungrouped", ""), ["loose", "input", "read me"]);
});

test("empty or unavailable board falls back to flat lanes with no stale filter", () => {
  for (const data of [undefined, { groups: {}, memberships: {} }]) {
    const result = buildSidebar(threads, now, NO_MARKS, data, "group:a", "");
    assert.equal(result.scope, "");
    assert.equal(result.total, 7);
    assert.equal(result.lanes.flatMap((l) => l.workstreams).length, 0);
  }
});

test("a newer descendant brings the whole family up, preserving sibling order and depth", () => {
  const { lanes } = buildSidebar([
    fixture("parent", 90), fixture("older", 60, { parentThreadId: "parent" }),
    fixture("other", 20), fixture("new", 30, { parentThreadId: "parent" }),
    fixture("leaf", 5, { parentThreadId: "older" }),
  ], now, NO_MARKS, undefined, "", "");
  const roots = lanes[0].roots;
  assert.deepEqual(roots.map((b) => b.thread.id), ["parent", "other"]);
  assert.deepEqual(roots[0].children.map((b) => b.thread.id), ["older", "new"]);
  assert.equal(roots[0].children[0].children[0].thread.id, "leaf");
});

test("an outside parent supplies context per section without moving, duplicating or counting it", () => {
  const family = [
    fixture("root", 40), fixture("one", 20, { parentThreadId: "root" }),
    fixture("two", 30, { parentThreadId: "root" }), fixture("pinned", 50, { isPinned: true, parentThreadId: "root" }),
  ];
  const { lanes, total } = buildSidebar(family, now, NO_MARKS, {
    ...board, memberships: { root: "a", one: "b", two: "b", pinned: "a" },
  }, "", "");
  assert.equal(total, 4);
  const [alpha, zulu] = lanes[1].workstreams;
  assert.equal(alpha.threads.length, 2);
  assert.equal(alpha.roots.length, 1);
  assert.equal(alpha.roots[0].contextOnly, true);
  assert.equal(alpha.roots[0].thread.id, "root");
  assert.deepEqual(alpha.roots[0].children.map((b) => b.thread.id), ["one", "two"]);
  assert.equal(zulu.roots[0].contextOnly, false);
  assert.equal(zulu.roots[0].children.length, 0);
  assert.equal(lanes[0].roots[0].contextOnly, true);
  assert.notEqual(lanes[0].roots[0].key, alpha.roots[0].key);
  const search = buildSidebar(family, now, NO_MARKS, undefined, "", "two");
  assert.equal(search.total, 1);
  const [source] = search.lanes[0].roots;
  assert.equal(source.contextOnly, true);
  assert.equal(source.thread.displayTitle, "root");
  assert.deepEqual(source.children.map((child) => child.thread.id), ["two"]);
});

test("missing and private parents never leak headings and malformed loops keep each row once", () => {
  const { lanes } = buildSidebar([
    fixture("hidden", 5, { isHidden: true }), fixture("archived", 10, { isArchived: true }),
    fixture("a", 15, { parentThreadId: "hidden" }), fixture("b", 20, { parentThreadId: "archived" }),
    fixture("c", 25, { parentThreadId: "missing" }), fixture("d", 30, { parentThreadId: "d" }),
    fixture("e", 35, { parentThreadId: "f" }), fixture("f", 40, { parentThreadId: "e" }),
  ], now, NO_MARKS, undefined, "", "");
  const roots = lanes[0].roots;
  assert.deepEqual(roots.map((b) => b.thread.id), ["a", "b", "c", "d", "f"]);
  assert.deepEqual(roots.flatMap((b) => b.children.map((child) => child.thread.id)), ["e"]);
  assert.ok(roots.every((b) => !b.contextOnly));
});
