import assert from "node:assert/strict";
import { after, test, type TestContext } from "node:test";
import type { PluginSidebarThread, PluginThreadListProps } from "@get-bb/plugin-sdk/app";
import { loadPluginApp, renderSlot } from "@get-bb/plugin-sdk/testing/app";
import { fireEvent, waitFor, within } from "@testing-library/react";
import { JSDOM } from "jsdom";
import { createElement, Fragment } from "react";
import { focusBoardContract } from "./board-marks.ts";
import type { BoardGroups } from "./workstreams.ts";

const { window } = new JSDOM("", { url: "https://bb.test/" });
Object.assign(globalThis, { window, document: window.document, localStorage: window.localStorage });
after(() => window.close());

const app = await loadPluginApp(() => import("./app.tsx"));

// The SDK harness captures thread actions but doesn't render the host header.
// Drive the registered hooks in the same query cache as the sidebar.
function Header({ id }: { id: string }) {
  const registration = app.threadActions.find((action) => action.placement === "header")!;
  type Input = Parameters<typeof registration.item>[0];
  const target = { id, archivedAt: null, isHidden: false } as Input["thread"];
  const data = registration.useData!({ threadIds: [id], experimental_threads: [target] });
  const action = registration.item({ thread: target, data } as Input);
  return action && createElement("button", {
    disabled: action.disabled,
    onClick: () => void action.run({ requestRename: assert.fail }),
  }, action.label);
}

function sidebar(t: TestContext, options: {
  threads?: PluginSidebarThread[];
  active?: string;
  header?: string;
  title?: string;
  collapsed?: string[];
  parked?: boolean;
  missingBoard?: boolean;
  previews?: boolean;
  groups?: () => BoardGroups;
  onSave?: (id: string) => Promise<void>;
} = {}) {
  localStorage.clear();
  if (options.collapsed) {
    localStorage.setItem("thread-lanes:collapsed", JSON.stringify(Object.fromEntries(options.collapsed.map((k) => [k, true]))));
  }
  const threads = options.threads ?? ["First", "Second", "Working"].map((id) => ({
    id, displayTitle: id, href: "/threads/" + id, updatedAt: Date.now(),
    indicator: "none", status: id === "Working" ? "active" : "idle",
  } as PluginSidebarThread));
  const navigate = t.mock.fn();
  const list = app.threadLists[0];
  const slot = renderSlot<PluginThreadListProps, typeof focusBoardContract>({
    component: (props) => createElement(Fragment, null,
      options.header && createElement(Header, { id: options.header }),
      options.title && createElement(app.threadHeaderTitles[0].component, {
        threadId: options.title, projectId: "test", environment: null,
      }),
      createElement(list.component, props)),
  }, {
    activeThreadId: options.active ?? "First", activeProjectId: null, isCompactViewport: false,
    onNavigate: navigate, experimental_scrollElement: document.body,
  }, {
    settings: { inboxPreviews: options.previews ?? false },
    sidebarThreads: { threads },
    experimental_rpcContract: focusBoardContract,
    rpc: options.missingBoard ? undefined : {
      groups_list: options.groups ?? (() => ({ groups: {}, memberships: {} })),
      done_list: () => ({ doneIds: [] }),
      park_list: () => ({ parkedIds: options.parked ? ["Second"] : [] }),
      done_set: async ({ threadId, done }) => {
        await options.onSave?.(threadId);
        return { done };
      },
      park_set: ({ parked }) => ({ parked }),
    },
  });
  t.after(() => slot.lifecycle.unmount());
  const lane = (name: string) => within(slot.getByRole("region", { name }));
  const box = (id: string) => slot.findByRole("checkbox", { name: new RegExp(id + "$") });
  const writes = () => slot.inspection.rpcCalls.filter(({ method }) => method.endsWith("_set"));
  return { slot, navigate, lane, box, writes };
}

