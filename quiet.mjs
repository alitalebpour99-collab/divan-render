// The hours in which this worker draws nothing (ops rules, 11 Dec 2026): 16:30–18:30 UTC is Manshur's Reel window and
// the busiest time on the shared host. A Reel is not started inside such a window, nor so close before it that it
// could still be drawing when the window opens (QUIET_LEAD_MINUTES, 30 by default: the server's own stall limit for
// a Reel); a render that is still running when a window opens is given up and offered again afterwards.
//   QUIET_UTC="16:30-18:30"            the windows, UTC, comma separated; "off" for none
//   QUIET_LEAD_MINUTES=30              no new Reel this long before a window

const hm = (s) => {
  const m = /^(\d{1,2}):(\d{2})$/.exec(s.trim());
  return m ? Number(m[1]) * 60 + Number(m[2]) : NaN;
};

/** The windows as [from, to] in minutes of the UTC day; a window may run past midnight (to < from). */
export function windows(spec = "16:30-18:30") {
  if (!spec || spec.trim() === "off") return [];
  return spec
    .split(",")
    .map((w) => w.split("-").map(hm))
    .filter((w) => w.length === 2 && w.every(Number.isFinite));
}

const inside = (m, [a, b]) => (a <= b ? m >= a && m < b : m >= a || m < b);

/**
 * The window that keeps a new Reel from starting at `t` (inside it, or opening within `leadMin` minutes), as "HH:MM-HH:MM";
 * null when a Reel may start.
 */
export function quietFor(t = new Date(), spec = process.env.QUIET_UTC ?? "16:30-18:30", leadMin = Number(process.env.QUIET_LEAD_MINUTES ?? 30)) {
  const m = t.getUTCHours() * 60 + t.getUTCMinutes();
  const lead = Math.max(0, Number.isFinite(leadMin) ? leadMin : 30);
  for (const w of windows(spec)) {
    const [a, b] = w;
    if (inside(m, w) || inside((m + lead) % 1440, [a, b]) || (lead > 0 && inside(a, [m, (m + lead) % 1440]))) {
      const f = (x) => `${String(Math.floor(x / 60)).padStart(2, "0")}:${String(x % 60).padStart(2, "0")}`;
      return `${f(a)}-${f(b)}`;
    }
  }
  return null;
}

/** True while `t` is inside a window itself (no lead): a render still running then is given up. */
export function inQuiet(t = new Date(), spec = process.env.QUIET_UTC ?? "16:30-18:30") {
  const m = t.getUTCHours() * 60 + t.getUTCMinutes();
  return windows(spec).some((w) => inside(m, w));
}
