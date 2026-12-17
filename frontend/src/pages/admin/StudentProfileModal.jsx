import { useCallback, useEffect, useState } from "react";
import { BadgeCheck, Download, ExternalLink, FileText, KeyRound } from "lucide-react";
import { Alert, Field, GhostButton, PrimaryButton, TextInput, errorMessage } from "@/components/ui/Form";
import { api } from "@/utils/api";
import { Modal } from "@/components/ui/Modal";
import { LoadingRows } from "@/components/ui/Page";
import { SkillChips } from "@/components/ui/SkillInput";
import { StatusBadge } from "@/components/ui/StatusBadge";
import { CertificationList } from "@/components/profile/Certifications";

// Everything a student has shared with the placement cell
export function StudentProfileModal({ student, onClose, onChanged }) {
  const [profile, setProfile] = useState(null);
  const [error, setError] = useState(null);

  const [message, setMessage] = useState(null);
  const [resetting, setResetting] = useState(false);
  const [newPassword, setNewPassword] = useState("");

  const load = useCallback(() => {
    if (student) api.get(`/admin/students/${student.id}/profile`).then(setProfile).catch((e) => setError(e.message));
  }, [student]);
  useEffect(() => {
    setProfile(null);
    setError(null);
    setMessage(null);
    setResetting(false);
    setNewPassword("");
    load();
  }, [load]);

  const verify = async () => {
    try {
      const d = await api.post(`/admin/students/${student.id}/verify`);
      setMessage({ type: "success", text: d.message });
      load();
      onChanged?.(d.message);
    } catch (err) {
      setMessage({ type: "error", ...errorMessage(err) });
    }
  };

  const resetPassword = async (e) => {
    e.preventDefault();
    try {
      const d = await api.post(`/admin/students/${student.id}/password`, { password: newPassword });
      setMessage({ type: "success", text: d.message });
      setResetting(false);
      setNewPassword("");
    } catch (err) {
      setMessage({ type: "error", ...errorMessage(err) });
    }
  };

  const resumeUrl = student ? `/api/admin/students/${student.id}/resume` : "#";

  return (
    <Modal open={!!student} onClose={onClose} wide title={student?.name || ""}
      subtitle={student ? `${student.roll_no} · ${student.branch} · ${student.email}` : ""}>
      {error ? (
        <p className="text-sm text-danger">{error}</p>
      ) : !profile ? (
        <LoadingRows rows={4} className="p-0" />
      ) : (
        <div className="space-y-6">
          {message && <Alert type={message.type} items={message.items}>{message.text}</Alert>}

          {!profile.academic_verified && (
            <div className="flex flex-col gap-3 rounded-lg border border-amber-200 bg-warning-soft px-4 py-3 sm:flex-row sm:items-center">
              <p className="flex-1 text-sm text-warning">
                The student entered this CGPA and backlog count themselves. Check them against college records, then verify so they can apply.
              </p>
              <PrimaryButton onClick={verify} className="shrink-0"><BadgeCheck className="h-4 w-4" /> Verify record</PrimaryButton>
            </div>
          )}

          <dl className="grid grid-cols-2 gap-3 sm:grid-cols-4">
            <Fact label="CGPA" value={profile.cgpa.toFixed(2)} />
            <Fact label="Backlogs" value={profile.backlogs} />
            <Fact label="Phone" value={profile.phone || "-"} />
            <div className="rounded-lg border border-line px-3 py-2">
              <dt className="text-xs text-muted">Status</dt>
              <dd className="mt-1"><StatusBadge status={profile.placement_status} /></dd>
            </div>
          </dl>

          <Section title="Resume">
            {profile.resume ? (
              <div className="flex flex-col gap-3 rounded-lg border border-line px-4 py-3 sm:flex-row sm:items-center">
                <FileText className="h-5 w-5 shrink-0 text-muted" aria-hidden="true" />
                <div className="min-w-0 flex-1">
                  <p className="truncate text-sm font-medium text-ink">{profile.resume.filename}</p>
                  <p className="text-xs text-muted">Updated {new Date(profile.resume.updated_at).toLocaleDateString(undefined, { day: "numeric", month: "short", year: "numeric" })}</p>
                </div>
                <div className="flex gap-2">
                  <a href={resumeUrl} target="_blank" rel="noopener noreferrer"
                    className="inline-flex items-center gap-1.5 rounded-lg bg-brand px-3 py-1.5 text-sm font-medium text-white hover:bg-brand-hover">
                    <ExternalLink className="h-4 w-4" aria-hidden="true" /> Open resume
                  </a>
                  <a href={resumeUrl} download={profile.resume.filename}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-line px-3 py-1.5 text-sm font-medium text-ink hover:bg-slate-50">
                    <Download className="h-4 w-4" aria-hidden="true" /> Download
                  </a>
                </div>
              </div>
            ) : (
              <p className="text-sm text-muted">This student hasn't uploaded a resume yet.</p>
            )}
          </Section>

          <Section title="Skills">
            {profile.skills.length ? <SkillChips skills={profile.skills} /> : <p className="text-sm text-muted">No skills added.</p>}
          </Section>

          {profile.profile_summary && (
            <Section title="Summary, projects and experience">
              <p className="whitespace-pre-line text-sm text-ink">{profile.profile_summary}</p>
            </Section>
          )}

          <Section title={`Certifications (${profile.certifications.length})`}>
            {profile.certifications.length
              ? <CertificationList items={profile.certifications} />
              : <p className="text-sm text-muted">No certifications added.</p>}
          </Section>

          <Section title="Sign-in">
            {!resetting ? (
              <GhostButton onClick={() => setResetting(true)}><KeyRound className="h-4 w-4" /> Set a new password</GhostButton>
            ) : (
              <form onSubmit={resetPassword} className="flex flex-col gap-3 sm:flex-row sm:items-end">
                <div className="flex-1">
                  <Field label="New password (share it with the student privately)">
                    <TextInput type="text" required minLength={8} autoComplete="off" value={newPassword} onChange={(e) => setNewPassword(e.target.value)} />
                  </Field>
                </div>
                <div className="flex gap-2">
                  <GhostButton type="button" onClick={() => { setResetting(false); setNewPassword(""); }}>Cancel</GhostButton>
                  <PrimaryButton type="submit">Save password</PrimaryButton>
                </div>
              </form>
            )}
          </Section>

          {profile.applications.length > 0 && (
            <Section title="Applications">
              <ul className="flex flex-wrap gap-2">
                {profile.applications.map((a) => (
                  <li key={a.company} className="flex items-center gap-2 rounded-lg border border-line px-3 py-1.5 text-sm text-ink">
                    {a.company} <StatusBadge status={a.status} />
                  </li>
                ))}
              </ul>
            </Section>
          )}
        </div>
      )}
    </Modal>
  );
}

function Fact({ label, value }) {
  return (
    <div className="rounded-lg border border-line px-3 py-2">
      <dt className="text-xs text-muted">{label}</dt>
      <dd className="num mt-1 truncate text-sm font-semibold text-ink">{value}</dd>
    </div>
  );
}

function Section({ title, children }) {
  return (
    <section>
      <h3 className="mb-2 text-xs font-semibold uppercase tracking-wide text-muted">{title}</h3>
      {children}
    </section>
  );
}
