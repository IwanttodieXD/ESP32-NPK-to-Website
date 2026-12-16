/** Frontend status helpers. Statuses always come from real API timestamps. */
export function readingStatus(timestamp, thresholdMs) {
  if (!timestamp) return 'waiting_for_data';
  const time = new Date(timestamp).getTime();
  if (Number.isNaN(time)) return 'waiting_for_data';
  return Date.now() - time <= thresholdMs ? 'online' : 'stale';
}

export function isStale(timestamp, thresholdMs) {
  if (!timestamp) return false;
  const time = new Date(timestamp).getTime();
  if (Number.isNaN(time)) return false;
  return Date.now() - time > thresholdMs;
}
