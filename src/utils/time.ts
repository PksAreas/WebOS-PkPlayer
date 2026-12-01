export function formatClock(ms: number): string {
  const d = new Date(ms);
  const hh = String(d.getHours()).padStart(2, '0');
  const mm = String(d.getMinutes()).padStart(2, '0');
  return `${hh}:${mm}`;
}

export function formatTimeRange(startMs: number, endMs: number): string {
  return `${formatClock(startMs)} - ${formatClock(endMs)}`;
}

export function formatRemaining(endMs: number, nowMs = Date.now()): string {
  const mins = Math.max(0, Math.round((endMs - nowMs) / 60_000));
  if (mins >= 60) {
    const h = Math.floor(mins / 60);
    const m = mins % 60;
    return `${h}h ${m}min restantes`;
  }
  return `${mins} min restantes`;
}
