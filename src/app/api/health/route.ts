export const dynamic = "force-dynamic";
export const runtime = "nodejs";

/**
 * Liveness probe for the Railway healthcheck (service setting `healthcheckPath: /api/health`).
 *
 * Railway only switches traffic to a new deployment once this path answers 200. The route did not
 * exist, so every deploy after the healthcheck was turned on built cleanly, started, answered 404
 * and was marked failed (28 September 2026). It reads nothing and calls nothing but its own build
 * id: Ward Flow runs on synthetic data, so "the server is up and routing" is the whole of its health.
 */
/**
 * Item 12 (30 Nov 2026 rulings, reliability R1): the commit this service was built from, as Railway
 * sets it, so the release check can compare every service with `live` without a Railway key. A
 * full commit id or nothing; it names code, never a person or a record.
 */
function buildId(): string | undefined {
  const id = process.env.RAILWAY_GIT_COMMIT_SHA?.trim().toLowerCase();
  return id && /^[0-9a-f]{40}$/.test(id) ? id : undefined;
}

export function GET() {
  const build = buildId();
  return Response.json(build ? { status: "ok", build } : { status: "ok" }, {
    headers: {
      "Cache-Control": "no-store",
      "X-Content-Type-Options": "nosniff",
    },
  });
}
