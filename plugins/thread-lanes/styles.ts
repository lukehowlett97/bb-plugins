export const styles = `
.tl-root { min-width: 0; padding: 4px 7px 12px; color: var(--foreground); font-size: 13px; }
.tl-root button { background: none; border: 0; cursor: pointer; color: inherit; font: inherit; border-radius: 7px; }
.tl-root button:hover { background: var(--sidebar-accent, var(--accent)); }
.tl-root button:focus-visible, .tl-scope:focus-within, .tl-search:focus-visible {
  outline: 2px solid var(--ring, var(--primary)); outline-offset: -2px;
}
.tl-root .tl-icon { width: 15px; height: 15px; flex: none; }
.tl-toolbar { padding: 2px 3px 9px; border-bottom: 1px solid var(--border); }
.tl-top { display: flex; align-items: center; gap: 2px; padding-left: 5px; }
.tl-top strong { margin-right: auto; font-size: 15px; font-weight: 600; letter-spacing: -.025em; }
.tl-top button { display: grid; place-items: center; width: 32px; height: 32px; color: var(--muted-foreground); }
.tl-top button:disabled { opacity: .45; cursor: default; }
.tl-search, .tl-scope {
  display: flex; align-items: center; gap: 7px; position: relative; box-sizing: border-box;
  width: 100%; min-width: 0; margin-top: 6px; min-height: 32px; border: 1px solid var(--border);
  padding: 4px 9px; border-radius: 8px; background: color-mix(in srgb, var(--sidebar) 32%, transparent);
  color: inherit; font-size: 12.5px;
}
.tl-scope select { position: absolute; inset: 0; opacity: 0; width: 100%; height: 100%; cursor: pointer; }
.tl-scope .tl-icon { color: var(--muted-foreground); }
.tl-scope[data-filtered="true"] .tl-icon:first-child { color: var(--primary); }
.tl-scope[data-filtered="true"] { border-color: color-mix(in srgb, var(--primary) 44%, transparent); }
.tl-lane { padding: 4px 0; --tl-tone: var(--muted-foreground); }
.tl-lane + .tl-lane { border-top: 1px solid color-mix(in srgb, var(--foreground) 10%, transparent); }
.tl-lane[data-lane="working"] { --tl-tone: var(--dusk-working, var(--warning-text, var(--foreground))); }
.tl-lane[data-lane="attention"] { --tl-tone: var(--dusk-unread, var(--destructive-text, var(--foreground))); }
.tl-lane[data-lane="unread"] { --tl-tone: light-dark(#1d59b0, #87b6ff); }
.tl-lane[data-lane="recent"] { --tl-tone: var(--dusk-recent, var(--timeline-accent, var(--foreground))); }
.tl-lane[data-lane="today"] { --tl-tone: var(--dusk-today, var(--file-accent, var(--foreground))); }
.tl-lane[data-lane="done"] { --tl-tone: var(--success-foreground, var(--foreground)); }
.tl-root .tl-head {
  display: flex; align-items: center; gap: 7px; width: 100%; padding: 2px 6px 2px 4px;
  min-height: 32px; text-align: left; font-size: 13.5px; font-weight: 600; color: var(--tl-tone);
}
.tl-root .tl-head .tl-chev { color: var(--muted-foreground); width: 14px; height: 14px; }
.tl-root [aria-expanded=true] > .tl-chev { transform: rotate(90deg); }
.tl-count { flex: none; font-size: 11px; font-weight: 500; font-variant-numeric: tabular-nums; }
.tl-lane > .tl-head .tl-count {
  margin-left: auto; min-width: 20px; padding: 0 5px; text-align: center; line-height: 18px; border-radius: 5px;
  background: color-mix(in srgb, currentColor 11%, transparent);
}
.tl-root button[data-current=true][aria-expanded=false]::after {
  content: ""; width: 5px; height: 5px; background: var(--primary); border-radius: 50%;
}
.tl-stream { margin-left: 9px; }
.tl-stream + .tl-stream { margin-top: 3px; }
.tl-stream .tl-head { min-height: 25px; font-size: 12px; font-weight: 550; color: var(--muted-foreground); }
.tl-stream .tl-head .tl-title { flex: 0 1 auto; }
.tl-rows {
  margin-left: 11px; padding-left: 5px; border-left: 1px solid color-mix(in srgb, var(--foreground) 14%, transparent);
  --tl-guide: color-mix(in srgb, var(--muted-foreground) 48%, transparent);
  --tl-branch: light-dark(#554888, #b8bcf0);
}
.tl-root .tl-branch-toggle, .tl-root .tl-source {
  display: flex; align-items: center; gap: 2px; color: var(--tl-branch); padding: 0 5px;
}
.tl-root .tl-branch-toggle {
  align-self: center; flex: none; min-height: 24px; margin: 0 6px 0 3px;
  background: color-mix(in srgb, currentColor 11%, transparent);
}
.tl-root .tl-source {
  position: relative;
  margin-top: 6px; border-top: 1px solid var(--border); border-radius: 0; min-height: 31px;
  width: 100%; gap: 6px; font-weight: 550; font-size: 12px; text-align: left;
}
.tl-root .tl-branch-toggle:hover, .tl-root .tl-source:hover {
  background: color-mix(in srgb, var(--tl-branch) 19%, transparent);
}
.tl-root .tl-node .tl-chev { width: 12px; height: 12px; }
.tl-node { position: relative; }
/* The guide follows the centre of the status glyph (5px inset + 8px).
   Extend through sibling subtrees, ending at the last child's elbow. */
.tl-children { margin-left: 18px; }
.tl-children > .tl-node:not(:last-child)::before,
.tl-children .tl-row::after, .tl-source[aria-expanded=true]::before,
.tl-row:has(.tl-branch-toggle[aria-expanded=true]) .tl-glyph::after {
  content: ""; position: absolute; pointer-events: none; border-left: 1px solid var(--tl-guide);
}
.tl-children > .tl-node:not(:last-child)::before { left: -5px; inset-block: 0; }
.tl-children .tl-row::after {
  top: 0; bottom: 50%; left: -5px; width: 10px; border-bottom: 1px solid var(--tl-guide); border-bottom-left-radius: 5px;
}
.tl-source[aria-expanded=true]::before, .tl-row:has(.tl-branch-toggle[aria-expanded=true]) .tl-glyph::after {
  left: 13px; top: calc(50% + 8px); bottom: 0;
}
.tl-root .tl-source .tl-title, .tl-children .tl-title, .tl-row:has(.tl-branch-toggle) .tl-title {
  white-space: normal; overflow-wrap: anywhere; line-height: 1.3;
  display: -webkit-box; -webkit-line-clamp: 2; -webkit-box-orient: vertical;
}
/* ThreadTitle sets whitespace-pre on its inner span. Keep ordinary rows compact. */
.tl-children .tl-title > span, .tl-row:has(.tl-branch-toggle) .tl-title > span { white-space: normal; }
.tl-row {
  position: relative; display: flex; min-height: 30px; border-radius: var(--radius, 6px); color: var(--foreground);
  font-size: 13px;
}
.tl-row:hover { background: var(--sidebar-accent, var(--accent)); }
.tl-link {
  flex: 1; min-width: 0; display: flex; align-items: center; gap: 6px; padding: 4px 2px 4px 5px;
  border-radius: inherit; color: inherit; text-decoration: none;
}
.tl-link:only-child { padding-right: 8px; }
.tl-row > .tl-time { align-self: center; padding-right: 2px; }
.tl-glyph { width: 16px; flex: none; display: inline-flex; justify-content: center; }
.tl-title { flex: 1; min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.tl-link[data-unread="true"] .tl-title { font-weight: 600; }
.tl-row[data-done="true"] .tl-title { color: var(--muted-foreground); }
.tl-time { flex: none; font-size: 11px; color: var(--muted-foreground); font-variant-numeric: tabular-nums; }
.tl-check { display: grid; place-items: center; position: relative; flex: none; width: 30px; }
.tl-check input {
  position: absolute; inset: 0; margin: 0; width: 100%; height: 100%; opacity: 0;
  cursor: pointer; touch-action: manipulation;
}
.tl-check svg {
  box-sizing: border-box; width: 15px; height: 15px; pointer-events: none;
  border: 1.4px solid color-mix(in srgb, var(--foreground) 48%, transparent);
  border-radius: 4px; fill: none; stroke: transparent;
}
.tl-check input:checked + svg {
  border-color: var(--success); background: var(--success); stroke: var(--sidebar, var(--background));
}
.tl-check input:focus-visible + svg { outline: 2px solid var(--ring); outline-offset: 2px; }
.tl-check input:disabled { cursor: progress; }
.tl-check input:disabled + svg { opacity: 0.6; }
/* Selection follows navigation. Keep the status glyph on its usual surface. */
.tl-row:has(> .tl-link[aria-current="page"]) {
  background: var(--primary); color: var(--primary-foreground);
  --tl-guide: color-mix(in srgb, currentColor 48%, transparent);
  --tl-branch: currentColor;
  --ring: currentColor;
  & .tl-title { color: inherit; font-weight: 650; }
  & .tl-time { color: inherit; }
  & .tl-glyph {
    background: var(--sidebar, var(--background)); color: var(--foreground);
    padding-block: 1px; border-radius: 50%;
  }
  & .tl-check input:not(:checked) + svg { border-color: color-mix(in srgb, currentColor 65%, transparent); }
  & .tl-link:focus-visible { outline: 2px solid currentColor; outline-offset: -2px; }
}
@media (hover:hover) {
  .tl-check input:hover:not(:checked) + svg {
    border-color: var(--success); background: color-mix(in srgb, var(--success) 13%, transparent);
  }
}
@media (pointer:coarse) {
  .tl-row, .tl-root .tl-head, .tl-top button, .tl-scope, .tl-search { min-height: 40px; }
  .tl-stream .tl-head { min-height: 34px; }
  .tl-top button { width: 40px; }
  .tl-check { width: 40px; }
  .tl-check svg { width: 17px; height: 17px; }
  .tl-root .tl-branch-toggle { min-height: 34px; min-width: 36px; justify-content: center; }
  .tl-root .tl-source { min-height: 38px; }
}
@media (forced-colors:active) {
  .tl-row:has(> .tl-link[aria-current="page"]) { outline: 2px solid Highlight; outline-offset: -2px; }
  .tl-check svg { border-color: ButtonText; }
  .tl-check input:checked + svg { stroke: ButtonText; }
}
.tl-notice {
  position: sticky; bottom: 4px; display: flex; align-items: center; gap: 8px;
  padding-left: 10px; margin-top: 6px; font-size: 12px; color: var(--popover-foreground);
  background: var(--popover); border: 1px solid var(--border); border-radius: var(--radius, 6px);
  box-shadow: var(--shadow-sm);
}
.tl-root .tl-notice button {
  padding: 9px 10px; font-weight: 600; color: var(--success-foreground, var(--success));
  background: none; border: 0; cursor: pointer;
}
.tl-notice button:hover { text-decoration: underline; }
.tl-empty { padding: 12px 8px; font-size: 12px; color: var(--muted-foreground); }
`;