test("the header targets its own pane, shares sidebar state and restores Parked on Undo", async (t) => {
  const { slot, lane, box, navigate, writes } = sidebar(t, { header: "Second", parked: true });
  const mark = await slot.findByRole("button", { name: "Mark done" });
  fireEvent.click(mark);
  await slot.findByText("Marked done · Second");
  assert.ok(slot.getByRole("button", { name: "Mark not done" }));
  assert.equal(lane("Recent").getByRole("link").getAttribute("aria-current"), "page");
  fireEvent.click(slot.getByRole("button", { name: "Undo" }));
  await slot.findByRole("button", { name: "Mark done" });
  assert.ok(lane("Parked").getByRole("checkbox", { checked: false }));
  fireEvent.click(await box("Second"));
  fireEvent.click(await slot.findByRole("button", { name: "Mark not done" }));
  await slot.findByText("Done cleared · Second");
  assert.equal(navigate.mock.callCount(), 0);
  assert.deepEqual(writes(), [
    { method: "done_set", input: { threadId: "Second", done: true } },
    { method: "park_set", input: { threadId: "Second", parked: true } },
    { method: "done_set", input: { threadId: "Second", done: true } },
    { method: "done_set", input: { threadId: "Second", done: false } },
  ]);
});

test("the header and checkbox share a pending write and both recover on failure", async (t) => {
  let reject!: (error: Error) => void;
  const request = new Promise<void>((_, fail) => { reject = fail; });
  const { slot, box, writes } = sidebar(t, { header: "First", onSave: () => request });
  fireEvent.click(await slot.findByRole("button", { name: "Mark done" }));
  const pending = await slot.findByRole("button", { name: "Mark not done" });
  assert.ok(pending.matches(":disabled"));
  assert.ok((await box("First")).matches(":checked:disabled"));
  assert.ok((await box("Working")).matches(":enabled"));
  reject(new Error("Save refused"));
  await waitFor(() => assert.equal(slot.inspection.experimental_errorToasts.length, 1));
  assert.ok((await slot.findByRole("button", { name: "Mark done" })).matches(":enabled"));
  assert.ok((await box("First")).matches(":enabled:not(:checked)"));
  assert.equal(slot.queryByRole("button", { name: "Undo" }), null);
  assert.equal(writes().length, 1);
});

test("check without navigating, keep Done collapsed and undo", async (t) => {
  const { slot, navigate, lane, box, writes } = sidebar(t);
  const input = await box("Second");
  assert.equal(input.closest("a"), null);
  fireEvent.click(input);
  const undo = await slot.findByRole("button", { name: "Undo" });
  assert.equal(lane("Done").getByRole("button").getAttribute("aria-expanded"), "false");
  assert.equal(lane("Recent").queryByText("Second"), null);
  assert.equal(slot.getByRole("link", { name: "First" }).getAttribute("aria-current"), "page");
  fireEvent.click(undo);
  await waitFor(() => assert.equal(lane("Recent").getByRole("checkbox", { name: /Second/ }).matches(":checked"), false));
  assert.equal(navigate.mock.callCount(), 0);
  assert.deepEqual(writes(), [true, false].map((done) => ({ method: "done_set", input: { threadId: "Second", done } })));
});

test("the selected thread stays visible, and unchecking clears the mark", async (t) => {
  const { slot, lane, box, writes } = sidebar(t);
  fireEvent.click(await box("First"));
  await slot.findByText(/Marked done/);
  fireEvent.click(lane("Done").getByRole("checkbox", { checked: true }));
  await slot.findByText(/Done cleared/);
  assert.ok(lane("Recent").getByRole("checkbox", { name: /First/, checked: false }));
  assert.deepEqual(writes()[1], { method: "done_set", input: { threadId: "First", done: false } });
});

test("keyboard focus follows a move into a collapsed lane and back via Undo", async (t) => {
  const { slot, box } = sidebar(t);
  const input = await box("Second");
  input.focus();
  fireEvent.click(input);
  const undo = await slot.findByRole("button", { name: "Undo" });
  await waitFor(() => assert.ok(undo.matches(":focus")));
  fireEvent.click(undo);
  const restored = await box("Second");
  await waitFor(() => assert.ok(restored.matches(":focus:enabled")));
});

test("the context menu shares Done state and Undo restores a park", async (t) => {
  const { slot, lane, box, writes } = sidebar(t, { parked: true });
  await box("Second");
  fireEvent.contextMenu(lane("Parked").getByRole("link"));
  fireEvent.click(slot.getByRole("menuitem", { name: "Mark done" }));
  const undo = await slot.findByRole("button", { name: "Undo" });
  assert.equal(slot.queryByRole("region", { name: "Parked" }), null);
  fireEvent.click(undo);
  await slot.findByRole("region", { name: "Parked" });
  assert.ok(lane("Parked").getByRole("checkbox", { checked: false }));
  assert.deepEqual(writes()[1], { method: "park_set", input: { threadId: "Second", parked: true } });
});

