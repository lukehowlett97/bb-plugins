import assert from "node:assert/strict";

// A desktop Chromium session has no Android launcher. Simulate its display
// mode and insets, then exercise the browser's actual CloseWatcher objects.
export async function emulateLauncher(page) {
  const cdp = await page.context().newCDPSession(page);
  await cdp.send("Emulation.setSafeAreaInsetsOverride", {
    insets: { top: 32, bottom: 24 },
  });
  await page.addInitScript(() => {
    const media = window.matchMedia.bind(window);
    window.matchMedia = (query) =>
      media(query.replaceAll("(display-mode: standalone)", "all"));
    window.testWatchers = new Set();
    window.CloseWatcher = class extends window.CloseWatcher {
      constructor(...args) {
        super(...args);
        testWatchers.add(this);
        this.addEventListener("close", () => testWatchers.delete(this));
      }
      destroy() {
        testWatchers.delete(this);
        super.destroy();
      }
    };
  });
}

async function back(page) {
  await page.waitForFunction(() => window.testWatchers.size === 1);
  await page.evaluate(() => [...window.testWatchers][0].requestClose());
}

export async function checkAndroid(page) {
  const marker = page.locator("html[data-mf-android-app]");
  await marker.waitFor();
  const history = () =>
    page.evaluate(() => [location.href, window.history.length]);
  const start = await history();
  const editor = page
    .locator("[data-promptbox-editor-content] [contenteditable=true]")
    .first();
  const submit = page.locator("[data-promptbox-submit-action]").first();
  const toggle = page.locator('[data-sidebar="trigger"]').first();
  assert.ok((await toggle.boundingBox()).y >= 32);
  const box = await submit.boundingBox();
  assert.ok(box.y + box.height <= 844 - 24);

  await editor.tap();
  await page.setViewportSize({ width: 390, height: 445 });
  await page.keyboard.insertText("Check the latest changes");
  const scroll = page
    .locator(
      "[data-follow-up-composer-expanded] [data-promptbox-editor-scroll]",
    )
    .first();
  await scroll.waitFor();
  assert.ok((await scroll.boundingBox()).height <= 50);
  const draft = Array.from({ length: 10 }, (_, i) => "line " + i).join("\n");
  await page.keyboard.insertText("\n" + draft);
  await page.waitForFunction(() => {
    const e = document.querySelector(
      "[data-follow-up-composer-expanded] [data-promptbox-editor-scroll]",
    );
    return e && e.clientHeight > 100 && e.scrollHeight > e.clientHeight;
  });
  const send = await submit.boundingBox();
  assert.ok(send.height >= 44 && send.y + send.height <= 445);
  await editor.blur();
  await page.setViewportSize({ width: 390, height: 844 });

  await page.getByRole("button", { name: "Thread actions", exact: true }).tap();
  const sheet = page.locator(
    '[data-persistent-drawer-content][data-state="open"]',
  );
  await sheet.waitFor();
  await back(page);
  await sheet.waitFor({ state: "detached" });

  await toggle.tap();
  const left = page.locator(
    '[data-sidebar-mobile-backdrop][data-state="open"]',
  );
  await left.waitFor();
  await page.waitForFunction(() => testWatchers.size === 1);
  // A native modal like the terminal text selector must get its own Back.
  await page.evaluate(() =>
    document.body.appendChild(document.createElement("dialog")).showModal(),
  );
  await page.waitForFunction(() => testWatchers.size === 0);
  await page.keyboard.press("Escape");
  await page.locator("dialog[open]").waitFor({ state: "detached" });
  await left.waitFor();
  await back(page);
  await left.waitFor({ state: "detached" });

  await page
    .getByRole("button", { name: /^Show right panel/ })
    .first()
    .tap();
  const search = page
    .getByRole("button", { name: "Search files", exact: true })
    .first();
  await search.tap();
  const input = page
    .locator('[data-info-section] input[aria-label="Search files"]')
    .first();
  await input.waitFor();
  // Allow the observer to replace the panel watcher with the search watcher.
  await page.evaluate(
    () =>
      new Promise((resolve) =>
        requestAnimationFrame(() => requestAnimationFrame(resolve)),
      ),
  );
  await back(page);
  await input.waitFor({ state: "detached" });
  await search.waitFor();
  await back(page);
  await page.waitForFunction(() => testWatchers.size === 0);
  await page
    .locator('[data-testid="secondary-panel-shelf"]:not([data-state="closed"])')
    .waitFor({ state: "detached" });
  assert.deepEqual(await history(), start);
  assert.ok((await editor.innerText()).includes("line 9"));
  await page.setViewportSize({ width: 844, height: 390 });
  await marker.waitFor({ state: "detached" });
}
