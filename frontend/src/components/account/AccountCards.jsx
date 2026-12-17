import { useState } from "react";
import { Link } from "react-router-dom";
import { Download, KeyRound, ShieldCheck, Trash2 } from "lucide-react";
import { api } from "@/utils/api";
import { Alert, Field, GhostButton, PrimaryButton, TextInput, errorMessage } from "@/components/ui/Form";
import { Card, Page, PageHeader } from "@/components/ui/Page";

export function ChangePasswordCard() {
  const [form, setForm] = useState({ current_password: "", new_password: "", confirm: "" });
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState(null);
  const set = (k) => (e) => setForm((f) => ({ ...f, [k]: e.target.value }));

  const submit = async (e) => {
    e.preventDefault();
    setMessage(null);
    if (form.new_password !== form.confirm) {
      setMessage({ type: "error", text: "The new passwords don't match." });
      return;
    }
    setSaving(true);
    try {
      const d = await api.post("/auth/password", { current_password: form.current_password, new_password: form.new_password });
      setMessage({ type: "success", text: d.message });
      setForm({ current_password: "", new_password: "", confirm: "" });
    } catch (err) {
      setMessage({ type: "error", ...errorMessage(err) });
    }
    setSaving(false);
  };

  return (
    <Card title="Password" description="Changing it signs you out on every other device.">
      <form onSubmit={submit} className="space-y-4">
        {message && <Alert type={message.type} items={message.items}>{message.text}</Alert>}
        <Field label="Current password"><TextInput type="password" required autoComplete="current-password" value={form.current_password} onChange={set("current_password")} /></Field>
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="New password"><TextInput type="password" required minLength={8} autoComplete="new-password" value={form.new_password} onChange={set("new_password")} /></Field>
          <Field label="Repeat new password"><TextInput type="password" required minLength={8} autoComplete="new-password" value={form.confirm} onChange={set("confirm")} /></Field>
        </div>
        <div className="flex justify-end">
          <PrimaryButton type="submit" disabled={saving}><KeyRound className="h-4 w-4" /> {saving ? "Saving…" : "Change password"}</PrimaryButton>
        </div>
      </form>
    </Card>
  );
}

// Student-only: download everything, or delete the account (DPDP rights to access and erasure)
export function YourDataCard() {
  const [confirming, setConfirming] = useState(false);
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState(null);

  const remove = async (e) => {
    e.preventDefault();
    setBusy(true);
    setMessage(null);
    try {
      await api.del("/student/account", { password });
      window.dispatchEvent(new Event("auth:expired")); // back to the sign-in page
    } catch (err) {
      setMessage({ type: "error", ...errorMessage(err) });
      setBusy(false);
    }
  };

  return (
    <Card title="Your data" description="See everything PlaceIQ holds about you, or delete it.">
      <div className="space-y-4">
        {message && <Alert type={message.type} items={message.items}>{message.text}</Alert>}
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <p className="text-sm text-muted">A file with your profile, resume details, certifications, applications and interview scores.</p>
          <a href="/api/student/my-data" download
            className="inline-flex shrink-0 items-center justify-center gap-1.5 rounded-lg border border-line px-3 py-2 text-sm font-medium text-ink hover:bg-slate-50">
            <Download className="h-4 w-4" aria-hidden="true" /> Download my data
          </a>
        </div>

        <div className="border-t border-line pt-4">
          {!confirming ? (
            <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
              <p className="text-sm text-muted">Deleting your account removes your profile, resume, certifications and applications for good.</p>
              <GhostButton onClick={() => setConfirming(true)} className="shrink-0 text-danger">
                <Trash2 className="h-4 w-4" /> Delete account
              </GhostButton>
            </div>
          ) : (
            <form onSubmit={remove} className="space-y-3 rounded-lg border border-red-200 bg-danger-soft p-4">
              <p className="text-sm font-medium text-danger">This can't be undone. Your placement cell will no longer see your applications.</p>
              <Field label="Enter your password to confirm">
                <TextInput type="password" required autoComplete="current-password" value={password} onChange={(e) => setPassword(e.target.value)} />
              </Field>
              <div className="flex justify-end gap-2">
                <GhostButton type="button" onClick={() => { setConfirming(false); setPassword(""); }}>Cancel</GhostButton>
                <button type="submit" disabled={busy}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-danger px-3 py-2 text-sm font-medium text-white hover:opacity-90 disabled:opacity-50">
                  <Trash2 className="h-4 w-4" /> {busy ? "Deleting…" : "Delete my account"}
                </button>
              </div>
            </form>
          )}
        </div>
      </div>
    </Card>
  );
}

export function PolicyLinksCard() {
  return (
    <Card title="Privacy" description="How PlaceIQ handles your data.">
      <div className="flex items-start gap-3 text-sm text-muted">
        <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-success" aria-hidden="true" />
        <p>Read the <Link to="/privacy" className="font-medium text-brand hover:text-brand-hover">privacy policy</Link> and{" "}
          <Link to="/terms" className="font-medium text-brand hover:text-brand-hover">terms of use</Link>.</p>
      </div>
    </Card>
  );
}

// Account page for placement cell and platform admins
export function AccountPage() {
  return (
    <Page className="max-w-3xl">
      <PageHeader title="Account" description="Your sign-in details." />
      <ChangePasswordCard />
      <PolicyLinksCard />
    </Page>
  );
}
