import { useEffect, useState } from "react";
import { Download, ExternalLink, FileText } from "lucide-react";
import { api } from "@/utils/api";
import { Modal } from "@/components/ui/Modal";
import { LoadingRows } from "@/components/ui/Page";
import { SkillChips } from "@/components/ui/SkillInput";
import { StatusBadge } from "@/components/ui/StatusBadge";
import { CertificationList } from "@/components/profile/Certifications";

// Everything a student has shared with the placement cell
export function StudentProfileModal({ student, onClose }) {
  const [profile, setProfile] = useState(null);
  const [error, setError] = useState(null);

  useEffect(() => {
    setProfile(null);
    setError(null);
    if (student) api.get(`/admin/students/${student.id}/profile`).then(setProfile).catch((e) => setError(e.message));
  }, [student]);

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
