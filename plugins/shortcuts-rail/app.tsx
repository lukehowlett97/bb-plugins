// bb-plugin-shortcuts-rail — puts the keyboard shortcuts worth knowing on the
// navigation rail, next to Usage.
//
// - Rail item: a `navPanel` called Shortcuts.
// - Hover card: an app overlay watches the pointer over the rail item (same
//   pattern as usage-rail) and shows a short, grouped list of shortcuts.
// - Page: clicking the item lists every binding bb has, grouped by area.
//
// Bindings come from useSdk().system.config(): the same effective table as
// `bb settings keyboard list`, with any Settings → Keyboard overrides applied
// here, so a rebind shows up on the next hover.
import { useEffect, useLayoutEffect, useRef, useState, useSyncExternalStore } from "react";
import type { CSSProperties, ReactNode } from "react";
import { definePluginApp, experimental_usePluginId, useSdk } from "@get-bb/plugin-sdk/app";

const PANEL_ID = "shortcuts";
const HOVER_STALE_MS = 20_000;
const HOVER_DELAY_MS = 150;
const CARD_WIDTH = 580;

type Sdk = ReturnType<typeof useSdk>;
type Config = Awaited<ReturnType<Sdk["system"]["config"]>>;
type Binding = Config["keybindings"][number];
type Override = Config["keybindingOverrides"][number];
type Shortcut = NonNullable<Binding["shortcut"]>;

// ---------------------------------------------------------------------------
// Store: the config, fetched on first use and again on a stale hover.

type Snapshot = { config: Config | null; error: string | null; fetchedAt: number };

let snapshot: Snapshot = { config: null, error: null, fetchedAt: 0 };
const listeners = new Set<() => void>();
let sdkRef: Sdk | null = null;
let inflight: Promise<void> | null = null;

function emit(next: Snapshot) {
  snapshot = next;
  for (const fn of listeners) fn();
}

function load(): Promise<void> {
  if (!sdkRef) return Promise.resolve();
  if (inflight) return inflight;
  inflight = sdkRef.system
    .config()
    .then(
      (config) => emit({ config, error: null, fetchedAt: Date.now() }),
      (err: unknown) =>
        emit({
          ...snapshot,
          error: err instanceof Error ? err.message : String(err),
          fetchedAt: Date.now(),
        }),
    )
    .finally(() => {
      inflight = null;
    });
  return inflight;
}

function subscribe(fn: () => void) {
  listeners.add(fn);
  if (!snapshot.config && !inflight) void load();
  return () => listeners.delete(fn);
}

function useConfig(): Snapshot {
  sdkRef = useSdk();
  return useSyncExternalStore(subscribe, () => snapshot);
}

// ---------------------------------------------------------------------------
// Resolving a command to the shortcut that applies in this window.

const IS_MAC = /Mac|iPhone|iPad/.test(navigator.platform || navigator.userAgent);
const IS_DESKTOP = /Electron/.test(navigator.userAgent);
const PLATFORM = IS_MAC ? "mac" : /Win/.test(navigator.platform) ? "windows" : "linux";

function appliesHere(binding: Binding): boolean {
  const all: readonly string[] = binding.when?.all ?? [];
  const none: readonly string[] = binding.when?.none ?? [];
  if (all.includes("macPlatform") && !IS_MAC) return false;
  if (none.includes("macPlatform") && IS_MAC) return false;
  if (binding.desktopOnly && !IS_DESKTOP) return false;
  if (all.includes("webSurface") && IS_DESKTOP) return false;
  return true;
}

/** The shortcut for `command` here, or null when it is unbound or disabled. */
function resolve(config: Config, command: string): Shortcut | null {
  const overrides = config.keybindingOverrides.filter((o: Override) => o.command === command);
  const override =
    overrides.find((o: Override) => o.platform === PLATFORM) ??
    overrides.find((o: Override) => o.platform === undefined);
  if (override) return override.shortcut;
  return config.keybindings.find((b) => b.command === command && appliesHere(b))?.shortcut ?? null;
}

// ---------------------------------------------------------------------------
// Display.

const KEY_NAMES: Record<string, string> = IS_MAC
  ? { ArrowLeft: "←", ArrowRight: "→", ArrowUp: "↑", ArrowDown: "↓", Enter: "↩", Escape: "Esc", " ": "Space" }
  : { ArrowLeft: "←", ArrowRight: "→", ArrowUp: "↑", ArrowDown: "↓", Enter: "Enter", Escape: "Esc", " ": "Space" };

function keyName(key: string): string {
  return KEY_NAMES[key] ?? (key.length === 1 ? key.toUpperCase() : key);
}

