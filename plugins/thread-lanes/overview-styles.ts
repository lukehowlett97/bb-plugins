export const overviewStyles = `
.tl-root {
  container-type: inline-size;
  --tl-mute: var(--muted-foreground);
  --tl-line: color-mix(in srgb, var(--foreground) 11%, transparent);
  --tl-accent: light-dark(#6144ae, #cbb4ff);
  --tl-soft: color-mix(in srgb, var(--foreground) 4%, transparent);
  --tl-alert: light-dark(#b6402c, #ff9b85);
}
.tl-overview, .tl-chief { font-variant-numeric: tabular-nums; }
.tl-root .tl-top .tl-summary {
  display: flex; flex: 1; gap: 7px; padding: 0 4px; min-width: 0; color: inherit;
  font-weight: 625; font-size: 14px; letter-spacing: -.15px; white-space: nowrap;
}
.tl-summary > svg { color: var(--tl-mute); }
.tl-summary .tl-chev { margin-left: auto; }
.tl-root .tl-top .tl-clear { width: auto; padding: 0 5px; font-size: 12px; color: var(--tl-accent); }
.tl-root .tl-overview:has(.tl-summary[aria-expanded=false]) { padding-bottom: 3px; }
.tl-mini { margin-left: auto; display: flex; gap: 8px; }
.tl-mini + .tl-chev { margin-left: 0; }
.tl-flag { display: inline-flex; align-items: center; gap: 5px; color: var(--tl-tone, var(--tl-mute)); font-size: 17px; font-weight: 635; }
.tl-mini .tl-flag { gap: 3px; font-size: 12px; }
.tl-mini .tl-flag svg { width: 13px; height: 13px; }
.tl-stats {
  --tl-tone: var(--tl-mute);
  display: grid; grid-template-columns: repeat(4, minmax(0,1fr)); overflow: hidden;
  border-radius: 10px; margin: 4px 0 2px; background: var(--tl-soft); border: 1px solid var(--tl-line);
}
.tl-root .tl-stats button {
  min-width: 0; position: relative; height: 54px; display: grid; justify-items: center; align-content: center;
  color: var(--tl-mute); font-size: 11.5px; gap: 3px; border-radius: 0; line-height: 1.2;
}
.tl-stats button:not(:nth-child(4n+1))::before, .tl-stats button:nth-child(n+5)::after {
  position: absolute; content: ""; background: var(--tl-line);
}
.tl-stats button::before { width: 1px; top: 18%; height: 64%; left: 0; }
.tl-stats button::after { top: 0; height: 1px; left: 0; right: 0; }
.tl-root .tl-stats button[aria-pressed=true] {
  background: color-mix(in srgb, var(--tl-tone) 14%, transparent); border-radius: 8px;
  box-shadow: inset 0 0 0 1.5px color-mix(in srgb, var(--tl-tone) 80%, transparent); color: var(--foreground);
}
.tl-root .tl-stats button:disabled { opacity: .65; cursor: default; background: none; }
.tl-picker {
  position: relative; display: flex; align-items: center; width: fit-content; gap: 5px; min-height: 29px;
  margin: 4px 0 2px; color: var(--tl-mute); font-size: 12px; font-weight: 540; border-radius: 6px;
}
.tl-picker:hover { color: inherit; }
.tl-picker select { position: absolute; inset: 0; width: 100%; height: 100%; opacity: 0; cursor: pointer; }
.tl-chips { display: flex; gap: 5px; align-items: center; margin-bottom: 3px; }
.tl-chips[data-wrap=true] { flex-wrap: wrap; }
.tl-root .tl-chips button {
  border: 1px solid var(--tl-line); min-width: 0; max-width: 100%; border-radius: 20px;
  display: flex; align-items: center; gap: 4px; padding: 4px 9px; min-height: 28px; font-size: 12px;
}
.tl-root .tl-chips button:first-child, .tl-chips .tl-more { flex: none; }
.tl-chips .tl-icon { width: 13px; height: 13px; }
.tl-root .tl-chips .tl-more { color: var(--tl-mute); padding-inline: 7px; }
.tl-root .tl-chips button[aria-pressed=true] {
  color: var(--tl-accent); border-color: color-mix(in srgb,currentColor 42%,transparent);
  background: color-mix(in srgb, currentColor 13%, transparent); font-weight: 600;
}
.tl-chief {
  margin: 3px 5px 6px; border-radius: 11px; overflow: hidden;
  border: 1px solid color-mix(in srgb,var(--tl-accent) 26%,transparent);
  background: linear-gradient(105deg, #9259ff28, #9472dd13), var(--tl-soft);
}
.tl-sources { display: grid; grid-template-columns: minmax(0,1fr); }
.tl-sources[data-inboxes=true] { grid-template-columns: minmax(0,1fr) 19% 19%; }
.tl-chief-main { position: relative; min-width: 0; --tl-left: 58px; }
.tl-root .tl-chief-link {
  display: flex; align-items: center; gap: 9px; padding: 0 0 0 11px; height: 64px;
  color: inherit; text-decoration: none; border-radius: 8px; white-space: nowrap;
}
.tl-chief-main[data-current=true] { background: color-mix(in srgb, var(--primary) 17%, transparent); }
.tl-root .tl-sources button { border-radius: 0; }
.tl-chief-main:hover, .tl-root .tl-chief button:hover, .tl-decision:hover { background: var(--tl-soft); }
.tl-sources .tl-chief-main[data-open=true], .tl-root .tl-inbox[aria-expanded=true] {
  box-shadow: inset 0 -2px var(--tl-accent); background: var(--tl-soft);
}
.tl-compass {
  position: relative; flex: none; display: grid; place-items: center; width: 38px; height: 38px; border-radius: 50%;
  background: radial-gradient(circle at 30% 20%, #675396, #38295c 80%); box-shadow: inset 0 0 0 1px #ccacff49;
}
.tl-compass svg { width: 82%; height: 82%; fill: none; stroke-width: 1.4; }
.tl-compass[data-unread=true]::after {
  position: absolute; right: 0; bottom: 0; content: ""; width: 10px; height: 10px;
  background: #5098ff; border-radius: 50%; border: 2px solid #292040;
}
.tl-chief-title {
  display: flex; align-items: center; gap: 6px; font-size: 14px; font-weight: 650;
  letter-spacing: -.15px; margin-bottom: 21px; line-height: 18px;
}
.tl-chief-title .tl-icon { color: var(--tl-accent); width: 13px; height: 13px; }
.tl-root .tl-sources .tl-decisions {
  position: absolute; left: var(--tl-left); bottom: 4px; right: 0; height: 29px;
  display: flex; align-items: center; gap: 6px; color: var(--tl-mute); font-size: 11.8px;
  white-space: nowrap; border-radius: 6px;
}
.tl-decisions strong { font-weight: 565; color: var(--tl-alert); }
.tl-decisions strong[data-clear=true] { color: var(--success-foreground, var(--tl-mute)); }
.tl-decisions .tl-chev { margin-left: auto; margin-right: 8px; }
.tl-decisions::after { content: ""; position: absolute; right: 0; bottom: 0; width: 27px; height: 52px; }
.tl-root .tl-inbox {
  position: relative; display: grid; justify-items: center; align-content: center; gap: 3px;
  color: var(--tl-mute); font-size: 11.5px;
}
.tl-inbox::before { content: ""; width: 1px; position: absolute; left: 0; top: 20%; height: 60%; background: var(--tl-line); }
.tl-inbox > span { display: flex; align-items: center; gap: 5px; font-size: 16px; line-height: 20px; color: var(--foreground); font-weight: 630; }
.tl-inbox svg { width: 17px; height: 17px; stroke: none; }
.tl-updates {
  margin: 0 8px; border-top: 1px solid var(--tl-line); padding: 4px 0; max-height: min(32vh, 245px);
  overflow-y: auto; font-size: 12px; scrollbar-width: thin;
}
.tl-updates p { margin: 5px; overflow-wrap: anywhere; }
.tl-decision, .tl-root .tl-preview {
  display: grid; grid-template-columns: 22px minmax(0,1fr) auto; gap: 3px 8px; padding: 7px 6px;
  width: 100%; align-items: center; font-size: 12.5px; text-align: left; color: inherit; text-decoration: none;
  border-radius: 7px; box-sizing: border-box;
}
.tl-decision small, .tl-caption { color: var(--tl-mute); font-size: 11.5px; }
.tl-decision > svg:first-child { color: var(--tl-alert); }
.tl-decision .tl-title { display: block; }
.tl-caption { display: flex; align-items: center; gap: 5px; justify-content: space-between; padding: 5px; }
.tl-root .tl-caption button, .tl-detail a { color: var(--tl-accent); padding: 3px; }
.tl-root .tl-preview { grid-template-columns: 8px minmax(0,1fr) auto; }
.tl-dot { width: 6px; height: 6px; border-radius: 50%; }
.tl-dot[data-new=true] { background: light-dark(#2466c4,#84b4ff); }
.tl-subject { grid-column: 2/4; color: var(--tl-mute); font-size: 12px; overflow: hidden; white-space: nowrap; text-overflow: ellipsis; }
.tl-preview[aria-expanded=true] .tl-subject { white-space: normal; overflow-wrap: anywhere; }
.tl-detail { margin: 0 8px 6px 19px; }
@container (max-width: 390px) {
  .tl-ago { display: none; }
}
@container (max-width: 375px) {
  .tl-chief { margin-inline: 2px; }
  .tl-overview { padding-inline: 2px; }
  .tl-root .tl-chips button { padding-inline: 7px; font-size: 11.5px; }
  .tl-root .tl-inbox > span { gap: 4px; font-size: 15px; }
}
@container (max-width: 335px) {
  .tl-chief-main { --tl-left: 45px; }
  .tl-root .tl-chief-link { padding-left: 7px; gap: 6px; }
  .tl-compass { width: 32px; height: 32px; }
  .tl-chief-title { font-size: 13px; gap: 4px; }
  .tl-root .tl-sources .tl-decisions { font-size: 11px; gap: 4px; }
  .tl-root .tl-stats button { font-size: 11px; }
  .tl-flag { font-size: 16px; gap: 4px; }
  .tl-root .tl-top .tl-summary { font-size: 13px; gap: 4px; }
  .tl-mini { gap: 5px; }
  .tl-root .tl-mini .tl-flag { font-size: 11px; gap: 2px; }
  .tl-top button { width: 26px; }
  .tl-root .tl-inbox > span { gap: 3px; font-size: 13px; }
  .tl-inbox svg { width: 14px; height: 14px; }
}
@container (max-width: 294px) {
  .tl-root .tl-stats button { font-size: 10.5px; letter-spacing: -.2px; }
  .tl-summary > svg:first-child, .tl-decisions .tl-chev, .tl-chief-title .tl-icon { display: none; }
  .tl-root .tl-inbox > span { font-size: 12px; }
  .tl-root .tl-inbox { font-size: 10.5px; }
}
@container (max-width: 270px) {
  .tl-decisions[data-many=true] .tl-age { display: none; }
  .tl-mini { gap: 3px; }
  .tl-mini .tl-flag svg { width: 11px; height: 11px; }
}
@container (max-width: 244px) {
  .tl-compass, .tl-mini .tl-flag svg { display: none; }
  .tl-chief-main { --tl-left: 7px; }
  .tl-stats { grid-template-columns: repeat(2, minmax(0, 1fr)); }
  .tl-root .tl-inbox > span { flex-direction: column; gap: 0; }
  .tl-mini { gap: 7px; }
}
@media (pointer:coarse) {
  .tl-root .tl-chips button { min-height: 34px; }
  .tl-root .tl-top button { min-height: 36px; }
}
`;
