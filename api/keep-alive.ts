/**
 * Daily keep-alive (see "crons" in vercel.json): pings Supabase so the free
 * project is not paused for inactivity.
 *
 * Reads at most one profile id with the anon key. The bare /rest/v1/ root is not
 * used because Supabase answers it with 401 for anything but the service_role key,
 * without querying the database. Row-level security makes this return an empty list.
 */
const PING_PATH = "/rest/v1/profiles?select=id&limit=1";
const TIMEOUT_MS = 8000;

const json = (body: unknown, status: number) =>
  Response.json(body, { status, headers: { "Cache-Control": "no-store" } });

export async function GET(request: Request): Promise<Response> {
  const secret = process.env.CRON_SECRET;
  if (secret && request.headers.get("authorization") !== `Bearer ${secret}`) {
    return json({ ok: false, error: "Unauthorized" }, 401);
  }

  const url = process.env.SUPABASE_URL || process.env.VITE_SUPABASE_URL;
  const anonKey = process.env.SUPABASE_ANON_KEY || process.env.VITE_SUPABASE_ANON_KEY;
  if (!url || !anonKey) {
    return json({ ok: false, error: "Supabase URL or anon key is not configured" }, 500);
  }

  try {
    const response = await fetch(`${url.replace(/\/+$/, "")}${PING_PATH}`, {
      headers: { apikey: anonKey, Authorization: `Bearer ${anonKey}` },
      signal: AbortSignal.timeout(TIMEOUT_MS),
    });
    if (!response.ok) throw new Error(`Supabase responded with status ${response.status}`);
    return json({ ok: true, supabaseStatus: response.status, at: new Date().toISOString() }, 200);
  } catch (error) {
    return json({ ok: false, error: error instanceof Error ? error.message : String(error) }, 500);
  }
}
