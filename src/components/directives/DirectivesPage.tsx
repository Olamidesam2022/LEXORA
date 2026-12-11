import { FormEvent, useCallback, useEffect, useMemo, useState } from "react";
import { AlertTriangle, ClipboardCheck, ExternalLink, Plus } from "lucide-react";
import { toast } from "sonner";
import { Matter } from "@/types/legal";
import { useAuth } from "@/contexts/AuthContext";
import { supabase } from "@/integrations/supabase/client";

type Directive = {
  id: string;
  matter_id: string;
  title: string;
  instructions: string;
  priority: "low" | "normal" | "high" | "urgent";
  due_at: string | null;
  status: "issued" | "acknowledged" | "in_progress" | "completed" | "unable_to_comply";
  unable_reason: string | null;
  created_at: string;
};
type Assignee = { directive_id: string; user_id: string };
type Profile = { id: string; full_name: string; email: string; role: string };

const statusLabel: Record<Directive["status"], string> = {
  issued: "Issued",
  acknowledged: "Acknowledged",
  in_progress: "In progress",
  completed: "Completed",
  unable_to_comply: "Unable to comply",
};

export function DirectivesPage({ matters, readOnly = false, onOpenCase }: {
  matters: Matter[];
  readOnly?: boolean;
  onOpenCase: (matterId: string) => void;
}) {
  const { user, role } = useAuth();
  const isAdmin = role === "operations_manager" || role === "managing_partner";
  const [directives, setDirectives] = useState<Directive[]>([]);
  const [assignees, setAssignees] = useState<Assignee[]>([]);
  const [profiles, setProfiles] = useState<Profile[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [showForm, setShowForm] = useState(false);
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState("all");
  const [caseId, setCaseId] = useState("");
  const [title, setTitle] = useState("");
  const [instructions, setInstructions] = useState("");
  const [priority, setPriority] = useState<Directive["priority"]>("normal");
  const [dueAt, setDueAt] = useState("");
  const [selectedUsers, setSelectedUsers] = useState<string[]>([]);

  const refresh = useCallback(async () => {
    setLoading(true);
    const { data, error: loadError } = await supabase.from("case_directives")
      .select("id,matter_id,title,instructions,priority,due_at,status,unable_reason,created_at")
      .order("created_at", { ascending: false });
    if (loadError) {
      setError(loadError.message);
      setDirectives([]);
      setAssignees([]);
    } else {
      const rows = (data || []) as Directive[];
      setDirectives(rows);
      setError("");
      if (rows.length) {
        const { data: assigned, error: assigneeError } = await supabase.from("case_directive_assignees")
          .select("directive_id,user_id").in("directive_id", rows.map(row => row.id));
        if (assigneeError) setError(assigneeError.message);
        else setAssignees((assigned || []) as Assignee[]);
      } else setAssignees([]);
    }
    setLoading(false);
  }, []);

  useEffect(() => { void refresh(); }, [refresh]);

  useEffect(() => {
    if (!isAdmin) return;
    void supabase.from("profiles").select("id,full_name,email,role").eq("status", "approved")
      .then(({ data, error: profileError }) => {
        if (profileError) setError(profileError.message);
        else setProfiles((data || []) as Profile[]);
      });
  }, [isAdmin]);

  const visible = useMemo(() => directives.filter(directive => {
    const matter = matters.find(item => item.id === directive.matter_id);
    const matchesText = `${directive.title} ${directive.instructions} ${matter?.matterTitle || ""}`.toLowerCase().includes(search.toLowerCase());
    return matchesText && (statusFilter === "all" || directive.status === statusFilter);
  }), [directives, matters, search, statusFilter]);

  const eligibleProfiles = useMemo(() => {
    const matter = matters.find(item => item.id === caseId);
    return profiles.filter(profile => profile.role === "operations_manager" || profile.role === "managing_partner" || profile.id === matter?.assignedTo || matter?.assignedUserIds?.includes(profile.id));
  }, [caseId, matters, profiles]);

  const createDirective = async (event: FormEvent) => {
    event.preventDefault();
    if (readOnly || !user) return;
    if (!caseId || !title.trim() || !instructions.trim() || selectedUsers.length === 0) {
      toast.error("Choose a case, add instructions, and assign at least one user.");
      return;
    }
    const { error: insertError } = await supabase.rpc("issue_case_directive", {
      target_matter: caseId, directive_title: title.trim(), directive_instructions: instructions.trim(),
      directive_priority: priority, directive_due_at: dueAt ? new Date(dueAt).toISOString() : null, assignee_ids: selectedUsers,
    });
    if (insertError) return toast.error(insertError.message);
    setTitle(""); setInstructions(""); setDueAt(""); setSelectedUsers([]); setShowForm(false);
    toast.success("Directive issued");
    await refresh();
  };

  const changeStatus = async (directive: Directive, status: Directive["status"]) => {
    if (!user || readOnly) return;
    const reason = status === "unable_to_comply" ? window.prompt("Why are you unable to comply?")?.trim() : null;
    if (status === "unable_to_comply" && !reason) return;
    const { error: updateError } = await supabase.from("case_directives").update({
      status, unable_reason: reason, updated_at: new Date().toISOString(),
    }).eq("id", directive.id);
    if (updateError) toast.error(updateError.message); else await refresh();
  };

  return <main className="space-y-5 p-4 md:p-6">
    <header className="flex flex-wrap items-end justify-between gap-3">
      <div><h2 className="text-xl font-semibold">Directives</h2><p className="mt-1 text-sm text-muted-foreground">Track instructions, assignees, due dates, and progress across your cases.</p></div>
      {isAdmin && !readOnly && <button onClick={() => setShowForm(value => !value)} className="inline-flex items-center gap-2 rounded-lg bg-primary px-3 py-2 text-sm font-semibold text-primary-foreground"><Plus className="h-4 w-4" />Issue directive</button>}
    </header>
    {showForm && <form onSubmit={createDirective} className="grid gap-3 rounded-xl border border-border bg-card p-4 md:grid-cols-2">
      <select required value={caseId} onChange={e => { setCaseId(e.target.value); setSelectedUsers([]); }} className="search-input"><option value="">Choose case</option>{matters.map(matter => <option key={matter.id} value={matter.id}>{matter.matterTitle}</option>)}</select>
      <input required value={title} onChange={e => setTitle(e.target.value)} placeholder="Directive title" className="search-input" />
      <textarea required value={instructions} onChange={e => setInstructions(e.target.value)} placeholder="Instructions" className="min-h-24 rounded-md border border-input bg-background px-3 py-2 text-sm md:col-span-2" />
      <select value={priority} onChange={e => setPriority(e.target.value as Directive["priority"])} className="search-input"><option value="low">Low priority</option><option value="normal">Normal priority</option><option value="high">High priority</option><option value="urgent">Urgent priority</option></select>
      <input type="datetime-local" value={dueAt} onChange={e => setDueAt(e.target.value)} className="search-input" aria-label="Optional due date" />
      <select multiple required aria-label="Assign to users" value={selectedUsers} onChange={e => setSelectedUsers(Array.from(e.target.selectedOptions, option => option.value))} className="min-h-24 rounded-md border border-input bg-background p-2 md:col-span-2">{eligibleProfiles.map(profile => <option key={profile.id} value={profile.id}>{profile.full_name} · {profile.email}</option>)}</select>
      <div className="text-xs text-muted-foreground md:col-span-2">Choose one or more users who have access to the selected case.</div>
      <button className="rounded-lg bg-primary px-4 py-2 text-sm font-semibold text-primary-foreground md:col-span-2">Issue directive</button>
    </form>}
    <div className="flex flex-wrap gap-2"><input value={search} onChange={e => setSearch(e.target.value)} placeholder="Search directives and cases" className="search-input min-w-56 flex-1" /><select value={statusFilter} onChange={e => setStatusFilter(e.target.value)} className="search-input"><option value="all">All statuses</option>{Object.entries(statusLabel).map(([value, label]) => <option key={value} value={value}>{label}</option>)}</select></div>
    {error && <p role="alert" className="rounded-lg bg-destructive/10 p-3 text-sm text-destructive">{error}</p>}
    {loading ? <p className="py-8 text-center text-sm text-muted-foreground">Loading directives…</p> : visible.length === 0 ? <div className="rounded-xl border border-border bg-card p-8 text-center text-sm text-muted-foreground">{directives.length ? "No directives match these filters." : "No directives have been issued yet."}</div> : <div className="space-y-3">{visible.map(directive => {
      const matter = matters.find(item => item.id === directive.matter_id);
      const assigned = assignees.filter(row => row.directive_id === directive.id);
      const isAssigned = assigned.some(row => row.user_id === user?.id);
      const overdue = !!directive.due_at && new Date(directive.due_at) < new Date() && !["completed", "unable_to_comply"].includes(directive.status);
      const nextStatuses: Directive["status"][] = directive.status === "issued" ? ["acknowledged"] : directive.status === "acknowledged" ? ["in_progress", "completed", "unable_to_comply"] : directive.status === "in_progress" ? ["completed", "unable_to_comply"] : [];
      return <article key={directive.id} className="rounded-xl border border-border bg-card p-4">
        <div className="flex flex-wrap items-start justify-between gap-3"><div className="min-w-0"><h3 className="font-semibold">{directive.title}</h3><p className="mt-1 text-sm text-muted-foreground">{matter?.matterTitle || "Case unavailable"}</p></div><span className="rounded-full border px-2.5 py-1 text-xs font-medium capitalize">{directive.priority} · {statusLabel[directive.status]}</span></div>
        <p className="mt-3 whitespace-pre-wrap text-sm">{directive.instructions}</p>
        <p className="mt-2 text-xs text-muted-foreground">Assigned to {assigned.length} user(s){isAssigned ? " · includes you" : ""}</p>
        {directive.due_at && <p className={`mt-2 flex items-center gap-1 text-sm ${overdue ? "font-semibold text-destructive" : "text-muted-foreground"}`}>{overdue && <AlertTriangle className="h-4 w-4" />}{overdue ? "Overdue · " : "Due · "}{new Date(directive.due_at).toLocaleString()}</p>}
        {directive.unable_reason && <p className="mt-2 text-sm text-destructive">Unable to comply: {directive.unable_reason}</p>}
        <div className="mt-4 flex flex-wrap gap-2">{!readOnly && isAssigned && nextStatuses.map(status => <button key={status} onClick={() => void changeStatus(directive, status)} className="rounded-md border border-border px-3 py-1.5 text-sm hover:bg-muted">{status === "acknowledged" ? "Acknowledge" : status === "in_progress" ? "Start work" : statusLabel[status]}</button>)}<button onClick={() => onOpenCase(directive.matter_id)} className="inline-flex items-center gap-1 rounded-md px-3 py-1.5 text-sm text-primary hover:bg-primary/10"><ExternalLink className="h-4 w-4" />Open case</button></div>
      </article>;
    })}</div>}
    {!loading && directives.length > 0 && <p className="flex items-center gap-2 text-xs text-muted-foreground"><ClipboardCheck className="h-4 w-4" />{visible.length} of {directives.length} directives</p>}
  </main>;
}
