import { useEffect, useState } from "react";
import { Award, ExternalLink, Plus, Trash2 } from "lucide-react";
import { api } from "@/utils/api";
import { Alert, Field, GhostButton, IconButton, PrimaryButton, TextInput, errorMessage } from "@/components/ui/Form";
import { Card } from "@/components/ui/Page";

const EMPTY = { name: "", issuer: "", issued_on: "", credential_url: "" };

export function formatIssued(iso) {
  return iso ? new Date(iso).toLocaleDateString(undefined, { month: "short", year: "numeric" }) : null;
}

// Read-only list, used by the student card and the placement cell's student profile
export function CertificationList({ items, onRemove, removingId }) {
  if (!items.length) return null;
  return (
    <ul className="divide-y divide-line rounded-lg border border-line">
      {items.map((c) => (
        <li key={c.id} className="flex items-start gap-3 px-4 py-3">
          <span className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-violet-50 text-violet-600">
            <Award className="h-4 w-4" aria-hidden="true" />
          </span>
          <div className="min-w-0 flex-1">
            <p className="truncate text-sm font-medium text-ink" title={c.name}>{c.name}</p>
            <p className="truncate text-xs text-muted">
              {c.issuer}{formatIssued(c.issued_on) && <> · {formatIssued(c.issued_on)}</>}
            </p>
            {c.credential_url && (
              <a href={c.credential_url} target="_blank" rel="noopener noreferrer nofollow"
                className="mt-1 inline-flex items-center gap-1 text-xs font-medium text-brand hover:text-brand-hover">
                View credential <ExternalLink className="h-3 w-3" aria-hidden="true" />
              </a>
            )}
          </div>
          {onRemove && (
            <IconButton danger onClick={() => onRemove(c)} disabled={removingId === c.id} aria-label={`Remove ${c.name}`} title="Remove">
              <Trash2 className="h-4 w-4" />
            </IconButton>
          )}
        </li>
      ))}
    </ul>
  );
}

// Student-side card: add and remove certifications
export function CertificationsCard() {
  const [items, setItems] = useState([]);
  const [form, setForm] = useState(null); // null = closed
  const [saving, setSaving] = useState(false);
  const [removingId, setRemovingId] = useState(null);
  const [message, setMessage] = useState(null);

  const load = () => api.get("/student/certifications").then(setItems);
  useEffect(() => { load(); }, []);

  const set = (key) => (e) => setForm((f) => ({ ...f, [key]: e.target.value }));

  const submit = async (e) => {
    e.preventDefault();
    setSaving(true);
    setMessage(null);
    try {
      const d = await api.post("/student/certifications", form);
      setMessage({ type: "success", text: d.message });
      setForm(null);
      await load();
    } catch (err) {
      setMessage({ type: "error", ...errorMessage(err) });
    }
    setSaving(false);
  };

  const remove = async (cert) => {
    if (!window.confirm(`Remove ${cert.name}?`)) return;
    setRemovingId(cert.id);
    try {
      await api.del(`/student/certifications/${cert.id}`);
      await load();
    } catch (err) {
      setMessage({ type: "error", ...errorMessage(err) });
    }
    setRemovingId(null);
  };

  return (
    <Card
      title="Certifications"
      description="Courses and certificates you've earned. Your placement cell can see these."
      actions={!form && (
        <GhostButton onClick={() => { setForm(EMPTY); setMessage(null); }}>
          <Plus className="h-4 w-4" /> Add
        </GhostButton>
      )}
    >
      <div className="space-y-4">
        {message && <Alert type={message.type} items={message.items}>{message.text}</Alert>}

        {form && (
          <form onSubmit={submit} className="space-y-4 rounded-lg border border-line bg-slate-50 p-4">
            <div className="grid gap-4 sm:grid-cols-2">
              <Field label="Certification"><TextInput required maxLength={200} value={form.name} onChange={set("name")} placeholder="AWS Cloud Practitioner" /></Field>
              <Field label="Issued by"><TextInput required maxLength={200} value={form.issuer} onChange={set("issuer")} placeholder="Amazon Web Services" /></Field>
              <Field label="Issue date (optional)"><TextInput type="date" value={form.issued_on} onChange={set("issued_on")} max={new Date().toISOString().slice(0, 10)} /></Field>
              <Field label="Credential link (optional)"><TextInput type="url" maxLength={500} value={form.credential_url} onChange={set("credential_url")} placeholder="https://…" /></Field>
            </div>
            <div className="flex justify-end gap-2">
              <GhostButton type="button" onClick={() => setForm(null)}>Cancel</GhostButton>
              <PrimaryButton type="submit" disabled={saving}>{saving ? "Saving…" : "Save certification"}</PrimaryButton>
            </div>
          </form>
        )}

        {items.length === 0 && !form ? (
          <p className="text-sm text-muted">No certifications yet. Add NPTEL, Coursera, AWS, Cisco or any other certificate you hold.</p>
        ) : (
          <CertificationList items={items} onRemove={remove} removingId={removingId} />
        )}
      </div>
    </Card>
  );
}
