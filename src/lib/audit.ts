import { apiFetch } from "@/lib/api-fetch";

export async function writeAuditLog(input: {
  action: "CREATE" | "UPDATE" | "DELETE" | "VIEW" | "DOWNLOAD";
  performedBy: string;
  targetId?: string;
  resource: string;
  details: string;
}) {
  const response = await apiFetch("/api/audit-logs", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      action: input.action,
      target_id: input.targetId || null,
      resource: input.resource,
      details: input.details,
    }),
  });
  if (!response.ok) {
    const payload = await response.json().catch(() => null);
    throw new Error(payload?.error || "Unable to write audit log");
  }
}
