# Mobile Fit for BB

A local controls plugin for BB 0.52.0. On touch screens up to 767 CSS pixels wide it increases tap targets, makes focus and press feedback easier to see, and keeps model reasoning choices within the picker. Thread Lanes and Recent can show two lines of a thread name. Recent retains BB’s original row height.

It uses BB’s existing components and theme. The server entry is empty. The plugin makes no network calls, stores no settings and leaves message content unchanged. Unloading removes its controls, document attribute, observers and listeners.

## Use

Open the web client or phone app connected to the BB server where the plugin was installed. Reload the page if it was already open. Native pairing and device settings are outside the web client.

In the right panel a single tab gets the space normally occupied by the disabled navigation arrows. Both arrows return with a second tab. New Tab has separate touch targets for launching and reordering actions. In Thread storage, the file buttons line up along the right edge. Larger controls mean fewer files fit on screen at once.

In thread and message menus, Delete is tinted and separated from adjacent actions. On short displays the menu scrolls to keep every action reachable.

### Android Home Screen

Close and reopen BB from the Home Screen after upgrading. These additions apply when an Android phone launches in standalone or minimal UI mode. A shortcut that opens a normal browser tab keeps the browser's usual navigation.

- On browsers with [CloseWatcher](https://developer.mozilla.org/en-US/docs/Web/API/CloseWatcher), Android Back dismisses an open BB drawer, the sidebar or the right panel. In the right panel it closes file search first. The plugin leaves Back to the browser when none of these is open. It creates no history entries and sends no keystrokes to the terminal.
- On short screens a focused follow-up draft starts at one line, grows with the text and keeps BB’s scrolling limit. BB still handles the status bar, safe areas and keyboard resizing.

### Copy text from the terminal

Open **…** on the terminal keyboard, scroll to the output you want and tap **Select** next to **Paste**. This opens a read-only snapshot of the visible screen. Tap a word or path, or use your phone’s selection handles for a longer passage. Tap **Copy** for the selection or **Copy all** for the screen. If clipboard access is blocked, use the phone’s Copy menu. **Done** discards the snapshot and returns to the live terminal.

The terminal control follows BB’s touch keyboard in portrait and landscape. It uses xterm’s selection and copy events locally, so wrapped lines and Unicode follow xterm’s copy behavior. It never requests scrollback from the server. The system clipboard is only written on an explicit copy action. Devices identifying as a Mac while a terminal program captures mouse input show an unavailable message to avoid passing clicks to that program.

Turn it off in Settings → Plugins → Mobile Fit, or run `bb plugin disable mobile-fit`. Run `bb plugin enable mobile-fit` to restore it. No server restart is needed.

## Develop and verify

Use Node 22 or later and run these in the plugin directory.

- Run `npm ci --ignore-scripts`, `npm run typecheck` and `bb plugin build`.
- For a new install use `bb plugin install .`. After edits use `bb plugin reload mobile-fit`.
- The integration tests expect a local BB thread environment with Thread Lanes, the default BB composer, and a model with reasoning levels. Set BB_SERVER_URL to the local BB origin if running outside BB. Use `npx playwright install chromium webkit` once, or point CHROME_PATH to an installed Chrome. Run `npm test` and `ENGINE=webkit npm test`.
- The tests open temporary browser contexts with WebSockets and mutations blocked. They exercise the installed plugin and feed fixed sample output to BB’s bundled xterm with a test clipboard. Set BB_ASSETS to the app’s dist/assets directory if BB is installed outside /Applications/bb.app. They never send a prompt or select a model.
- Recent needs at least one plain thread title. The thread action and file checks run when BB_THREAD_ID is set. Use a Personal thread with enough files in Thread storage for BB to show Search files. The tests only open the New Tab menu and measure the terminal and reorder controls.
- The Chromium Android test simulates launcher display mode, screen insets and keyboard height. It calls the browser's CloseWatcher.requestClose() and checks the draft and navigation history. Verify the system Back gesture and the actual keyboard on a phone.
- Check a physical phone after BB upgrades, especially terminal selection handles, clipboard access, keyboard height, safe areas, long-press Send and voice input. BB’s DOM attributes, English accessible names, xterm event handling and plugin-specific selectors can change with updates.
