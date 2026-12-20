/** Friend count = experience. Level n spans (n-1)² … n²-1 friends (1, 2-4→L2.. etc). */
export function levelFor(friends: number) {
  const level = 1 + Math.floor(Math.sqrt(Math.max(0, friends)));
  const base = (level - 1) ** 2, next = level ** 2;
  return { level, friends, nextAt: next, progress: Math.min(1, (friends - base) / (next - base)) };
}
