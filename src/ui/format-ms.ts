/** A step's time, as short as it can be read: 0.4 → "<1 ms", 4.25 → "4.3 ms", 5 → "5 ms", 61.4 → "61 ms". */
export function formatMs(ms: number) {
  if (ms < 1) return '<1 ms'
  return ms < 10 ? `${Number(ms.toFixed(1))} ms` : `${Math.round(ms)} ms`
}