test("a failed write rolls back just that row while another stays checked and working", async (t) => {
  let fail!: (error: Error) => void;
  const save = new Promise<void>((_, reject) => { fail = reject; });
  const { slot, lane, box } = sidebar(t, { onSave: (id) => id === "First" ? save : Promise.resolve() });
  fireEvent.click(await box("First"));
  await waitFor(() => assert.ok(lane("Done").getByRole("checkbox", { checked: true }).matches(":disabled")));
  fireEvent.click(await box("Working"));
  await slot.findByText(/Marked done · Working/);
  fail(new Error("Write failed"));
  await waitFor(() => assert.equal(slot.inspection.experimental_errorToasts.length, 1));
  assert.ok(lane("Working").getByRole("checkbox", { checked: true }));
  assert.ok(lane("Recent").getByRole("checkbox", { name: /First/, checked: false }));
});

test("threads still open when the Focus Board is unavailable", async (t) => {
  const { slot, navigate } = sidebar(t, { missingBoard: true, header: "First" });
  await waitFor(() => assert.equal(slot.inspection.rpcCalls.length, 3));
  assert.equal(slot.queryByRole("checkbox"), null);
  assert.equal(slot.queryByRole("button", { name: "Mark done" }), null);
  const link = slot.getByRole("link", { name: "Second" });
  link.addEventListener("click", (event) => event.preventDefault());
  fireEvent.click(link);
  assert.equal(navigate.mock.callCount(), 1);
});

function groups() {
  return {
    groups: { a: { name: "Paper" }, b: { name: "Ink" } },
    memberships: { First: "a", Working: "a", Second: "b" },
  };
}

test("each state folds its own workstream, including the current selection", async (t) => {
  const { slot, lane, writes } = sidebar(t, { groups });
  const working = await lane("Working").findByRole("button", { name: "Paper" });
  const recent = lane("Recent").getByRole("button", { name: "Paper" });
  fireEvent.click(working);
  assert.equal(working.getAttribute("aria-expanded"), "false");
  assert.equal(recent.getAttribute("aria-expanded"), "true");
  assert.equal(slot.queryByRole("link", { name: "Working" }), null);
  fireEvent.click(recent);
  assert.equal(slot.queryByRole("link", { name: "First" }), null);
  fireEvent.click(slot.getByRole("button", { name: "Collapse all" }));
  assert.equal(slot.queryByRole("link"), null);
  fireEvent.click(slot.getByRole("button", { name: "Expand all" }));
  assert.equal(slot.getAllByRole("link").length, 3);
  assert.equal(slot.getByRole("link", { name: "First" }).getAttribute("aria-current"), "page");
  assert.deepEqual(writes(), []);
});

test("a workstream filter spans lanes, hides redundant headings and restores folds", async (t) => {
  const { slot, lane } = sidebar(t, { groups });
  const select = await slot.findByRole("combobox");
  fireEvent.click(lane("Working").getByRole("button", { name: "Paper" }));
  fireEvent.change(select, { target: { value: "group:a" } });
  assert.equal(slot.queryByRole("group"), null);
  assert.equal(slot.queryByRole("link", { name: "Second" }), null);
  assert.equal(lane("Working").getByRole("link").getAttribute("data-sidebar-thread-id"), "Working");
  assert.equal(lane("Recent").getByRole("link").getAttribute("href"), "/threads/First");
  fireEvent.change(select, { target: { value: "" } });
  assert.equal(lane("Working").getByRole("button", { name: /Paper/ }).getAttribute("aria-expanded"), "false");
  assert.ok(lane("Recent").getByRole("link", { name: "Second" }));
});

