import type { BbPluginApi } from "@get-bb/plugin-sdk";
import { readConnectedApps } from "./connector.ts";
import type { Inboxes } from "./inboxes.ts";

const FRESH_MS = 5 * 60_000;

export default function plugin(bb: BbPluginApi) {
  registerInboxes(bb, readConnectedApps);
}

export function registerInboxes(bb: BbPluginApi, read: typeof readConnectedApps) {
  const settings = bb.settings.define({
    inboxPreviews: {
      type: "boolean", default: false,
      label: "Show private Slack and Gmail previews using this server’s connected Codex apps",
    },
  });
  let current: Promise<Inboxes> | undefined;
  let controller: AbortController | undefined;
  let expiry: ReturnType<typeof setTimeout> | undefined;
  function clear() {
    clearTimeout(expiry);
    controller?.abort();
    current = undefined;
  }
  bb.onDispose(clear);
  settings.onChange(clear);
  // Only BB owner sessions can request previews. The request cannot
  // supply a connector, query or path.
  bb.http.route("POST", "/inboxes", async c => {
    c.header("Cache-Control", "private, no-store");
    if (bb.http.experimental_caller(c).kind !== "owner") return c.json(null, 403);
    if (!(await settings.get()).inboxPreviews) return c.json(null);
    if (!current) {
      controller = new AbortController();
      current = read(controller.signal)
        .catch(() => ({ at: Date.now(), slack: null, gmail: null }));
      expiry = setTimeout(clear, FRESH_MS);
    }
    const started = current;
    const data = await started;
    return c.json(current === started ? data : null);
  });
}
