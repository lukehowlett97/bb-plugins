import { laneColors } from "./styles.ts";

export const stackedStyles = `
${laneColors}
.tl-stacked, .tl-switch button {
  display: flex; align-items: center; min-width: 0; border: 0; border-radius: 8px;
  cursor: pointer; background: none; color: inherit; text-align: start; -webkit-app-region: no-drag;
}
.tl-stacked {
  max-width: 100%; gap: 9px; padding: 2px 4px; white-space: nowrap;
  font-size: 14px; color: var(--foreground); overflow: hidden;
}
.tl-stacked:hover, .tl-stacked[aria-expanded=true], .tl-switch button:hover, .tl-switch button:focus-visible {
  background: color-mix(in srgb, var(--foreground) 7%, transparent);
}
.tl-stacked:focus-visible, .tl-switch button:focus-visible {
  outline: 2px solid var(--ring, var(--primary)); outline-offset: -2px;
}
.tl-stacked .tl-emblem { flex: none; width: 31px; height: 31px; }
.tl-stacked .tl-icon, .tl-switch .tl-icon { width: 13px; height: 13px; flex: none; }
.tl-stack-lines { display: flex; flex-direction: column; min-width: 0; gap: 1px; }
.tl-stack-title, .tl-stack-meta, .tl-stack-status {
  display: flex; align-items: center; min-width: 0; gap: 6px;
}
.tl-stack-title { font-weight: 635; line-height: 17px; letter-spacing: -.23px; }
.tl-stack-title .tl-icon { color: var(--muted-foreground); }
.tl-stack-clip { min-width: 0; overflow: hidden; text-overflow: ellipsis; }
.tl-stack-meta {
  color: var(--muted-foreground); font-size: 11px; line-height: 14px; font-weight: 475;
  letter-spacing: normal; font-variant-numeric: tabular-nums; overflow: hidden;
}
.tl-stack-status { gap: 4px; font-weight: 560; color: var(--tl-tone, inherit); flex: none; }
.tl-stack-age { display: flex; align-items: center; flex: none; }
.tl-stack-clip + .tl-stack-status::before, .tl-stack-age::before {
  content: ""; display: block; width: 2.5px; height: 2.5px; border-radius: 50%;
  background: var(--muted-foreground); opacity: .65; margin-right: 3px;
}
.tl-stack-age::before { margin-right: 6px; }
/* BB provides an inline-size container for each pane's header. */
@container (max-width: 740px) {
  .tl-stack-age { display: none; }
  .tl-stacked { gap: 6px; font-size: 13px; }
  .tl-stacked .tl-emblem { width: 27px; height: 27px; }
}
@container (max-width: 575px) {
  .tl-stacked .tl-emblem { display: none; }
  .tl-stacked { padding-inline: 1px; }
  .tl-stack-title, .tl-stack-meta { gap: 4px; }
  .tl-stack-status { gap: 3px; }
}
.tl-switch {
  position: fixed; z-index: 60; margin: 0; padding: 5px; width: min(345px, 100vw - 16px);
  overflow-y: auto; scrollbar-width: thin; overscroll-behavior: contain; box-sizing: border-box;
  border-radius: 12px; border: 1px solid var(--border); background: var(--popover, var(--background));
  color: var(--popover-foreground, var(--foreground)); box-shadow: 0 12px 40px #0003, 0 3px 8px #0002;
  font-size: 13px; line-height: 1.35; font-weight: 465; -webkit-app-region: no-drag;
}
.tl-switch-label {
  display: flex; gap: 7px; align-items: center; color: light-dark(#6344a9, #cbb4ff);
  margin: 0 7px; padding: 7px 2px; font-size: 11.5px; font-weight: 600; overflow-wrap: anywhere;
}
.tl-switch-label:not(:first-child) { margin-top: 5px; border-top: 1px solid var(--border); }
.tl-switch button { gap: 9px; min-height: 34px; width: 100%; padding: 7px 9px; font: inherit; }
.tl-switch button[aria-current] { background: color-mix(in srgb, #a584ff 13%, transparent); }
.tl-switch button .tl-icon:first-child { color: var(--tl-tone, var(--muted-foreground)); }
.tl-switch time, .tl-switch small { font-size: 11.5px; color: var(--muted-foreground); }
.tl-switch-text { flex: 1; min-width: 0; overflow-wrap: anywhere; }
.tl-switch-text > span, .tl-switch-text small {
  display: -webkit-box; -webkit-box-orient: vertical; -webkit-line-clamp: 2; overflow: hidden;
}
.tl-switch [aria-current] .tl-switch-text > span { display: block; }
.tl-switch-text small { -webkit-line-clamp: 1; margin-top: 1px; }
@media (pointer: coarse) { .tl-switch button { min-height: 44px; } }
`;
