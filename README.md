# bb-plugins

My bb setup: the plugins I use every day, and instructions any agent can follow
to give someone the same setup.

**To get it, ask your Claude (in a bb thread):**

> Set up my bb like Luke's: follow https://raw.githubusercontent.com/lukehowlett97/bb-plugins/main/SETUP.md

It shows you the plan, asks once, installs the plugins you don't have yet (these
four plus Focus Board and Gen UI), and writes a starter `~/.bb/AGENTS.md` if you
have none. **It only adds; nothing you already have is changed.** Ask again later
to pick up anything new.

## The plugins in this repo

Each one is an ordinary plugin directory under `plugins/`, indexed by
`.bb/plugins.json`.

| Plugin | What it does |
|---|---|
| `prompt-pin` | Pins your most recent prompt in a bubble at the top of the thread while you scroll through the reply. |
| `thread-days` | Shows the newest 10 threads in the sidebar with a See more toggle, and a dated divider where each earlier day starts. |
| `thread-dots` | Coloured dots instead of spinners in the thread list: unopened, working, cache hot, cache cold. |
| `thread-lanes` | Group sidebar threads by activity, then by Focus Board workstream. Fold children under their parent. A “From” heading names a parent in another section or outside the search results. Search titles or workstreams, filter to one workstream and mark threads Done with Undo. Without Focus Board the activity lanes and trees still work. |
| `usage-rail` | A Usage icon on the navigation rail: hover for Claude Code and Codex limits, click for the full page. |
| `workstreams-home` | Open New thread from the rail, resume or search recent chats, check Measure support pods and pin workstreams to the home page. [Setup and controls](plugins/workstreams-home/README.md). |
| `voice-keys` | Keys for voice input: while dictating, **Enter** sends it and **Space** stops and adds it to the draft. |
| `run-in-terminal` | A **Run** button on bash/sh/zsh code blocks in replies: opens the side-panel terminal (the selected one, else the one you typed in last, else a new one) and runs the commands. |
| `bb-setups` | A **Themes** page on the rail: every theme you have as a light and dark swatch, one click to switch, and the team's themes from the bb setups Drop page with **Install and use** (reads Drop with your own key from `~/.measure/drop.env`). Also gives that page's **open in bb** buttons somewhere to land: they start a thread that shares or installs a theme, skill, AGENTS.md section or plugin, asking you first. |
| [`mobile-fit`](plugins/mobile-fit/README.md) | Larger phone controls, selectable terminal text and Android Home Screen navigation. |

## Install just one


```bash
bb plugin install git:github.com/lukehowlett97/bb-plugins@main --plugin thread-dots
```

Installs track `main`, so `bb plugin outdated` / `bb plugin update` pick up changes.

## Develop

```bash
cd plugins/<name>
npm install
bb plugin install path:$PWD   # once; then edit and `bb plugin reload <name>`
```
