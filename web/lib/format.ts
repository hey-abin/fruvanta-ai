const dayMs = 86_400_000;

function startOfDay(d: Date) {
  return new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime();
}

export function timeOf(iso: string) {
  return new Date(iso).toLocaleTimeString("en-IN", { hour: "numeric", minute: "2-digit" }).toUpperCase();
}

/** "Today, 9:10 AM" · "Yesterday" · "2 days ago" */
export function relativeDay(iso: string, withTime = false) {
  const d = new Date(iso);
  const diff = Math.round((startOfDay(new Date()) - startOfDay(d)) / dayMs);
  if (diff <= 0) return withTime ? `Today, ${timeOf(iso)}` : "Today";
  if (diff === 1) return "Yesterday";
  return `${diff} days ago`;
}

export function shortDate(iso: string) {
  return new Date(iso).toLocaleDateString("en-GB", { day: "numeric", month: "short" });
}

export function scannedAgo(iso: string) {
  const mins = Math.round((Date.now() - new Date(iso).getTime()) / 60000);
  if (mins < 2) return "Scanned just now";
  if (mins < 60) return `Scanned ${mins} minutes ago`;
  return `Scanned ${relativeDay(iso, true).replace("Today, ", "today at ")}`;
}

export function rupees(n: number) {
  return `₹${n.toLocaleString("en-IN")}`;
}

export function plural(n: number, one: string, many = `${one}s`) {
  return `${n} ${n === 1 ? one : many}`;
}
