const controls = "[data-terminal-mobile-controls]";
const pasteKey = `${controls} button[aria-label="Paste"]`;
const selectKey = "data-mf-select-terminal";

// The WebGL renderer has no text nodes. Let xterm do the cell, Unicode and
// soft-wrap conversion for the current viewport, with a local copy event.
// Clear the temporary range before BB's next-frame copy-on-select handler.
function visibleOutput(term: HTMLElement): string | null {
  const screen = term.querySelector(".xterm-screen");
  const input = term.querySelector<HTMLTextAreaElement>(
    ".xterm-helper-textarea",
  );
  if (!screen || !input) return null;
  const rect = screen.getBoundingClientRect();
  if (!rect.width || !rect.height) return null;

  // xterm requires Shift to select while an application captures mouse input.
  // On Mac it requires a non-default Option preference. Never send a click
  // to the process when selection cannot be forced.
  const tracking = term.classList.contains("enable-mouse-events");
  if (tracking && navigator.platform.startsWith("Mac")) return null;
  const start = {
    clientX: rect.left + 1,
    clientY: rect.top + 1,
    shiftKey: tracking,
    button: 0,
    detail: 1,
    cancelable: true,
    view: window,
  };
  const down = () =>
    term.dispatchEvent(new MouseEvent("mousedown", { ...start, buttons: 1 }));
  const up = () => document.dispatchEvent(new MouseEvent("mouseup", start));
  const data = new DataTransfer();
  const copy = new ClipboardEvent("copy", {
    cancelable: true,
    clipboardData: data,
  });

  // Don't activate the on-screen keyboard or leave xterm's Linux selection
  // mirror in its input field.
  const { disabled, value } = input;
  input.disabled = true;
  try {
    down();
    document.dispatchEvent(
      new MouseEvent("mousemove", {
        ...start,
        clientX: rect.right - 1,
        clientY: rect.bottom - 1,
        buttons: 1,
      }),
    );
    term.dispatchEvent(copy);
    return data.getData("text/plain").replace(/[\r\n]+$/, "");
  } finally {
    up();
    down();
    up();
    input.value = value;
    input.disabled = disabled;
  }
}

function button(label: string) {
  const el = document.createElement("button");
  el.type = "button";
  el.textContent = label;
  return el;
}

function openSelection(term: HTMLElement, onClose: () => void) {
  const text = visibleOutput(term);
  const dialog = document.createElement("dialog");
  dialog.setAttribute("data-mf-terminal-output", "");
  dialog.setAttribute("aria-label", "Select terminal text");
  const title = document.createElement("h2");
  title.textContent = "Terminal output";
  const hint = document.createElement("p");
  hint.setAttribute("role", "status");
  hint.textContent =
    text === null
      ? "Selection is unavailable in this terminal mode."
      : text
        ? "Tap a word or hold to select a range."
        : "No text on this screen.";
  const output = document.createElement("textarea");
  output.readOnly = true;
  output.spellcheck = false;
  output.setAttribute("aria-label", "Visible terminal text");
  output.value = text ?? "";
  const footer = document.createElement("footer");
  const done = button("Done");
  const copy = button("Copy all");
  done.autofocus = true;
  const rangeChanged = () => {
    copy.textContent =
      output.selectionStart === output.selectionEnd ? "Copy all" : "Copy";
  };
  // Leave a native selection (including a long press) intact. For a plain
  // tap, use the browser's caret hit test so wrapped paths stay in one piece.
  output.onclick = (event) => {
    if (event.detail !== 1 || output.selectionStart !== output.selectionEnd)
      return;
    const { value, selectionStart: at } = output;
    let from = at;
    let to = at;
    while (from > 0 && !/\s/.test(value[from - 1])) from--;
    while (to < value.length && !/\s/.test(value[to])) to++;
    if (from !== to) output.setSelectionRange(from, to);
    rangeChanged();
  };
  output.addEventListener("select", rangeChanged);
  output.addEventListener("selectionchange", rangeChanged);
  copy.addEventListener("pointerdown", (event) => event.preventDefault());
  copy.onclick = async () => {
    const { selectionStart: from, selectionEnd: to } = output;
    if (from === to && copy.textContent === "Copy") {
      hint.textContent = "Press and hold to select text again.";
      return;
    }
    try {
      await navigator.clipboard.writeText(
        from === to ? output.value : output.value.slice(from, to),
      );
      hint.textContent = from === to ? "Screen copied." : "Selection copied.";
    } catch {
      output.focus();
      if (from === to) output.select();
      else output.setSelectionRange(from, to);
      hint.textContent = "Choose Copy in your phone’s text menu.";
    }
  };
  done.onclick = () => dialog.close();
  footer.append(done);
  dialog.append(title, hint);
  if (text) {
    dialog.append(output);
    footer.append(copy);
  }
  dialog.append(footer);
  const resize = new ResizeObserver(() => {
    if (!term.isConnected || !term.clientWidth || !term.clientHeight)
      dialog.close();
  });
  const dispose = () => {
    resize.disconnect();
    dialog.removeEventListener("close", dispose);
    dialog.close();
    output.value = "";
    dialog.remove();
    onClose();
  };
  dialog.addEventListener("close", dispose);
  document.body.append(dialog);
  dialog.showModal();
  resize.observe(term);
  return dispose;
}

export function mountTerminalSelection() {
  const touch = window.matchMedia("(pointer: coarse)");
  let close: (() => void) | undefined;

  function addKey(paste: Element) {
    if (paste.parentElement?.querySelector(`[${selectKey}]`)) return;
    const select = button("Select");
    select.setAttribute(selectKey, "");
    select.setAttribute("aria-label", "Select terminal text");
    select.setAttribute("aria-haspopup", "dialog");
    select.className = paste.className;
    select.onclick = () => {
      const term = select
        .closest(controls)
        ?.parentElement?.querySelector<HTMLElement>(".xterm");
      if (term && !close)
        close = openSelection(term, () => {
          close = undefined;
        });
    };
    paste.after(select);
  }

  // BB inserts the expanded key row directly into the controls group.
  // Don't search newly rendered chat messages or xterm frames for keys.
  const observer = new MutationObserver((records) => {
    for (const record of records) {
      const parent = record.target;
      if (
        record.addedNodes.length &&
        parent instanceof Element &&
        parent.matches(controls)
      ) {
        parent.querySelectorAll(pasteKey).forEach(addKey);
      }
    }
  });
  function reset() {
    observer.disconnect();
    close?.();
    document.querySelectorAll(`[${selectKey}]`).forEach((key) => key.remove());
  }
  function sync() {
    if (!touch.matches) return reset();
    document.querySelectorAll(pasteKey).forEach(addKey);
    observer.observe(document.body, { childList: true, subtree: true });
  }
  sync();
  touch.addEventListener("change", sync);
  return () => {
    touch.removeEventListener("change", sync);
    reset();
  };
}
