// bb-plugin-run-in-terminal — a Run button on shell code blocks in replies.
//
// Claims the bash / sh / shell / zsh fences and draws bb's own code block
// (Original) with one extra button in its header. Clicking it:
// 1. picks a terminal for this thread: the terminal tab that's selected in the
//    side panel, else the running terminal you typed in most recently, else a
//    new one;
// 2. shows it in the side panel (opening the panel if needed);
// 3. types the block's commands into it, followed by Enter.
// Nothing runs until you click.
import { useState } from "react";
import type { CSSProperties } from "react";
import {
  definePluginApp,
  experimental_Icon as Icon,
  experimental_useAppPanel,
  experimental_usePanelTabs,
  useBbNavigate,
  useSdk,
} from "@get-bb/plugin-sdk/app";
import type { ExperimentalCodeFenceRendererProps } from "@get-bb/plugin-sdk/app";

const LANGUAGES = ["bash", "sh", "shell", "zsh"] as const;

type Phase = "idle" | "running" | "sent" | "failed";

function toBase64(text: string): string {
  const bytes = new TextEncoder().encode(text);
  let binary = "";
  for (const byte of bytes) binary += String.fromCharCode(byte);
  return btoa(binary);
}

/** The commands to type: drop a leading "$ " prompt, keep one trailing newline. */
function commandsFrom(code: string): string {
  const lines = code
    .replace(/\r\n/g, "\n")
    .split("\n")
    .map((line) => line.replace(/^\$ /, ""));
  while (lines.length > 0 && lines[lines.length - 1].trim() === "") lines.pop();
  return lines.join("\n") + "\n";
}

const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

function RunInTerminalBlock({ code, status, message, Original }: ExperimentalCodeFenceRendererProps) {
  const sdk = useSdk();
  const navigate = useBbNavigate();
  const panel = experimental_useAppPanel();
  const panelTabs = experimental_usePanelTabs();
  const [phase, setPhase] = useState<Phase>("idle");
  const [error, setError] = useState<string | null>(null);

  const ready = status !== "streaming" && code.trim() !== "";

  async function run() {
    if (phase === "running") return;
    setPhase("running");
    setError(null);
    try {
      const threadId = message.threadId;
      const terminalTabs = panelTabs.tabs.filter(
        (tab): tab is typeof tab & { detail: { kind: "terminal"; terminalId: string } } =>
          tab.detail.kind === "terminal",
      );
      const tabFor = (terminalId: string) =>
        terminalTabs.find((tab) => tab.detail.terminalId === terminalId) ?? null;

      const { sessions } = await sdk.terminals.list({ scope: { kind: "thread", threadId } });
      const live = sessions.filter((s) => s.status === "running" || s.status === "starting");
      const isLive = (id: string) => live.some((s) => s.id === id);

      // 1. The terminal tab that's selected right now.
      let terminalId: string | null = null;
      const selected = terminalTabs.find((tab) => tab.key === panelTabs.selectedKey);
      if (selected && isLive(selected.detail.terminalId)) terminalId = selected.detail.terminalId;

      // 2. The live terminal used most recently (open tabs win ties).
      if (!terminalId && live.length > 0) {
        const recency = (s: (typeof live)[number]) => Math.max(s.lastUserInputAt ?? 0, s.createdAt);
        const ranked = [...live].sort(
          (a, b) =>
            Number(tabFor(b.id) !== null) - Number(tabFor(a.id) !== null) || recency(b) - recency(a),
        );
        terminalId = ranked[0].id;
      }

      // 3. A new one.
      let created = false;
      if (!terminalId) {
        const session = await sdk.terminals.create({
          scope: { kind: "thread", threadId },
          cols: 120,
          rows: 32,
        });
        terminalId = session.id;
        created = true;
      }

      // Show it in the side panel.
      const tab = tabFor(terminalId);
      const shown = tab ? panel.selectTab(tab.key) : await navigate.experimental_openTerminal({ terminalId });
      if (!shown) await navigate.experimental_openTerminal({ terminalId });

      // A new shell needs a moment before it reads input.
      if (created) {
        for (let i = 0; i < 30; i++) {
          const session = await sdk.terminals.get({ terminalId });
          if (session.status === "running") break;
          if (session.status === "exited" || session.status === "disconnected") {
            throw new Error("the new terminal closed before it started");
          }
          await sleep(100);
        }
        await sleep(250);
      }

      await sdk.terminals.input({ terminalId, dataBase64: toBase64(commandsFrom(code)) });
      setPhase("sent");
      setTimeout(() => setPhase((p) => (p === "sent" ? "idle" : p)), 2000);
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
      setPhase("failed");
    }
  }

  const label =
    phase === "running" ? "Running…" : phase === "sent" ? "Sent" : phase === "failed" ? "Failed" : "Run";
  const icon = phase === "sent" ? "Check" : phase === "failed" ? "AlertTriangle" : "Play";

  return (
    <div style={wrapStyle}>
      <Original />
      {ready && (
        <button
          type="button"
          onClick={() => void run()}
          disabled={phase === "running"}
          title={error ? `Couldn't run: ${error}` : "Run in the terminal (last used, or a new one)"}
          aria-label="Run in terminal"
          style={{
            ...buttonStyle,
            color: phase === "failed" ? "var(--destructive, #e5484d)" : buttonStyle.color,
          }}
        >
          <Icon name={icon} aria-hidden style={{ width: 12, height: 12 }} />
          {label}
        </button>
      )}
    </div>
  );
}

const wrapStyle: CSSProperties = { position: "relative" };

// Sits in the code block's header, left of bb's wrap and copy buttons.
const buttonStyle: CSSProperties = {
  position: "absolute",
  top: 5,
  right: 64,
  display: "inline-flex",
  alignItems: "center",
  gap: 4,
  height: 22,
  padding: "0 8px",
  border: "1px solid var(--border)",
  borderRadius: 6,
  background: "var(--card, transparent)",
  color: "var(--muted-foreground)",
  font: "inherit",
  fontSize: 11,
  lineHeight: 1,
  cursor: "pointer",
  zIndex: 1,
};

export default definePluginApp((app) => {
  app.slots.experimental_codeFenceRenderer({
    id: "run-in-terminal",
    languages: LANGUAGES,
    component: RunInTerminalBlock,
  });
});
