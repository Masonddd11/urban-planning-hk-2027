/**
 * In-memory sliding-window limiter for the costly AI routes.
 *
 * This is deliberately simple and per-instance: it protects a local demo or a
 * single server from runaway spend. A multi-instance deployment needs a shared
 * store (Upstash/Postgres) before it can be called production rate limiting.
 */

type Window = { count: number; resetAt: number };

const WINDOWS = new Map<string, Window>();

const LIMIT = 12;
const WINDOW_MS = 60_000;

function clientKey(request: Request) {
  const forwarded = request.headers.get("x-forwarded-for");
  if (forwarded) return forwarded.split(",")[0]?.trim() ?? "unknown";
  return request.headers.get("x-real-ip") ?? "local";
}

export function checkRateLimit(
  request: Request,
  bucket: string,
): { ok: true } | { ok: false; retryAfter: number } {
  const now = Date.now();
  const key = `${bucket}:${clientKey(request)}`;
  const existing = WINDOWS.get(key);

  if (!existing || existing.resetAt <= now) {
    WINDOWS.set(key, { count: 1, resetAt: now + WINDOW_MS });
    return { ok: true };
  }

  if (existing.count >= LIMIT) {
    return {
      ok: false,
      retryAfter: Math.max(1, Math.ceil((existing.resetAt - now) / 1000)),
    };
  }

  existing.count += 1;
  return { ok: true };
}