/** Modifier glyphs on macOS (⌃⌥⇧⌘), Ctrl+Alt+Shift words elsewhere. */
function modifiers(s: Shortcut): string[] {
  const cmd = s.mod || s.meta;
  if (IS_MAC) {
    return [s.control && "⌃", s.alt && "⌥", s.shift && "⇧", cmd && "⌘"].filter(Boolean) as string[];
  }
  return [(s.control || s.mod) && "Ctrl", s.alt && "Alt", s.shift && "Shift", s.meta && "Win"].filter(
    Boolean,
  ) as string[];
}

function format(s: Shortcut, keyOverride?: string): string {
  const parts = [...modifiers(s), keyOverride ?? keyName(s.key)];
  return IS_MAC ? parts.join("") : parts.join("+");
}

const kbdStyle: CSSProperties = {
  display: "inline-block",
  padding: "1px 5px",
  borderRadius: 4,
  border: "1px solid var(--border)",
  background: "var(--muted, rgba(127,127,127,.12))",
  fontFamily: "var(--font-mono, ui-monospace, monospace)",
  fontSize: 11,
  lineHeight: "16px",
  whiteSpace: "nowrap",
};

const mutedStyle: CSSProperties = { color: "var(--muted-foreground)" };

function Keys({ keys }: { keys: string[] }) {
  return (
    <span style={{ display: "inline-flex", gap: 4, alignItems: "center", flexShrink: 0 }}>
      {keys.map((k, i) => (
        <span key={k} style={{ display: "inline-flex", gap: 4, alignItems: "center" }}>
          {i > 0 && <span style={mutedStyle}>/</span>}
          <kbd style={kbdStyle}>{k}</kbd>
        </span>
      ))}
    </span>
  );
}

function Row({ label, keys, note }: { label: string; keys: string[]; note?: string }) {
  return (
    <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 10 }}>
      <span style={{ minWidth: 0 }}>
        {label}
        {note && <span style={{ ...mutedStyle, fontSize: 11 }}> · {note}</span>}
      </span>
      <Keys keys={keys} />
    </div>
  );
}

function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section style={{ display: "grid", gap: 5 }}>
      <div
        style={{
          ...mutedStyle,
          fontSize: 10.5,
          fontWeight: 600,
          letterSpacing: ".06em",
          textTransform: "uppercase",
        }}
      >
        {title}
      </div>
      {children}
    </section>
  );
}

// ---------------------------------------------------------------------------
// The curated list for the hover card. Each entry is one command, a pair shown
// as "a / b", or a range (thread.jump.1 shown as ⌘1–9).

type Entry = { label: string; commands: string[]; range?: string; note?: string };

const CURATED: { title: string; entries: Entry[] }[] = [
  {
    title: "Panels",
    entries: [
      { label: "Left sidebar", commands: ["sidebar.toggle"] },
      { label: "Right panel", commands: ["panel.toggle"] },
      { label: "Terminal in right panel", commands: ["terminal.open"] },
      { label: "New / close panel tab", commands: ["panel.newTab", "panel.close"] },
      { label: "Previous / next panel tab", commands: ["panel.previousTab", "panel.nextTab"] },
      { label: "Open a file", commands: ["file.quickOpen"] },
      { label: "Maximize split pane", commands: ["pane.maximize.toggle"], note: "in a split" },
    ],
  },
  {
    title: "Threads",
    entries: [
      { label: "New thread", commands: ["thread.new"] },
      { label: "Search threads", commands: ["thread.search"] },
      { label: "Previous / next thread", commands: ["thread.previous", "thread.next"] },
      { label: "Jump to thread", commands: ["thread.jump.1"], range: "1–9" },
      { label: "Back / forward", commands: ["history.back", "history.forward"] },
    ],
  },
  {
    title: "Composer",
    entries: [
      { label: "Focus composer", commands: ["composer.focus"] },
      { label: "Model picker", commands: ["modelPicker.toggle"] },
      { label: "Cycle model", commands: ["modelPicker.cycleModel"] },
      { label: "Cycle reasoning effort", commands: ["modelPicker.cycleReasoning"] },
    ],
  },
  {
    title: "App",
    entries: [
      { label: "Command palette", commands: ["palette.open"] },
      { label: "Open workspace in editor", commands: ["workspace.openPreferred"] },
      { label: "Settings", commands: ["settings.open"] },
    ],
  },
];

/** The hover card's columns, balanced so the card stays short and wide. */
const CARD_COLUMNS = [
  ["Panels", "App"],
  ["Threads", "Composer"],
];

function entryKeys(config: Config, entry: Entry): string[] | null {
  const keys: string[] = [];
  for (const command of entry.commands) {
    const s = resolve(config, command);
    if (!s) continue;
    keys.push(entry.range ? format(s, entry.range) : format(s));
  }
  return keys.length ? keys : null;
}