test("board reassignment, rename and removal update the active filter without a remount", async (t) => {
  const board: BoardGroups = groups();
  const { slot } = sidebar(t, { groups: () => structuredClone(board) });
  const select = await slot.findByRole("combobox") as HTMLSelectElement;
  fireEvent.change(select, { target: { value: "group:a" } });
  board.groups.a.name = "Paper mill";
  board.memberships.Working = "b";
  await slot.behavior.experimental_invalidateRpc(null, "focus-board");
  await slot.findByRole("option", { name: "Paper mill" });
  assert.equal(select.value, "group:a");
  assert.equal(slot.getAllByRole("link").length, 1);
  delete board.groups.a;
  await slot.behavior.experimental_invalidateRpc(null, "focus-board");
  await waitFor(() => assert.equal(select.value, ""));
  assert.ok(slot.getByRole("option", { name: "Ungrouped" }));
  assert.equal(slot.getAllByRole("link").length, 3);
});

test("a grouped thread follows Done and Undo without losing its workstream", async (t) => {
  const { lane, box, slot } = sidebar(t, { groups });
  await slot.findByRole("combobox");
  fireEvent.click(await box("Second"));
  const undo = await slot.findByRole("button", { name: "Undo" });
  fireEvent.click(lane("Done").getByRole("button"));
  assert.ok(lane("Done").getByRole("group", { name: "Ink" }));
  fireEvent.click(undo);
  await waitFor(() => assert.ok(lane("Recent").getByRole("group", { name: "Ink" })));
});

function thread(id: string, hours: number, parentThreadId: string | null = null) {
  return {
    id, parentThreadId, displayTitle: id, href: "/threads/" + id,
    updatedAt: Date.now() - hours * 3_600_000, status: "idle", indicator: "none",
  } as PluginSidebarThread;
}

test("eight older children stay with their parent above an unrelated selected thread", async (t) => {
  const kids = Array.from({ length: 8 }, (_, i) => thread("Task " + i, 12 + i, "Automation"));
  const threads = [thread("Automation", 2), thread("Audience", 4), ...kids];
  const { slot, navigate, writes, lane } = sidebar(t, {
    threads, active: "Audience",
    groups: () => ({
      groups: { a: { name: "Setup" } },
      memberships: Object.fromEntries(threads.map(({ id }) => [id, "a"])),
    }),
  });
  await slot.findByRole("combobox");
  const rows = () => slot.getAllByRole("link").map((el) => el.dataset.sidebarThreadId);
  assert.deepEqual(rows(), ["Automation", ...kids.map((kid) => kid.id), "Audience"]);
  assert.ok(lane("Today").getByRole("button", { name: /Setup\s*10/ }));
  const fold = slot.getByRole("button", { name: "8 child threads of Automation" });
  assert.equal(fold.closest("a"), null);
  assert.ok(fold.closest(".tl-row")?.contains(slot.getByRole("link", { name: "Automation" })));
  fireEvent.click(fold);
  assert.equal(fold.getAttribute("aria-expanded"), "false");
  assert.deepEqual(rows(), ["Automation", "Audience"]);
  assert.equal(slot.getByRole("link", { name: "Audience" }).getAttribute("aria-current"), "page");
  const select = slot.getByRole("combobox");
  fireEvent.change(select, { target: { value: "group:a" } });
  assert.equal(rows().length, 10);
  fireEvent.change(select, { target: { value: "" } });
  assert.deepEqual(rows(), ["Automation", "Audience"]);
  fireEvent.click(slot.getByRole("button", { name: "Collapse all" }));
  fireEvent.click(slot.getByRole("button", { name: "Expand all" }));
  assert.equal(rows().length, 10);
  assert.equal(navigate.mock.callCount(), 0);
  assert.deepEqual(writes(), []);
});

test("a selected grandchild reveals the whole path and can be folded without losing selection", async (t) => {
  const threads = [thread("Root", 2), thread("Middle", 3, "Root"), thread("Leaf", 4, "Middle")];
  const { slot, box } = sidebar(t, {
    threads, active: "Leaf", collapsed: ["today/thread:Root", "today/thread:Middle"],
  });
  await box("Leaf");
  const parent = slot.getByRole("button", { name: "1 child thread of Root" });
  const middle = slot.getByRole("button", { name: "1 child thread of Middle" });
  fireEvent.click(middle);
  fireEvent.click(parent);
  assert.equal(parent.dataset.current, "true");
  assert.equal(slot.queryByRole("link", { name: "Leaf" }), null);
  fireEvent.click(parent);
  assert.equal(slot.getByRole("button", { name: /of Middle/ }).getAttribute("aria-expanded"), "false");
  fireEvent.click(slot.getByRole("button", { name: /of Middle/ }));
  assert.equal(slot.getByRole("link", { name: "Leaf" }).getAttribute("aria-current"), "page");
});

