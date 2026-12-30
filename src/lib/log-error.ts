/**
 * What may be written to the server log for an unexpected error. Database errors carry the query's
 * values (customer names, emails, phones), so only the statement and the database's own code are kept.
 */
export function describeError(e: unknown): unknown {
  if (!e || typeof e !== "object" || !("params" in e)) return e;
  const q = e as { query?: unknown; cause?: { code?: unknown; constraint?: unknown; constraint_name?: unknown } };
  return {
    name: "DatabaseError",
    code: q.cause?.code ?? null,
    constraint: q.cause?.constraint ?? q.cause?.constraint_name ?? null,
    query: typeof q.query === "string" ? q.query.slice(0, 500) : null,
  };
}