/** Enter vs Cmd+Enter on a running thread follows a General setting. */
function sendRows(config: Config) {
  const steerOnEnter = config.generalSettings.steerActiveThreadOnEnter;
  const enter = IS_MAC ? "↩" : "Enter";
  const modEnter = IS_MAC ? "⌘↩" : "Ctrl+Enter";
  return [
    { label: "Steer a running thread", keys: [steerOnEnter ? enter : modEnter] },
    { label: "Queue a follow-up", keys: [steerOnEnter ? modEnter : enter] },
  ];
}

function CuratedBody() {
  const { config, error } = useConfig();
  if (!config) {
    return <div style={mutedStyle}>{error ? `Couldn't load shortcuts: ${error}` : "Loading…"}</div>;
  }
  const section = (group: (typeof CURATED)[number]) => (
    <Section key={group.title} title={group.title}>
      {group.entries.map((entry) => {
        const keys = entryKeys(config, entry);
        return keys ? <Row key={entry.label} label={entry.label} keys={keys} note={entry.note} /> : null;
      })}
      {group.title === "Composer" &&
        sendRows(config).map((row) => <Row key={row.label} label={row.label} keys={row.keys} />)}
    </Section>
  );
  return (
    <div style={{ display: "grid", gap: 10 }}>
      <div style={{ display: "grid", gridTemplateColumns: `repeat(${CARD_COLUMNS.length}, minmax(0, 1fr))`, gap: 18 }}>
        {CARD_COLUMNS.map((titles) => (
          <div key={titles.join()} style={{ display: "grid", gap: 10, alignContent: "start" }}>
            {CURATED.filter((group) => titles.includes(group.title)).map(section)}
          </div>
        ))}
      </div>
      <div style={{ ...mutedStyle, fontSize: 11 }}>Click for every binding · change them in Settings → Keyboard</div>
    </div>
  );
}

// ---------------------------------------------------------------------------
// Hover card over the rail item (same mechanics as usage-rail).

function useHoveredItem(itemId: string): DOMRect | null {
  const [rect, setRect] = useState<DOMRect | null>(null);
  useEffect(() => {
    const selector = `[data-nav-rail-item="${CSS.escape(itemId)}"], [data-sidebar-navigation-item="${CSS.escape(itemId)}"]`;
    let anchor: Element | null = null;
    let delay: number | undefined;
    const hide = () => {
      window.clearTimeout(delay);
      anchor = null;
      setRect(null);
    };
    const onOver = (event: PointerEvent) => {
      if (event.pointerType !== "mouse") return;
      const target = event.target instanceof Element ? event.target : null;
      const next = target?.closest(selector) ?? null;
      if (next === anchor) return;
      window.clearTimeout(delay);
      anchor = next;
      setRect(null);
      if (!next) return;
      if (Date.now() - snapshot.fetchedAt > HOVER_STALE_MS) void load();
      delay = window.setTimeout(() => {
        if (next.isConnected) setRect(next.getBoundingClientRect());
      }, HOVER_DELAY_MS);
    };
    document.addEventListener("pointerover", onOver);
    document.addEventListener("pointerdown", hide, true);
    document.addEventListener("keydown", hide, true);
    window.addEventListener("blur", hide);
    return () => {
      window.clearTimeout(delay);
      document.removeEventListener("pointerover", onOver);
      document.removeEventListener("pointerdown", hide, true);
      document.removeEventListener("keydown", hide, true);
      window.removeEventListener("blur", hide);
    };
  }, [itemId]);
  return rect;
}

const cardStyle: CSSProperties = {
  position: "fixed",
  // Above bb's own tooltip for the item, which would otherwise just say "Shortcuts".
  zIndex: 2147483000,
  width: CARD_WIDTH,
  padding: "10px 12px",
  borderRadius: "calc(var(--radius, 8px) + 2px)",
  border: "1px solid var(--border)",
  background: "var(--popover)",
  color: "var(--popover-foreground)",
  boxShadow: "var(--shadow-md, 0 8px 24px rgba(0,0,0,.25))",
  fontFamily: "var(--font-sans, inherit)",
  fontSize: 12,
  lineHeight: 1.45,
  pointerEvents: "none",
};

