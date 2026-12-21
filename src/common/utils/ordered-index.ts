/** id → 0-based position in an ordered collection (missing ids get -1 from `indexOf`). */
export function orderedIndex(rows: { id: string }[]) {
  const positions = new Map(rows.map((row, i) => [row.id, i]));
  return { total: rows.length, indexOf: (id: string) => positions.get(id) ?? -1 };
}
