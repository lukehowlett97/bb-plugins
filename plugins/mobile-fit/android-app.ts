// Connect Android's close requests to BB's own dismiss controls. No history
// entries or synthetic keyboard events (which could reach an open terminal).
type CloseWatcherConstructor = new () => EventTarget & { destroy(): void };

const sheet = '[data-persistent-drawer-content][data-state="open"]';
const sidebar = '[data-sidebar-mobile-backdrop][data-state="open"]';
const shelf =
  '[data-testid="secondary-panel-shelf"]:not([inert], [data-state="closed"])';
const otherModal =
  '[role="dialog"][aria-modal="true"]:not([data-persistent-drawer-content], [data-sidebar="panel"], [data-testid="secondary-panel-shelf"])';

function closeTarget(): HTMLElement | null {
  // Native dialogs (including the terminal text picker) own Back themselves.
  if (
    document.querySelector(
      `dialog[open], :popover-open, [role="alertdialog"], ${otherModal}`,
    )
  )
    return null;
  const drawers = document.querySelectorAll<HTMLElement>(sheet);
  if (drawers.length) {
    const active =
      document.activeElement?.closest(sheet) ?? drawers[drawers.length - 1];
    const backdrop = active.previousElementSibling;
    return backdrop instanceof HTMLElement &&
      backdrop.matches('[data-persistent-drawer-backdrop][data-state="open"]')
      ? backdrop
      : null;
  }
  const left = document.querySelector<HTMLElement>(sidebar);
  if (left) return left;
  const panel = document.querySelector<HTMLElement>(shelf);
  if (!panel) return null;
  return (
    panel.querySelector<HTMLElement>(
      '[data-info-section] button[aria-label="Close search"]',
    ) ??
    panel.querySelector<HTMLElement>('button[aria-label^="Hide right panel"]')
  );
}

function watchBack(Watcher: CloseWatcherConstructor) {
  let watcher: InstanceType<CloseWatcherConstructor> | undefined;
  let target: HTMLElement | null = null;
  let frame = 0;
  function schedule() {
    if (!frame) frame = requestAnimationFrame(sync);
  }
  function sync() {
    frame = 0;
    const next = closeTarget();
    if (next === target) return;
    watcher?.destroy();
    watcher = undefined;
    target = next;
    if (!next) return;
    watcher = new Watcher();
    watcher.addEventListener(
      "close",
      () => {
        if (next === closeTarget()) next.click();
      },
      { once: true },
    );
  }

  // Drawers and dialogs are portals. Search mounts inside the shelf. Ignore
  // chat updates and xterm paints, and keep just one watcher for stacked panels.
  const observer = new MutationObserver((records) => {
    if (frame) return;
    for (const { target: node, attributeName } of records) {
      if (!(node instanceof Element)) continue;
      if (
        node === document.body ||
        node.matches(
          'dialog, [data-sidebar-mobile-backdrop], [data-persistent-drawer-content], [data-testid="secondary-panel-shelf"]',
        ) ||
        (!attributeName &&
          node.closest(
            '[data-info-section], [data-testid="thread-secondary-panel-top-chrome"]',
          ))
      ) {
        schedule();
        break;
      }
    }
  });
  observer.observe(document.body, {
    subtree: true,
    childList: true,
    attributeFilter: ["data-state", "open", "inert"],
  });
  document.addEventListener("toggle", schedule, true);
  sync();
  return () => {
    observer.disconnect();
    document.removeEventListener("toggle", schedule, true);
    cancelAnimationFrame(frame);
    watcher?.destroy();
  };
}

export function mountAndroidApp(phone: MediaQueryList) {
  if (!/Android/i.test(navigator.userAgent)) return () => {};
  const installed = window.matchMedia(
    "(display-mode: standalone), (display-mode: minimal-ui)",
  );
  const root = document.documentElement;
  const { CloseWatcher } = window as Window & {
    CloseWatcher?: CloseWatcherConstructor;
  };
  let stop: (() => void) | undefined;

  function sync() {
    const active = phone.matches && installed.matches;
    root.toggleAttribute("data-mf-android-app", active);
    if (!active) {
      stop?.();
      stop = undefined;
    } else if (!stop && CloseWatcher) {
      stop = watchBack(CloseWatcher);
    }
  }
  sync();
  installed.addEventListener("change", sync);
  phone.addEventListener("change", sync);
  return () => {
    installed.removeEventListener("change", sync);
    phone.removeEventListener("change", sync);
    stop?.();
    root.removeAttribute("data-mf-android-app");
  };
}