function ShortcutsHoverCard() {
  const pluginId = experimental_usePluginId();
  const rect = useHoveredItem(`${pluginId}/${PANEL_ID}`);
  const cardRef = useRef<HTMLDivElement>(null);
  const [height, setHeight] = useState<number | null>(null);

  // Measure the rendered card, then place it: level with the rail item when
  // it fits, otherwise moved up so its bottom stays inside the window.
  // A ResizeObserver re-measures when the content changes (Loading… → list).
  useLayoutEffect(() => {
    const card = cardRef.current;
    if (!rect || !card) {
      setHeight(null);
      return;
    }
    setHeight(card.offsetHeight);
    const observer = new ResizeObserver(() => setHeight(card.offsetHeight));
    observer.observe(card);
    return () => observer.disconnect();
  }, [rect]);

  if (!rect) return null;

  const width = Math.min(CARD_WIDTH, window.innerWidth - 16);
  const top =
    height === null ? rect.top - 6 : Math.max(8, Math.min(rect.top - 6, window.innerHeight - height - 8));
  const left = rect.right + 8 + width < window.innerWidth ? rect.right + 8 : Math.max(8, rect.left - width - 8);

  return (
    <div
      ref={cardRef}
      style={{
        ...cardStyle,
        width,
        top,
        left,
        maxHeight: window.innerHeight - 16,
        overflow: "hidden",
        // Hidden until measured, so it never flashes in the wrong place.
        visibility: height === null ? "hidden" : "visible",
      }}
      role="tooltip"
    >
      <CuratedBody />
    </div>
  );
}

// ---------------------------------------------------------------------------
// Full page: every command, grouped by its id's prefix.

const AREA_TITLES: Record<string, string> = {
  thread: "Threads",
  history: "Navigation",
  app: "Navigation",
  palette: "App",
  settings: "App",
  window: "App",
  workspace: "App",
  sidebar: "Panels",
  panel: "Panels",
  pane: "Split panes",
  file: "Panels",
  terminal: "Terminal",
  composer: "Composer",
  modelPicker: "Composer",
  question: "Questions",
  browser: "Browser",
  plugin: "Plugins",
};

const AREA_ORDER = ["Panels", "Threads", "Navigation", "Composer", "Split panes", "Terminal", "Browser", "Questions", "App", "Plugins", "Other"];

/** "panel.previousTab" → "Previous tab"; "plugin:x/open-issue" → "x: open issue". */
function humanize(command: string): string {
  if (command.startsWith("plugin:")) {
    const [plugin, id] = command.slice("plugin:".length).split("/");
    return `${plugin}: ${id.replace(/[-_]/g, " ")}`;
  }
  const rest = command.split(".").slice(1).join(" ");
  const words = rest.replace(/([a-z])([A-Z])/g, "$1 $2").toLowerCase();
  return words.charAt(0).toUpperCase() + words.slice(1);
}

function areaOf(command: string): string {
  const prefix = command.startsWith("plugin:") ? "plugin" : command.split(".")[0];
  return AREA_TITLES[prefix] ?? "Other";
}

function AllBindings() {
  const { config, error } = useConfig();
  if (!config) {
    return <div style={mutedStyle}>{error ? `Couldn't load shortcuts: ${error}` : "Loading…"}</div>;
  }
  const commands = new Set<string>();
  for (const b of config.keybindings) commands.add(b.command);
  for (const o of config.keybindingOverrides) commands.add(o.command);

  const byArea = new Map<string, { label: string; keys: string[] }[]>();
  for (const command of commands) {
    const s = resolve(config, command);
    if (!s) continue;
    const area = areaOf(command);
    const rows = byArea.get(area) ?? [];
    rows.push({ label: humanize(command), keys: [format(s)] });
    byArea.set(area, rows);
  }

  return (
    <div style={{ display: "grid", gap: 20, gridTemplateColumns: "repeat(auto-fill, minmax(280px, 1fr))" }}>
      {AREA_ORDER.filter((area) => byArea.has(area)).map((area) => (
        <Section key={area} title={area}>
          {byArea.get(area)!.map((row) => (
            <Row key={row.label} label={row.label} keys={row.keys} />
          ))}
        </Section>
      ))}
    </div>
  );
}

function ShortcutsPage() {
  return (
    <div style={{ height: "100%", overflowY: "auto" }} className="p-4 md:p-5">
      <div className="mx-auto w-full max-w-4xl space-y-6" style={{ fontSize: 13 }}>
        <div style={mutedStyle}>
          Every keyboard binding in this window, with your overrides applied. Change them in Settings → Keyboard.
        </div>
        <AllBindings />
      </div>
    </div>
  );
}

export default definePluginApp((app) => {
  app.slots.navPanel({
    id: PANEL_ID,
    title: "Shortcuts",
    icon: "Keyboard",
    path: PANEL_ID,
    component: ShortcutsPage,
  });

  app.slots.experimental_appOverlay({
    id: "shortcuts-rail-hover",
    component: ShortcutsHoverCard,
  });
});
