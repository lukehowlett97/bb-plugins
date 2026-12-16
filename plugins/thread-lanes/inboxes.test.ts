import assert from "node:assert/strict";
import { test } from "node:test";
import type { BbPluginApi } from "@get-bb/plugin-sdk";
import { registerInboxes } from "./server.ts";
import { gmailNotices, slackNotices } from "./inboxes.ts";

test("Gmail uses the unread inbox count, bounds previews and omits full messages", () => {
  const labels = { labels: [{ id: "INBOX", messagesUnread: 14 }] };
  const email = {
    from_: '"Lee" <lee@example.org>', subject: "Test", snippet: "hello ".repeat(80),
    body: "private", is_read: false, labels: ["INBOX", "UNREAD"], email_ts: "2026-01-01T01:00:00Z",
    display_url: "https://mail.google.com/mail/u/0/#inbox/123",
  };
  const inbox = gmailNotices(labels, { emails: [email, { ...email, is_read: true }, { ...email, labels: [] }] });
  assert.equal(inbox?.count, 14);
  assert.equal(inbox?.items?.length, 1);
  assert.deepEqual(inbox?.items?.[0], {
    source: "Lee", title: "Test", preview: email.snippet.slice(0, 300),
    at: Date.parse(email.email_ts), url: email.display_url,
  });
  assert.equal(gmailNotices(labels, { emails: [{ ...email, display_url: "https://mail.google.com.invalid/mail/a" }] })?.items, null);
  assert.equal(gmailNotices(null, {}), null);
  assert.deepEqual(gmailNotices({ labels: [{ id: "INBOX", messagesUnread: 0 }] }, null), { count: 0, items: [] });
});

test("Slack validates permalinks and timestamps, deduplicates and distinguishes empty from unavailable", () => {
  const url = "https://example.slack.com/archives/D01/p1700000000123456";
  const block = [
    "### Result 1 of 1", "From: Lee (ID: U01)", "Channel: Private (ID: D01)",
    "Message_ts: 1700000000.123456", "Permalink: [link](" + url + "?thread_ts=1)",
    "Text:", "> First", "> Second", "---", "",
  ].join("\n");
  assert.deepEqual(slackNotices({ results: block + block }), [{
    source: "Lee · DM", at: 1700000000123, title: "First Second", preview: "", url,
  }]);
  assert.equal(slackNotices({ results: block.replace(".com/", ".com.invalid/") }), null);
  assert.equal(slackNotices({ results: block.replace("D01/p", "C01/p") }), null);
  assert.equal(slackNotices({ results: "Service unavailable" }), null);
  assert.deepEqual(slackNotices({ results: "# Search Results for: \n\nNo results found.\n" }), []);
});

test("only opted-in owners can read, concurrent calls share a fetch and disabling drops an in-flight result", async t => {
  let enabled = false;
  let caller = "owner";
  let reset!: () => void;
  let request!: () => Promise<{ data: unknown; status: number }>;
  const registerReset = (fn: () => void) => { reset = fn; };
  const bb = {
    onDispose: registerReset,
    settings: { define: () => ({ get: async () => ({ inboxPreviews: enabled }), onChange: registerReset }) },
    http: {
      experimental_caller: () => ({ kind: caller }),
      route(method: string, path: string, handler: (context: object) => ReturnType<typeof request>) {
        assert.equal(method, "POST");
        assert.equal(path, "/inboxes");
        request = () => handler({
          json: (data: unknown, status = 200) => ({ data, status }),
          header: (name: string, value: string) => assert.deepEqual([name, value], ["Cache-Control", "private, no-store"]),
        });
      },
    },
  };
  const empty = { at: 1, slack: [], gmail: null };
  let complete!: () => void;
  const read = t.mock.fn(async (signal: AbortSignal) => {
    await new Promise<void>(resolve => { complete = resolve; });
    return empty;
  });
  registerInboxes(bb as unknown as BbPluginApi, read);
  t.after(() => reset());
  assert.deepEqual(await request(), { data: null, status: 200 });
  enabled = true;
  for (caller of ["machine", "other"]) assert.deepEqual(await request(), { data: null, status: 403 });
  assert.equal(read.mock.callCount(), 0);
  caller = "owner";
  const a = request(), b = request();
  await Promise.resolve();
  assert.equal(read.mock.callCount(), 1);
  complete();
  assert.deepEqual((await a).data, empty);
  assert.deepEqual((await b).data, empty);
  assert.deepEqual((await request()).data, empty);
  assert.equal(read.mock.callCount(), 1);
  reset();
  const stale = request();
  await Promise.resolve();
  enabled = false;
  reset();
  assert.ok(read.mock.calls[1].arguments[0].aborted);
  complete();
  assert.equal((await stale).data, null);
});
