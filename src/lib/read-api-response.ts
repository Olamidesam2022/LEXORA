export async function readApiResponse<T = Record<string, unknown>>(response: Response): Promise<T> {
  const raw = await response.text();
  let payload: Record<string, unknown> | null = null;
  if (raw.trim()) {
    try {
      payload = JSON.parse(raw) as Record<string, unknown>;
    } catch {
      const readable = raw.replace(/<[^>]*>/g, " ").replace(/\s+/g, " ").trim().slice(0, 240);
      if (!response.ok) throw new Error(readable || `Request failed (${response.status})`);
      throw new Error(`The API returned a non-JSON response (${response.status}).`);
    }
  }
  if (!response.ok) {
    const message = typeof payload?.error === "string"
      ? payload.error
      : raw.trim()
        ? `Request failed (${response.status}): ${raw.replace(/<[^>]*>/g, " ").replace(/\s+/g, " ").trim().slice(0, 240)}`
        : `Request failed (${response.status}): the API returned an empty response. Check the API server or proxy logs.`;
    throw new Error(message);
  }
  if (!raw.trim()) return {} as T;
  return payload as T;
}
