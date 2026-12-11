import { FormEvent, useCallback, useEffect, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/contexts/AuthContext";
import { toast } from "sonner";

type CommentRow = { id: string; content: string; created_by: string | null; created_at: string; edited_at: string | null; is_legacy: boolean; legacy_label: string | null };
type DirectiveRow = { id: string; title: string; instructions: string; priority: string; due_at: string | null; status: string; unable_reason: string | null; created_at: string };
type AttachmentRow = { id: string; name: string; storage_path: string; mime_type: string; size_bytes: number; comment_id: string | null; directive_id: string | null };
type ProfileRow = { id: string; full_name: string; email: string };
type DirectiveAssigneeRow = { directive_id: string; user_id: string };

export function CaseThread({ matterId }: { matterId: string }) {
  const { user, role } = useAuth();
  const [comments, setComments] = useState<CommentRow[]>([]);
  const [directives, setDirectives] = useState<DirectiveRow[]>([]);
  const [attachments, setAttachments] = useState<AttachmentRow[]>([]);
  const [directiveAssignees, setDirectiveAssignees] = useState<DirectiveAssigneeRow[]>([]);
  const [profiles, setProfiles] = useState<ProfileRow[]>([]);
  const [assignees, setAssignees] = useState<string[]>([]);
  const [attachmentTarget, setAttachmentTarget] = useState("");
  const [content, setContent] = useState("");
  const [directiveTitle, setDirectiveTitle] = useState("");
  const [instructions, setInstructions] = useState("");
  const [dueAt, setDueAt] = useState("");
  const [priority, setPriority] = useState("normal");
  const [isAdmin, setIsAdmin] = useState(false);

  const refresh = useCallback(async () => {
    const [commentResult, directiveResult] = await Promise.all([
      supabase.from("case_comments").select("id,content,created_by,created_at,edited_at,is_legacy,legacy_label").eq("matter_id", matterId).order("created_at"),
      supabase.from("case_directives").select("id,title,instructions,priority,due_at,status,unable_reason,created_at").eq("matter_id", matterId).order("created_at", { ascending: false }),
    ]);
    if (commentResult.error) toast.error(commentResult.error.message); else setComments(commentResult.data || []);
    if (directiveResult.error) toast.error(directiveResult.error.message); else setDirectives(directiveResult.data || []);
    const { data: files, error: filesError } = await supabase.from("case_attachments").select("id,name,storage_path,mime_type,size_bytes,comment_id,directive_id").eq("matter_id", matterId).order("created_at", { ascending: false });
    if (filesError) toast.error(filesError.message); else setAttachments(files || []);
    const directiveIds = (directiveResult.data || []).map(row => row.id);
    if (directiveIds.length) {
      const { data: assignments, error: assignmentError } = await supabase.from("case_directive_assignees").select("directive_id,user_id").in("directive_id", directiveIds);
      if (assignmentError) toast.error(assignmentError.message); else setDirectiveAssignees(assignments || []);
    } else setDirectiveAssignees([]);
  }, [matterId]);

  useEffect(() => { void refresh(); }, [refresh]);
  useEffect(() => { setIsAdmin(role === "operations_manager" || role === "managing_partner"); }, [role]);
  useEffect(() => {
    if (!isAdmin) return;
    void (async () => {
      const { data: matter } = await supabase.from("matters").select("client_id").eq("id", matterId).maybeSingle();
      const { data: client } = matter?.client_id ? await supabase.from("clients").select("assigned_to").eq("id", matter.client_id).maybeSingle() : { data: null };
      const { data } = await supabase.from("profiles").select("id,full_name,email,role").eq("status", "approved");
      setProfiles((data || []).filter(profile => profile.role === "operations_manager" || profile.role === "managing_partner" || profile.id === client?.assigned_to));
    })();
  }, [isAdmin, matterId]);

  const addComment = async (event: FormEvent) => {
    event.preventDefault();
    if (!user || !content.trim()) return;
    const { error } = await supabase.from("case_comments").insert({ matter_id: matterId, content: content.trim(), created_by: user.id });
    if (error) toast.error(error.message); else { setContent(""); await refresh(); }
  };

  const editComment = async (comment: CommentRow) => {
    const next = window.prompt("Edit comment", comment.content);
    if (next === null || !next.trim()) return;
    const { error } = await supabase.from("case_comments").update({ content: next.trim(), edited_at: new Date().toISOString() }).eq("id", comment.id);
    if (error) toast.error(error.message); else await refresh();
  };

  const addDirective = async (event: FormEvent) => {
    event.preventDefault();
    if (!user || !directiveTitle.trim() || !instructions.trim()) return;
    if (assignees.length === 0) return toast.error("Select at least one directive assignee.");
    const { error } = await supabase.rpc("issue_case_directive", { target_matter: matterId, directive_title: directiveTitle.trim(), directive_instructions: instructions.trim(), directive_priority: priority, directive_due_at: dueAt ? new Date(dueAt).toISOString() : null, assignee_ids: assignees });
    if (error) toast.error(error.message); else { setDirectiveTitle(""); setInstructions(""); setDueAt(""); setAssignees([]); await refresh(); }
  };

  const uploadAttachment = async (file?: File) => {
    if (!file || !user) return;
    const allowed = ["application/pdf", "application/vnd.openxmlformats-officedocument.wordprocessingml.document", "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet", "image/jpeg", "image/png"];
    if (!allowed.includes(file.type) || file.size > 20 * 1024 * 1024) return toast.error("Choose a PDF, DOCX, XLSX, JPG, or PNG file up to 20 MB.");
    const id = crypto.randomUUID();
    const path = `${user.id}/${matterId}/${id}/${file.name.replace(/[\\/]/g, "_")}`;
    const { error: uploadError } = await supabase.storage.from("lexora-case-files").upload(path, file, { contentType: file.type, upsert: false });
    if (uploadError) return toast.error(uploadError.message);
    const [comment_id, directive_id] = attachmentTarget.startsWith("comment:") ? [attachmentTarget.slice(8), null] : attachmentTarget.startsWith("directive:") ? [null, attachmentTarget.slice(10)] : [null, null];
    const { error } = await supabase.from("case_attachments").insert({ matter_id: matterId, comment_id, directive_id, name: file.name, storage_path: path, mime_type: file.type, size_bytes: file.size, uploaded_by: user.id });
    if (error) { await supabase.storage.from("lexora-case-files").remove([path]); return toast.error(error.message); }
    await refresh();
  };

  const openAttachment = async (attachment: AttachmentRow) => {
    const { data, error } = await supabase.storage.from("lexora-case-files").createSignedUrl(attachment.storage_path, 60);
    if (error) toast.error(error.message); else if (data?.signedUrl) window.open(data.signedUrl, "_blank", "noopener,noreferrer");
  };

  const setDirectiveStatus = async (directive: DirectiveRow, status: string) => {
    const unable_reason = status === "unable_to_comply" ? window.prompt("Reason you are unable to comply")?.trim() : null;
    if (status === "unable_to_comply" && !unable_reason) return;
    const { error } = await supabase.from("case_directives").update({ status, unable_reason, updated_at: new Date().toISOString() }).eq("id", directive.id);
    if (error) toast.error(error.message); else await refresh();
  };

  return <section className="mt-6 space-y-6 border-t pt-5">
    <div><h3 className="mb-3 text-lg font-semibold">Case comments</h3>
      <form onSubmit={addComment} className="flex gap-2"><textarea className="min-h-20 flex-1 rounded-md border bg-background p-2" value={content} onChange={e => setContent(e.target.value)} placeholder="Write a comment…"/><button className="rounded-md bg-primary px-4 text-primary-foreground">Comment</button></form>
      <div className="mt-3 space-y-3">{comments.map(comment => <article key={comment.id} className="rounded-md border p-3">
        {comment.legacy_label && <span className="mb-1 block text-xs font-semibold text-muted-foreground">{comment.legacy_label}</span>}
        <p className="whitespace-pre-wrap text-sm">{comment.content}</p><div className="mt-2 flex items-center gap-2 text-xs text-muted-foreground">{new Date(comment.created_at).toLocaleString()} {comment.edited_at && <span>edited</span>}
          {!comment.is_legacy && comment.created_by === user?.id && !comment.edited_at && Date.now() - new Date(comment.created_at).getTime() < 900000 && <button onClick={() => void editComment(comment)} className="underline">Edit</button>}</div>
      </article>)}</div>
    </div>
    <div><h3 className="mb-3 text-lg font-semibold">Directives</h3>
      {isAdmin && <form onSubmit={addDirective} className="mb-4 grid gap-2 rounded-md border p-3 md:grid-cols-2">
        <input className="rounded-md border bg-background p-2" value={directiveTitle} onChange={e => setDirectiveTitle(e.target.value)} placeholder="Directive title" required/>
        <select className="rounded-md border bg-background p-2" value={priority} onChange={e => setPriority(e.target.value)}><option value="low">Low</option><option value="normal">Normal</option><option value="high">High</option><option value="urgent">Urgent</option></select>
        <textarea className="rounded-md border bg-background p-2 md:col-span-2" value={instructions} onChange={e => setInstructions(e.target.value)} placeholder="Instructions" required/>
        <input aria-label="Optional due date" type="datetime-local" className="rounded-md border bg-background p-2" value={dueAt} onChange={e => setDueAt(e.target.value)}/><button className="rounded-md bg-primary p-2 text-primary-foreground">Issue directive</button>
        <select multiple aria-label="Directive assignees" className="min-h-24 rounded-md border bg-background p-2 md:col-span-2" value={assignees} onChange={e => setAssignees(Array.from(e.target.selectedOptions, option => option.value))}>{profiles.map(profile => <option key={profile.id} value={profile.id}>{profile.full_name} · {profile.email}</option>)}</select>
      </form>}
      <div className="space-y-3">{directives.map(directive => <article key={directive.id} className="rounded-md border p-3">
        <div className="flex flex-wrap items-center justify-between gap-2"><strong>{directive.title}</strong><span className="text-xs uppercase">{directive.priority} · {directive.status.replace(/_/g, " ")}</span></div>
        <p className="mt-1 text-xs text-muted-foreground">Assigned to {directiveAssignees.filter(a => a.directive_id === directive.id).length} user(s){directiveAssignees.some(a => a.directive_id === directive.id && a.user_id === user?.id) ? " · includes you" : ""}</p>
        <p className="mt-2 whitespace-pre-wrap text-sm">{directive.instructions}</p>
        {directive.due_at && <p className={`mt-2 text-xs ${new Date(directive.due_at) < new Date() && !["completed","unable_to_comply"].includes(directive.status) ? "font-semibold text-destructive" : "text-muted-foreground"}`}>{new Date(directive.due_at) < new Date() && !["completed","unable_to_comply"].includes(directive.status) ? "Overdue · " : "Due · "}{new Date(directive.due_at).toLocaleString()}</p>}
        {directive.unable_reason && <p className="mt-2 text-sm">Unable to comply: {directive.unable_reason}</p>}
        {!isAdmin && !["completed", "unable_to_comply"].includes(directive.status) && <div className="mt-3 flex flex-wrap gap-2">{(directive.status === "issued" ? ["acknowledged"] : directive.status === "acknowledged" ? ["in_progress", "completed", "unable_to_comply"] : ["completed", "unable_to_comply"]).map(status => <button key={status} className="rounded border px-2 py-1 text-sm" onClick={() => void setDirectiveStatus(directive, status)}>{status === "acknowledged" ? "Acknowledge" : status === "in_progress" ? "In progress" : status === "completed" ? "Complete" : "Unable to comply"}</button>)}</div>}
      </article>)}</div>
    </div>
    <div><h3 className="mb-3 text-lg font-semibold">Case documents</h3>
      <div className="mb-3 flex flex-wrap gap-2"><select aria-label="Attach document to" className="rounded-md border bg-background p-2" value={attachmentTarget} onChange={e => setAttachmentTarget(e.target.value)}><option value="">Attach to case</option>{comments.map(c => <option key={c.id} value={`comment:${c.id}`}>Comment · {c.content.slice(0, 50)}</option>)}{directives.map(d => <option key={d.id} value={`directive:${d.id}`}>Directive · {d.title}</option>)}</select><input type="file" accept=".pdf,.docx,.xlsx,.jpg,.jpeg,.png" onChange={e => { void uploadAttachment(e.target.files?.[0]); e.currentTarget.value = ""; }}/></div>
      {attachments.length === 0 ? <p className="text-sm text-muted-foreground">No case documents attached.</p> : <ul className="space-y-2">{attachments.map(file => <li key={file.id} className="flex justify-between gap-2 rounded border p-2 text-sm"><button className="underline" onClick={() => void openAttachment(file)}>{file.name}</button><span className="text-muted-foreground">{(file.size_bytes / 1048576).toFixed(2)} MB</span></li>)}</ul>}
    </div>
  </section>;
}
