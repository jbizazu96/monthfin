/** The widest space one month takes on a bar chart, so a few months don't make huge bars. */
export const MAX_MONTH_SLOT = 90;

/**
 * How wide to draw a month bar chart and how much room to leave at each end (victory-native's
 * domainPadding). The library sizes each month's bars from the chart's whole width, so with few
 * months they grew huge and the first and last were cut off at the edges. The chart is kept to
 * at most `MAX_MONTH_SLOT` a month (centered in its card), and each end leaves room for half a
 * month's bars.
 */
export function barChartLayout(
  width: number,
  months: number,
  betweenGroupPadding: number,
  min: number,
): { chartWidth: number; side: number } {
  const count = Math.max(1, months);
  const chartWidth = width > 0 ? Math.min(width, count * MAX_MONTH_SLOT) : width;
  const half = ((1 - betweenGroupPadding) * chartWidth) / (2 * count);
  return { chartWidth, side: Math.max(min, Math.ceil(half)) };
}
