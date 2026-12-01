import assert from "node:assert/strict";
import { test } from "node:test";
import { buildLanes, laneOf } from "./lanes.ts";

const NOW = 1_800_000_000_000;
const H = 3_600_000;
const base = {
  status: "idle", activity: { workflows: 0, backgroundAgents: 0, backgroundCommands: 0, planMode: 0, goals: 0 },
  hasPendingInteraction: false, indicator: "none", queuedWork: "none", isUnread: false, isPinned: false,
  updatedAt: NOW, isHidden: false, isArchived: false,
} as const;
const t = (o: object) => ({ ...base, ...o }) as any;

test("state lanes outrank age", () => {
  assert.equal(laneOf(t({ hasPendingInteraction: true, status: "active" }), NOW), "attention");
  assert.equal(laneOf(t({ status: "active", isUnread: true }), NOW), "working");
  assert.equal(laneOf(t({ activity: { ...base.activity, backgroundAgents: 1 } }), NOW), "working");
  assert.equal(laneOf(t({ isUnread: true, updatedAt: NOW - 30 * 24 * H }), NOW), "unread");
  assert.equal(laneOf(t({ indicator: "unread-error" }), NOW), "attention");
  assert.equal(laneOf(t({ isPinned: true, status: "active" }), NOW), "pinned");
});

test("idle threads bucket by age", () => {
  assert.equal(laneOf(t({ updatedAt: NOW - 0.5 * H }), NOW), "recent");
  assert.equal(laneOf(t({ updatedAt: NOW - 5 * H }), NOW), "today");
  assert.equal(laneOf(t({ updatedAt: NOW - 3 * 24 * H }), NOW), "earlier");
  assert.equal(laneOf(t({ updatedAt: NOW - 90 * 24 * H }), NOW), "earlier");
});

test("buildLanes drops hidden/archived and sorts newest first", () => {
  const lanes = buildLanes(
    [t({ id: "a", updatedAt: NOW - 2 * H }), t({ id: "b", updatedAt: NOW - 3 * H }),
     t({ id: "c", isHidden: true }), t({ id: "d", isArchived: true }), t({ id: "e", updatedAt: NOW - 1.5 * H })],
    NOW,
  );
  assert.deepEqual(lanes.get("today")!.map((x: any) => x.id), ["e", "a", "b"]);
  assert.equal(lanes.get("recent")!.length, 0);
});

test("parked and done hold idle threads but not live ones", () => {
  const marks = { done: new Set(["d", "w"]), parked: new Set(["p", "u"]) };
  assert.equal(laneOf(t({ id: "p", updatedAt: NOW - 5 * H }), NOW, marks), "parked");
  assert.equal(laneOf(t({ id: "u", isUnread: true }), NOW, marks), "parked");
  assert.equal(laneOf(t({ id: "d" }), NOW, marks), "done");
  assert.equal(laneOf(t({ id: "w", status: "active" }), NOW, marks), "working");
  assert.equal(laneOf(t({ id: "p", hasPendingInteraction: true }), NOW, marks), "attention");
  assert.equal(laneOf(t({ id: "d", isPinned: true }), NOW, marks), "pinned");
});
