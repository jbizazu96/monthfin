/**
 * Writes are not awaited (they queue offline), so a rejected write is only seen here.
 * Log the error code and where it happened, never the data: no financial data in logs.
 */
export function reportWriteError(where: string) {
  return (error: unknown) => {
    const code =
      error && typeof error === 'object' && 'code' in error
        ? String((error as { code: unknown }).code)
        : 'unknown';
    if (__DEV__) console.warn(`[MonthFin] write failed in ${where}: ${code}`);
  };
}
