import { readdirSync } from "node:fs";
import assert from "node:assert/strict";

// Use the same renderer that ships in BB, fed fixed data instead of a shell.
export async function checkTerminal(page, engine) {
  const files = readdirSync(
    process.env.BB_ASSETS ||
      "/Applications/bb.app/Contents/Resources/app.asar.unpacked/node_modules/bb-app/app/dist/assets",
  );
  const asset = (prefix, ext) =>
    "/assets/" +
    files.find((s) => s.startsWith(prefix + "-") && s.endsWith("." + ext));
  const expected =
    "user@host $ test\nHello 🌎\nA long line that wraps at the edge of the terminal\n  indented\n  終わり";
  const info = await page.evaluate(
    async ({ css, js, webgl, expected }) => {
      const style = document.createElement("link");
      style.rel = "stylesheet";
      style.href = css;
      await new Promise((resolve) => {
        style.onload = resolve;
        document.head.append(style);
      });
      const { Terminal } = await import(js);
      const { WebglAddon } = await import(webgl);
      const panel = document.createElement("section");
      panel.dataset.appTerminal = "";
      panel.style.cssText =
        "position:fixed; inset:0; z-index:9999; background:var(--sidebar);display:flex;flex-direction:column";
      panel.innerHTML =
        '<div style="flex:1;padding:8px"><div id="host"></div></div><div class="px-2 py-1" data-terminal-mobile-controls><div class="flex gap-1"><button id="more">More terminal keys</button></div></div>';
      document.body.append(panel);
      const host = panel.querySelector("#host");
      const keys = panel.querySelector("[data-terminal-mobile-controls]");
      panel.querySelector("#more").onclick = () => {
        if (keys.children.length > 1) return keys.firstElementChild.remove();
        const row = document.createElement("div");
        row.className = "mb-1 flex gap-1";
        for (const label of ["^C", "^D", "Home", "End", "Paste", "⌨"]) {
          const key = document.createElement("button");
          key.className =
            "flex h-11 min-w-0 flex-1 touch-manipulation items-center justify-center rounded-md font-mono text-xs font-medium text-muted-foreground";
          key.textContent = label;
          key.setAttribute("aria-label", label);
          row.append(key);
        }
        keys.prepend(row);
      };
      const term = new Terminal({
        fontSize: 12,
        rows: 8,
        cols: 32,
        convertEol: true,
      });
      term.open(host);
      if (document.createElement("canvas").getContext("webgl2"))
        term.loadAddon(new WebglAddon());
      const input = [],
        writes = [],
        autoCopies = [];
      term.onData((s) => input.push(s));
      term.onBinary((s) => input.push(s));
      term.onSelectionChange(() =>
        requestAnimationFrame(() => {
          if (term.getSelection()) autoCopies.push(term.getSelection());
        }),
      );
      Object.defineProperty(navigator, "clipboard", {
        value: { writeText: async (s) => writes.push(s) },
        configurable: true,
      });
      const write = (s) => new Promise((done) => term.write(s, done));
      window.fixture = { term, input, writes, autoCopies, write, panel };
      await write(expected.replace("Hello", "\x1b[32mHello\x1b[0m"));
      return {
        canvas: !!host.querySelector("canvas"),
        platform: navigator.platform,
      };
    },
    {
      css: asset("ThreadTerminalView", "css"),
      js: asset("xterm", "js"),
      webgl: asset("addon-webgl", "js"),
      expected,
    },
  );
  console.log(engine.name(), "xterm fixture", info);
  const more = page.locator("#more");
  const select = page.getByRole("button", { name: "Select terminal text" });
  const output = page.getByRole("textbox", { name: "Visible terminal text" });
  const done = page.getByRole("button", { name: "Done", exact: true });
  await more.tap();
  await select.waitFor();
  assert.equal(await select.count(), 1);
  const keys = await select.evaluate((s) =>
    Array.from(s.parentNode.children, (k) => [
      k.textContent,
      k.scrollWidth,
      k.clientWidth,
      k.getBoundingClientRect().right,
      innerWidth,
    ]),
  );
  if (process.env.TERMINAL_SHOTS) {
    await page.screenshot({
      path: process.env.TERMINAL_SHOTS + "/" + engine.name() + "-keys.png",
    });
  }
  await select.tap();
  if (process.env.TERMINAL_SHOTS) {
    const path =
      process.env.TERMINAL_SHOTS + "/" + engine.name() + "-terminal.png";
    await page.screenshot({ path });
  }
  await output.waitFor();
  assert.ok(
    keys.every(
      ([, content, box, right, width]) => content <= box + 1 && right <= width,
    ),
    JSON.stringify(keys),
  );
  assert.equal(await output.inputValue(), expected);
  assert.equal(
    await output.evaluate((e) => getComputedStyle(e).userSelect),
    "text",
  );
  assert.deepEqual(await page.evaluate(() => fixture.writes), []);
  await output.tap({ position: { x: 38, y: 48 } });
  const copy = page.getByRole("button", { name: "Copy", exact: true });
  await copy.waitFor();
  assert.equal(
    await output.evaluate((e) =>
      e.value.slice(e.selectionStart, e.selectionEnd),
    ),
    "Hello",
  );
  await output.evaluate((e) => {
    e.focus();
    e.setSelectionRange(17, 25);
  });
  await copy.tap();
  assert.deepEqual(await page.evaluate(() => fixture.writes), ["Hello 🌎"]);
  await done.tap();
  await more.tap();
  await select.waitFor({ state: "detached" });
  await more.tap();
  await select.tap();
  await page.getByRole("button", { name: "Copy all", exact: true }).tap();
  assert.deepEqual(await page.evaluate(() => fixture.writes), [
    "Hello 🌎",
    expected,
  ]);
  await done.tap();
  await page.evaluate(async () => {
    await fixture.write("\nnew line\nlast line\nmore output\nend");
    fixture.term.scrollToTop();
    navigator.clipboard.writeText = async () => {
      throw new Error("denied");
    };
  });
  await select.tap();
  const scrolled = await output.inputValue();
  assert.ok(
    scrolled.startsWith(expected) && !scrolled.includes("more output"),
    scrolled,
  );
  await page.getByRole("button", { name: "Copy all", exact: true }).tap();
  await page.getByText("Choose Copy in your phone’s text menu.").waitFor();
  assert.equal(
    await output.evaluate((e) => e.selectionEnd - e.selectionStart),
    scrolled.length,
  );
  await done.tap();
  await page.evaluate(() => fixture.write("\x1b[?1000h\x1b[?1006h"));
  await page.locator("#host .xterm.enable-mouse-events").waitFor();
  await select.tap();
  if (info.platform.startsWith("Mac"))
    await page
      .getByText("Selection is unavailable in this terminal mode.")
      .waitFor();
  else assert.equal(await output.inputValue(), scrolled);
  assert.deepEqual(
    await page.evaluate(() => [
      fixture.input,
      fixture.autoCopies,
      fixture.term.hasSelection(),
      fixture.term.textarea.disabled,
    ]),
    [[], [], false, false],
  );
  await page.evaluate(() => {
    fixture.panel.remove();
    fixture.term.dispose();
  });
  await page
    .locator("[data-mf-terminal-output]")
    .waitFor({ state: "detached" });
}
