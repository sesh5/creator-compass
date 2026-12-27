const compact = new Intl.NumberFormat("en", { notation: "compact", maximumFractionDigits: 1 });

/** 278700 -> "278.7K". Missing numbers read as "not known", never as zero. */
export function formatNumber(n: number | null | undefined): string {
  return n == null ? "–" : compact.format(n);
}

/** Views or size as a multiple: 1.71 -> "1.71×", 48.5 -> "48.5×", 217 -> "217×". */
export function formatTimes(n: number | null | undefined): string {
  if (n == null || !Number.isFinite(n)) return "–";
  if (n > 0 && n < 0.01) return "<0.01×";
  return `${n >= 100 ? Math.round(n).toLocaleString("en") : n >= 10 ? Number(n.toFixed(1)) : Number(n.toFixed(2))}×`;
}

export function formatDay(iso: string | null | undefined): string {
  if (!iso) return "–";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "–";
  const sameYear = d.getFullYear() === new Date().getFullYear();
  return d.toLocaleDateString("en-GB", {
    day: "numeric",
    month: "short",
    ...(sameYear ? {} : { year: "numeric" }),
  });
}

export function plural(n: number, one: string, many = `${one}s`): string {
  return `${n} ${n === 1 ? one : many}`;
}

export function errorText(e: unknown, fallback: string): string {
  return e instanceof Error && e.message ? e.message : fallback;
}

export const videoUrl = (id: string) => `https://www.youtube.com/watch?v=${id}`;
export const channelUrl = (id: string) => `https://www.youtube.com/channel/${id}`;
export const thumbUrl = (id: string) => `https://i.ytimg.com/vi/${id}/mqdefault.jpg`;

/** Quote every cell, and stop spreadsheets from running a title that starts like a formula. */
export function toCsv(rows: (string | number | null | undefined)[][]): string {
  return rows
    .map((r) =>
      r
        .map((c) => {
          const s = c == null ? "" : String(c);
          const safe = typeof c === "string" && /^[=+\-@\t\r]/.test(s) ? `'${s}` : s;
          return `"${safe.replace(/"/g, '""')}"`;
        })
        .join(","),
    )
    .join("\r\n");
}

export function downloadText(name: string, text: string, type = "text/csv") {
  // The byte order mark makes Excel read Tamil, Hindi and emoji titles correctly.
  const url = URL.createObjectURL(new Blob(["\uFEFF", text], { type: `${type};charset=utf-8` }));
  const a = document.createElement("a");
  a.href = url;
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

/** Prefill for the idea box when someone wants their own take on a video. */
export function ideaFrom(title: string, channel: string): string {
  return `My own version of "${title.slice(0, 180)}" by ${channel.slice(0, 60)}`;
}

/** Reads a count the way people write it: "1,200", "1.2K" and "3m" all work. Anything else is 0. */
export function parseSubs(text: string): number {
  const m = /^([\d.]+)([km]?)$/i.exec(text.replace(/[,\s]/g, ""));
  if (!m) return 0;
  const unit = { k: 1_000, m: 1_000_000 }[m[2].toLowerCase()] ?? 1;
  return Math.min(100_000_000, Math.round((Number(m[1]) || 0) * unit));
}

export function formatTime(iso: string): string {
  return new Date(iso).toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit" });
}

/** The heading a day gets in a list: Today, Yesterday, or the date. */
export function dayLabel(iso: string, now = new Date()): string {
  const day = (d: Date) => new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime();
  const days = Math.round((day(now) - day(new Date(iso))) / 86_400_000);
  if (days <= 0) return "Today";
  if (days === 1) return "Yesterday";
  return new Date(iso).toLocaleDateString("en-GB", {
    weekday: "long",
    day: "numeric",
    month: "long",
  });
}
