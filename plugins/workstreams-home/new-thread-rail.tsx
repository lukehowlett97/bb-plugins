import { useEffect, useLayoutEffect, useState } from "react";
import { createPortal } from "react-dom";
import * as Tooltip from "@radix-ui/react-tooltip";
import { useBbNavigate } from "@get-bb/plugin-sdk/app";

// bb's navigation provider slot replaces the whole sidebar navigation. Keep
// the built-in Rail, its menus and its order, adding just one sibling to Home.
const HOME = '[data-testid="app-nav-rail"] button[aria-label="Home"]';

function useRailSlot() {
  const [slot, setSlot] = useState<HTMLElement | null>(null);
  useLayoutEffect(() => {
    const mount = document.createElement("span");
    mount.className = "wh-rail-slot";
    const observer = new MutationObserver(sync);
    function sync(records: MutationRecord[] = []) {
      if (mount.isConnected && mount.previousElementSibling?.matches(HOME)) return;
      // A different navigation layout may have no rail for the entire session.
      if (!mount.parentNode && records.length && !records.some(record =>
        Array.from(record.addedNodes).some(node =>
          node instanceof Element && (node.matches(HOME) || node.querySelector(HOME))))) return;
      observer.disconnect();
      const home = document.querySelector(HOME);
      if (home) {
        home.after(mount);
        setSlot(mount);
        // Watch for a replacement of the rail or one of its ancestors.
        // Changes inside chat messages never reach this observer.
        for (let el = home.parentElement; el; el = el.parentElement) {
          observer.observe(el, { childList: true });
        }
      } else {
        mount.remove();
        setSlot(null);
        observer.observe(document.body, { childList: true, subtree: true });
      }
    }
    sync();
    return () => {
      observer.disconnect();
      mount.remove();
    };
  }, []);
  return slot;
}

// Read the host's current binding when the tooltip opens. Desktop and web
// have different shortcuts, and the sidebar header keeps it when collapsed.
function Shortcut() {
  const button = document.querySelector('[data-testid="sidebar-header-slot"] button[aria-keyshortcuts][aria-label^="New thread ("]');
  const label = button?.getAttribute("aria-label")?.match(/^New thread \((.+)\)$/)?.[1];
  return label ? <kbd>{label.replace(/([⌘⇧⌥⌃]) /g, "$1")}</kbd> : null;
}

export function NewThreadRail() {
  const slot = useRailSlot();
  const navigate = useBbNavigate();
  const [drawer, setDrawer] = useState<HTMLElement | null>(null);

  // The phone drawer traps the SDK's focus request until it becomes inert.
  // Retry only if closing the drawer left focus on the document.
  useEffect(() => {
    if (!drawer) return;
    const observer = new MutationObserver(() => {
      if (drawer.inert && document.activeElement === document.body) {
        document.getElementById("root-compose-prompt")?.focus({ preventScroll: true });
      }
      setDrawer(null);
    });
    observer.observe(drawer, { attributes: true, attributeFilter: ["inert"] });
    return () => observer.disconnect();
  }, [drawer]);

  function open(event: React.MouseEvent<HTMLButtonElement>) {
    const panel = event.currentTarget.closest<HTMLElement>('[role="dialog"][data-sidebar="panel"]');
    if (panel) {
      setDrawer(panel);
      document.querySelector<HTMLButtonElement>('button[data-sidebar="trigger"][aria-expanded="true"]')?.click();
    }
    navigate.toCompose({ focusPrompt: true, split: event.metaKey || event.ctrlKey });
  }

  if (!slot) return null;
  return createPortal(
    <Tooltip.Root>
      <Tooltip.Trigger asChild>
        <button type="button" className="wh-rail-new" aria-label="New thread" onClick={open}>
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8"
            strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
            <path d="M12 4H6a3 3 0 0 0-3 3v11a3 3 0 0 0 3 3h11a3 3 0 0 0 3-3v-6M17 4l3 3m-11 8 3.8-.8L21 6a2.2 2.2 0 0 0-3-3l-8.2 8.2z" />
          </svg>
        </button>
      </Tooltip.Trigger>
      <Tooltip.Portal>
        <Tooltip.Content className="wh-rail-tip" side="right" sideOffset={10}>
          New thread <Shortcut />
        </Tooltip.Content>
      </Tooltip.Portal>
    </Tooltip.Root>,
    slot,
  );
}