test("moving the parent to Done leaves a collapsible heading, Undo rejoins the tree", async (t) => {
  const threads = [thread("Parent", 2), thread("Child", 3, "Parent"), thread("Sibling", 4)];
  const { slot, box, lane } = sidebar(t, { threads, active: "Sibling" });
  fireEvent.click(await box("Parent"));
  const undo = await slot.findByRole("button", { name: "Undo" });
  const today = lane("Today");
  assert.equal(today.queryByRole("link", { name: "Parent" }), null);
  fireEvent.click(today.getByText("From Parent"));
  assert.equal(today.queryByRole("link", { name: "Child" }), null);
  fireEvent.click(today.getByText("From Parent"));
  fireEvent.click(undo);
  await today.findByRole("link", { name: "Parent" });
  assert.equal(today.queryByText("From Parent"), null);
  assert.equal(today.getAllByRole("link").length, 3);
});

test("status filters combine with workstreams, keep Chief global and clear without changing saved folds", async t => {
  const { slot, writes } = sidebar(t, {
    threads: [
      { ...thread("Chief of Staff", 1), isPinned: true },
      { ...thread("Other pin", 1), isPinned: true },
      { ...thread("Working", 0), status: "active" },
      { ...thread("Second", 0), hasPendingInteraction: true },
      thread("First", 3),
    ], groups, collapsed: ["working"],
  });
  const chief = within(slot.getByRole("region", { name: "Pinned Chief of Staff" }));
  const button = (name: string) => slot.getByRole("button", { name });
  await slot.findByRole("combobox");
  assert.equal(chief.getByRole("link").getAttribute("href"), "/threads/Chief of Staff");
  assert.ok(slot.getByRole("region", { name: "Pinned" }));
  assert.ok(button("3 threads"));
  assert.equal(slot.container.querySelectorAll(".tl-stats button").length, 8);
  assert.equal(slot.queryByRole("link", { name: "Working" }), null);
  fireEvent.click(button("Working · 1"));
  assert.ok(button("1 of 3 threads"));
  assert.ok(slot.getByRole("link", { name: "Working" }));
  fireEvent.click(slot.getByRole("button", { name: "Ink", pressed: false }));
  assert.ok(button("0 of 3 threads"));
  assert.equal(button("Working · 0").getAttribute("aria-pressed"), "true");
  assert.ok(button("Show all threads"));
  fireEvent.click(button("Working · 0"));
  assert.ok(button("1 of 3 threads"));
  fireEvent.click(slot.getByRole("button", { name: "Paper", pressed: false }));
  assert.ok(button("2 of 3 threads"));
  assert.ok(button("Needs you · 0").matches(":disabled"));
  fireEvent.click(button("Decisions waiting · 1"));
  assert.equal(chief.getByRole("link", { name: /Ink Second/ }).getAttribute("href"), "/threads/Second");
  fireEvent.keyDown(chief.getByText("Second"), { key: "Escape" });
  assert.equal(chief.queryByText("Second"), null);
  fireEvent.click(button("Clear filters"));
  assert.equal(slot.queryByRole("link", { name: "Working" }), null);
  fireEvent.click(button("3 threads"));
  assert.equal(slot.container.querySelectorAll(".tl-mini .tl-flag").length, 3);
  assert.equal(slot.container.querySelector(".tl-stats"), null);
  assert.equal(writes().length, 0);
});

