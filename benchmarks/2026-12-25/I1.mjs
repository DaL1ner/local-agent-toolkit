export function mergeIntervals(intervals) {
  if (!intervals || intervals.length === 0) {
    return [];
  }

  const sorted = intervals
    .map(([start, end]) => [start, end])
    .sort((a, b) => {
      if (a[0] !== b[0]) {
        return a[0] < b[0] ? -1 : 1;
      }
      if (a[1] !== b[1]) {
        return a[1] < b[1] ? -1 : 1;
      }
      return 0;
    });

  const merged = [];

  for (const [start, end] of sorted) {
    const last = merged[merged.length - 1];

    if (last && start <= last[1]) {
      if (end > last[1]) {
        last[1] = end;
      }
    } else {
      merged.push([start, end]);
    }
  }

  return merged;
}
