import { experimental_Icon as Icon } from "@get-bb/plugin-sdk/app";

// BB's icon set varies by release. Draw the lane and fold glyphs that
// otherwise resolve to the host's generic bolt on 0.52.
const paths: Record<string, string> = {
  Layers: "m12 2 10 5-10 5L2 7l10-5ZM2 12l10 5 10-5M2 17l10 5 10-5",
  Filter: "M3 6h18M6 12h12M10 18h4",
  Check: "m5 12 4.5 4.5L19 7",
  Activity: "M3 12h4l3-8 4 16 3-8h4",
  MessageCircleWarning: "M21 11a9 9 0 0 1-13 8l-5 2 1.6-5.1A9 9 0 1 1 21 11ZM12 7v5m0 3v.1",
  History: "M4 11a8 8 0 1 1 2 7M4 5v6h6M12 8v5l3 2",
  List: "M4 6h16M4 12h16M4 18h10",
  Branch: "M6 8v8m0-3c7 0 12 0 12-5M3 5a3 3 0 1 0 6 0 3 3 0 1 0-6 0M3 19a3 3 0 1 0 6 0 3 3 0 1 0-6 0M15 5a3 3 0 1 0 6 0 3 3 0 1 0-6 0",
  ParkingSquare: "M5 3h14q2 0 2 2v14q0 2-2 2H5q-2 0-2-2V5q0-2 2-2ZM10 17V7h3a3 3 0 0 1 0 6h-3",
  ChevronsUpDown: "m6 9 6-6 6 6M6 15l6 6 6-6",
  ChevronsDownUp: "m6 3 6 6 6-6M6 21l6-6 6 6",
};

export function LaneIcon({ name }: { name: string }) {
  return paths[name] ? (
    <svg className="tl-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor"
      strokeLinecap="round" strokeLinejoin="round" strokeWidth="1.9" aria-hidden>
      <path d={paths[name]} />
    </svg>
  ) : <Icon name={name} className="tl-icon" aria-hidden />;
}

export function Compass() {
  return (
    <svg viewBox="0 0 36 36">
    <circle cx="18" cy="18" r="15" stroke="#cfbbff" opacity=".7"/>
    <path d="M18 3v3m0 24v3M3 18h3m24 0h3" stroke="#e6d6ff"/>
    <path d="M26.5 9.5 21 21 9.5 26.5 15 15Z" fill="#ae89fd" stroke="#efe6ff"/>
    <path d="M26.5 9.5 21 21l-6-6Z" fill="#f5edff" stroke="none"/>
    <circle cx="18" cy="18" r="1.6" fill="#48336c" stroke="none"/>
    </svg>
  );
}

export function SlackLogo() {
  return (
    <svg viewBox="0 0 28 28" aria-hidden="true" focusable="false">
    <g fill="#36c5f0"><rect x="1" y="7.5" width="12.5" height="5.7" rx="2.85"/><path d="M13.5 6.5h-2.85a2.85 2.85 0 1 1 2.85-2.85Z"/></g>
    <g transform="rotate(90 14 14)" fill="#2eb67d"><rect x="1" y="7.5" width="12.5" height="5.7" rx="2.85"/><path d="M13.5 6.5h-2.85a2.85 2.85 0 1 1 2.85-2.85Z"/></g>
    <g transform="rotate(180 14 14)" fill="#ecb22e"><rect x="1" y="7.5" width="12.5" height="5.7" rx="2.85"/><path d="M13.5 6.5h-2.85a2.85 2.85 0 1 1 2.85-2.85Z"/></g>
    <g transform="rotate(270 14 14)" fill="#e01e5a"><rect x="1" y="7.5" width="12.5" height="5.7" rx="2.85"/><path d="M13.5 6.5h-2.85a2.85 2.85 0 1 1 2.85-2.85Z"/></g>
    </svg>
  );
}

export function GmailLogo() {
  return (
    <svg viewBox="0 0 28 28" aria-hidden="true" focusable="false">
    <path fill="#4285f4" d="M1 10v12q0 2 2 2h4V14Z"/>
    <path fill="#34a853" d="M27 10v12q0 2-2 2h-4V14Z"/>
    <path fill="#ea4335" d="M7 6.5 14 12l7-5.5V14l-7 5.3L7 14Z"/>
    <path fill="#cc3830" d="M1 10V7.6C1 4.6 3.6 4 5.2 5.2L7 6.5V14Z"/>
    <path fill="#fbbc04" d="M27 10V7.6C27 4.6 24.4 4 22.8 5.2L21 6.5V14Z"/>
    </svg>
  );
}
