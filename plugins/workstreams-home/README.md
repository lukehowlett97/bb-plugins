# Workstreams Home

Select the compose icon just below **Home** on bb’s built-in Rail to open **New thread** with the composer focused. It stays visible when the sidebar collapses. Hover for the keyboard shortcut. Command-click (Ctrl-click on Windows or Linux) opens the composer in a split when available. Any draft on the homepage is preserved.

**Jump back in** appears below the composer.

- **Recent chats** shows the last 20 conversations by activity. Scroll to see more, or search all visible, unarchived titles. When Focus Board is installed, search also finds idle Done and Parked chats omitted from the recent list. **Needs you** includes pending questions, approvals and failed sends. **Unread** follows the Thread Lanes sidebar. Select either filter again to clear it.
- **Support pods** links to Predict, Outcomes, Tools and the Ops notebook. Select **Latest** to see up to four open tickets and when each was updated. Engineering opens its pods overview. The server runs each configured Team Kit CLI from `~/.local/bin` with `inbox --open --tickets --limit 4 --json` using the CLI's own credentials. The plugin caches ticket metadata in memory for five minutes. Refresh bypasses the cache. Missing credentials or a failed request leave the web link available.
- **Daily Drop** checks the private briefing’s date in London when clicked. If it’s today’s, it opens the page. For an older page or a missing report it resumes today’s personal `/new-day` chat or starts one with Claude Code. The skill asks you to agree the plan before publishing. If the date cannot be verified, you can retry or open the existing page.
- **Workstreams** shows the four most recently updated groups with pins first. Pins stay on this device. **Waiting** filters for blockers. Click a card to add a prompt to the current draft. You decide when to send.

To enable the Daily Drop button beside **Jump back in**, set **Private Daily Drop slug** to the internal Drop slug used by your installed `/new-day` skill. The server uses `~/.local/bin/drop get` and checks the `data-date` attribute on the briefing’s `div#top`. The page contents stay on the server. Leave the slug blank to hide the button.

Set **Workstream notes folder** in the plugin settings (default `~/Work/Notes/projects`). Each Markdown note needs a `group:` in its frontmatter. The plugin reads Status, Waiting on and Next from the `## Now` block. The existing local Claude CLI integration summarises changed notes with Haiku and caches summaries. Without a summary the first clause appears. Chat and pod data do not go to the summariser.

Use **Hide groups on home** to exclude specific names from the cards and counts. Separate names with commas. Matching ignores case and requires the full group name. This setting leaves notes, Focus Board groups and the Daily Drop button untouched.

Run `npm ci`, `npm run typecheck`, `npm test` (Node 22.18+), then `bb plugin build` from this folder. For an existing local install run `bb plugin reload workstreams-home`.