test("active shortcuts expand, omit older work and keep an older selection from the picker visible", async t => {
  const { slot } = sidebar(t, {
    threads: ["A", "B", "C", "D"].map((id, i) => thread(id, i === 3 ? 48 : i)),
    groups: () => ({
      groups: { a: { name: "Alpha" }, b: { name: "Beta" }, c: { name: "Gamma" }, d: { name: "Delta" } },
      memberships: { A: "a", B: "b", C: "c", D: "d" },
    }),
  });
  const picker = await slot.findByRole("combobox");
  fireEvent.click(slot.getByRole("button", { name: "Show all active workstreams" }));
  assert.ok(slot.getByRole("button", { name: "Gamma", pressed: false }));
  assert.equal(slot.queryByRole("button", { name: "Delta", pressed: false }), null);
  fireEvent.change(picker, { target: { value: "group:d" } });
  assert.ok(slot.getByRole("button", { name: "Delta", pressed: true }));
  assert.ok(slot.getByRole("button", { name: "Earlier · 1" }));
});

test("inbox previews switch in place, store only a local Slack timestamp and leave threads alone", async t => {
  Object.defineProperty(document, "visibilityState", { value: "visible", configurable: true });
  t.after(() => { Reflect.deleteProperty(document, "visibilityState"); });
  const at = Date.now() - 30000;
  const slack = { source: "Lee · DM", title: "Ping", preview: "", at, url: "https://example.slack.com/archives/D1/p1234567890123456" };
  const email = { source: "Jo", title: "Draft", preview: "<b>plain text</b>", at, url: "https://mail.google.com/mail/u/0/#inbox/123" };
  const fetch = t.mock.method(globalThis, "fetch", async () => Response.json({
    at, slack: [slack], gmail: { count: 103, items: [email] },
  }));
  const { slot, navigate, writes } = sidebar(t, { previews: true, threads: [
    { ...thread("Chief of Staff", 0), isPinned: true }, thread("First", 0),
  ] });
  const chief = within(slot.getByRole("region", { name: "Pinned Chief of Staff" }));
  fireEvent.click(await chief.findByRole("button", { name: /1\s*Slack/ }));
  fireEvent.click(chief.getByText("Ping"));
  assert.equal(chief.getByRole("link", { name: /Open in Slack/ }).getAttribute("href"), slack.url);
  fireEvent.click(chief.getByText("Mark seen here"));
  assert.ok(chief.getByRole("button", { name: /0\s*Slack/ }));
  assert.equal(localStorage.getItem("thread-lanes:slack-seen:Chief of Staff"), String(at));
  fireEvent.click(chief.getByRole("button", { name: /99\+\s*Gmail/ }));
  assert.equal(chief.queryByText("Ping"), null);
  fireEvent.click(chief.getByText("Draft"));
  assert.ok(chief.getByText(email.preview));
  assert.equal(chief.getByRole("link", { name: /Open in Gmail/ }).getAttribute("href"), email.url);
  assert.equal(fetch.mock.callCount(), 1);
  assert.equal(navigate.mock.callCount(), 0);
  assert.equal(writes().length, 0);
  assert.ok(slot.getByRole("button", { name: "1 thread" }));
});

test("inboxes are off by default even when Chief is visible", async t => {
  Object.defineProperty(document, "visibilityState", { value: "visible", configurable: true });
  t.after(() => { Reflect.deleteProperty(document, "visibilityState"); });
  const fetch = t.mock.method(globalThis, "fetch", async () => Response.json(null));
  const { slot } = sidebar(t, { threads: [{ ...thread("Chief of Staff", 0), isPinned: true }] });
  await slot.findByRole("link", { name: "Chief of Staff" });
  assert.equal(fetch.mock.callCount(), 0);
  assert.equal(slot.container.querySelector(".tl-inbox"), null);
});

function example(id: string, fields: Partial<PluginSidebarThread> = {}): PluginSidebarThread {
  return {
    id, displayTitle: id, href: "/" + id, updatedAt: Date.now(),
    indicator: "none", status: "idle", ...fields,
  } as PluginSidebarThread;
}

test("Stacked follows its own pane and shared board marks, even when filtered out", async t => {
  const { slot, writes } = sidebar(t, {
    active: "First", title: "Second", header: "Second", parked: true,
    groups: () => ({ groups: { g: { name: "Platform" } }, memberships: { Second: "g" } }),
  });
  const title = () => slot.getByRole("button", { name: /^Switch thread/ });
  await waitFor(() => assert.match(title().textContent!, /SecondPlatformParked/));
  fireEvent.click(slot.getByRole("button", { name: /Working · 1/ }));
  assert.equal(slot.queryByRole("link", { name: "Second" }), null);
  fireEvent.click(slot.getByRole("button", { name: "Mark done" }));
  await waitFor(() => assert.match(title().textContent!, /SecondPlatformDone/));
  fireEvent.click(slot.getByRole("button", { name: "Undo" }));
  await waitFor(() => assert.match(title().textContent!, /SecondPlatformParked/));
  assert.equal(writes().length, 2);
});

