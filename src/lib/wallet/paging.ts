/**
 * Reads every row. The database API returns at most 1,000 rows per request and says nothing about the rest,
 * which once made the charts silently stop at the oldest 1,000 wallets and transactions.
 */
export const PAGE = 1000;
export async function allRows<T>(page: (from: number, to: number) => PromiseLike<{ data: T[] | null; error: unknown }>, max = 200_000): Promise<T[]> {
  const out: T[] = [];
  for (let from = 0; from < max; from += PAGE) {
    const { data, error } = await page(from, from + PAGE - 1);
    if (error) throw new Error("could not read all rows");
    out.push(...(data ?? []));
    if (!data || data.length < PAGE) break;
  }
  return out;
}
