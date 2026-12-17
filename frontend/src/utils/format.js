// Small text helpers shared across pages

// "Today", "Tomorrow", "In 4 days", "3 weeks ago": urgency in words, not just a date
export function whenInWords(iso) {
  if (!iso) return null;
  const day = 24 * 60 * 60 * 1000;
  const start = (d) => new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime();
  const diff = Math.round((start(new Date(iso)) - start(new Date())) / day);
  if (diff === 0) return "Today";
  if (diff === 1) return "Tomorrow";
  if (diff === -1) return "Yesterday";
  const abs = Math.abs(diff);
  const amount = abs < 14 ? `${abs} days` : abs < 60 ? `${Math.round(abs / 7)} weeks` : `${Math.round(abs / 30)} months`;
  return diff > 0 ? `In ${amount}` : `${amount} ago`;
}

export function shortDate(iso) {
  return iso ? new Date(iso).toLocaleDateString(undefined, { day: "numeric", month: "short", year: "numeric" }) : "TBA";
}

// Edit distance, stopping early once it is clearly too far
function distance(a, b, max) {
  if (Math.abs(a.length - b.length) > max) return max + 1;
  let prev = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i++) {
    const cur = [i];
    let best = i;
    for (let j = 1; j <= b.length; j++) {
      cur[j] = Math.min(prev[j] + 1, cur[j - 1] + 1, prev[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
      best = Math.min(best, cur[j]);
    }
    if (best > max) return max + 1;
    prev = cur;
  }
  return prev[b.length];
}

// Forgiving search: "amazn", "micro soft" and "sde1" still find what you meant
export function fuzzyMatch(query, ...fields) {
  const norm = (s) => String(s || "").toLowerCase().replace(/[^a-z0-9 ]/g, " ");
  const q = norm(query).trim();
  if (!q) return true;
  const text = norm(fields.join(" "));
  if (text.includes(q) || text.replace(/ /g, "").includes(q.replace(/ /g, ""))) return true;
  const words = text.split(/\s+/).filter(Boolean);
  return q.split(/\s+/).every((token) => {
    const max = token.length >= 6 ? 2 : token.length >= 3 ? 1 : 0;
    return words.some((w) => w.startsWith(token) || distance(token, w.slice(0, token.length + 1), max) <= max
      || distance(token, w, max) <= max);
  });
}