test("Stacked prioritises family across groups, excludes hidden and archived rows, and uses BB navigation", async t => {
  const { slot, writes } = sidebar(t, {
    title: "Child",
    threads: [
      example("Child", { parentThreadId: "Parent", hasPendingInteraction: true }),
      example("Peer"), example("Other"), example("Parent", { updatedAt: 1 }),
      example("Hidden", { isHidden: true, parentThreadId: "Child" }),
      example("Archived", { isArchived: true }), example("Nested", { parentThreadId: "Child" }),
    ],
    groups: () => ({
      groups: { g: { name: "Platform" }, h: { name: "Research" } },
      memberships: { Child: "g", Peer: "g", Parent: "h", Hidden: "g", Other: "h" },
    }),
  });
  const trigger = await slot.findByRole("button", { name: /Child · Platform › Parent · Needs you/ });
  fireEvent.keyDown(trigger, { key: "ArrowDown" });
  const menu = within(slot.getByRole("menu", { name: "Switch thread" }));
  const items = menu.getAllByRole("menuitem");
  assert.deepEqual(items.map(el => el.querySelector(".tl-switch-text > span")?.textContent),
    ["Child", "Parent", "Nested", "Peer", "Other"]);
  assert.equal(document.activeElement, items[0]);
  fireEvent.keyDown(items[0], { key: "ArrowDown" });
  assert.equal(document.activeElement, items[1]);
  fireEvent.keyDown(items[1], { key: "Escape" });
  assert.equal(document.activeElement, trigger);
  assert.equal(slot.queryByRole("menu"), null);
  fireEvent.click(trigger);
  fireEvent.click(slot.getByRole("menuitem", { name: /Parent.*Research/ }));
  assert.equal(slot.queryByRole("menu"), null);
  assert.deepEqual(slot.inspection.navigateCalls.map(c => [c.method, "threadId" in c && c.threadId]), [["toThread", "Parent"]]);
  assert.deepEqual(writes(), []);
});

test("Stacked works without Focus Board, bounds shortcuts and dismisses outside", async t => {
  const { slot, writes } = sidebar(t, {
    title: "Live", missingBoard: true,
    threads: [example("Live", { status: "active", parentThreadId: "Secret" }),
      example("Secret", { isHidden: true }), ...Array.from({ length: 15 }, (_, i) => example("Item " + i))],
  });
  const trigger = slot.getByRole("button", { name: /Switch thread · Live · Working/ });
  assert.doesNotMatch(trigger.textContent!, /Secret|Ungrouped/);
  fireEvent.click(trigger);
  assert.equal(slot.getAllByRole("menuitem").length, 7);
  fireEvent.pointerDown(document.body);
  assert.equal(slot.queryByRole("menu"), null);
  assert.deepEqual(slot.inspection.navigateCalls, []);
  assert.deepEqual(writes(), []);
});

test("Stacked uses the host title when an archived pane has no sidebar row", async t => {
  const slot = renderSlot(app.threadHeaderTitles[0], {
    threadId: "archive", projectId: "p", environment: null,
  }, {
    sidebarThreads: { threads: [] },
    threads: {
      archive: {
        status: "ready",
        thread: { id: "archive", title: "Old title", titleFallback: null } as import("@get-bb/plugin-sdk/app").ExperimentalThread,
      },
    },
  });
  t.after(() => slot.lifecycle.unmount());
  assert.ok(slot.getByText("Old title"));
  assert.equal(slot.queryByRole("button"), null);
});

test("the header times the active turn independently of sidebar activity", async t => {
  const { slot } = sidebar(t, {
    title: "Live", threads: [example("Live", { status: "active", updatedAt: Date.now() - 3_600_000,
      experimental_statusChangedAt: Date.now() - 10_000 })],
  });
  const title = slot.getByRole("button", { name: /^Switch thread/ });
  assert.match(title.textContent!, /Working1\ds/);
});
