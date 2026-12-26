export const pairKey = (a, b) => [a.id, b.id].sort().join('|');

// Lowest total among active players, so newcomers don't get picked over and over to "catch up"
export const minTotal = (players) => {
  const totals = players.filter((p) => p.active).map(total);
  return totals.length ? Math.min(...totals) : 0;
};

export const total = (p) => p.base + p.asked + p.answered;

// Picks an asker and an answerer. Lower cost = fairer pair.
export function pickPair(players, pairs, round) {
  const active = players.filter((p) => p.active);
  if (active.length < 2) return null;

  const options = [];
  for (const a of active) {
    for (const b of active) {
      if (a.id === b.id) continue;
      const cost =
        1000 * (total(a) + total(b)) + // everyone gets a turn equally often
        100 * (a.asked - a.answered + b.answered - b.asked) + // alternate roles
        80 * (pairs[pairKey(a, b)] || 0) - // avoid repeating pairs
        10 * (Math.min(round - a.last, 20) + Math.min(round - b.last, 20)); // long waiters first
      options.push({ asker: a, answerer: b, cost });
    }
  }

  // Random choice among the almost equally fair pairs keeps it unpredictable
  const best = Math.min(...options.map((o) => o.cost));
  const top = options.filter((o) => o.cost <= best + 40);
  return top[Math.floor(Math.random() * top.length)];
}
