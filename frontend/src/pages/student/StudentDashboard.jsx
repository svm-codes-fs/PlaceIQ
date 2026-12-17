import { useState, useEffect } from "react";
import { ArrowRight, Briefcase, CalendarDays, Check, ChevronRight, FileText, GraduationCap, Sparkles, Trophy } from "lucide-react";
import { Link } from "react-router-dom";
import { api } from "@/utils/api";
import { Avatar, Card, EmptyState, Page, StatCard } from "@/components/ui/Page";
import { cn } from "@/utils/cn";

export function StudentDashboard() {
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    api.get("/student/dashboard").then(setData).finally(() => setLoading(false));
  }, []);

  if (loading || !data) {
    return (
      <Page>
        <div className="h-40 animate-pulse rounded-2xl bg-slate-200" />
        <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
          {[1, 2, 3, 4].map((i) => <div key={i} className="h-32 animate-pulse rounded-xl bg-white" />)}
        </div>
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
          <div className="h-64 animate-pulse rounded-xl bg-white lg:col-span-2" />
          <div className="h-64 animate-pulse rounded-xl bg-white" />
        </div>
      </Page>
    );
  }

  const { student, upcoming_drives, application_stats, mock_interviews_completed } = data;
  const steps = [
    { done: student.skills.length > 0, title: "Add your skills", text: "Upload a resume or add them by hand.", to: "/student/resume" },
    { done: student.profile_summary.trim().length > 0, title: "Write a profile summary", text: "Projects and experience sharpen your matches.", to: "/student/resume" },
    { done: mock_interviews_completed > 0, title: "Practise a mock interview", text: "Get scored feedback on every answer.", to: "/student/interviews" },
    { done: application_stats.total > 0, title: "Apply to a drive", text: "Start with your best job matches.", to: "/student/companies" },
  ];
  const done = steps.filter((s) => s.done).length;

  return (
    <Page>
      <WelcomeBanner student={student} done={done} total={steps.length} />

      <section className="grid grid-cols-2 gap-4 lg:grid-cols-4">
        <StatCard icon={GraduationCap} label="CGPA" value={student.cgpa} tone="violet" chip={student.branch} />
        <StatCard icon={FileText} label="Applications" value={application_stats.total} tone="brand"
          chip={application_stats.total === 0 ? "None yet" : null} />
        <StatCard icon={CalendarDays} label="Interviews" value={application_stats.interview} tone="warning"
          chip={`${mock_interviews_completed} mock ${mock_interviews_completed === 1 ? "interview" : "interviews"} done`} />
        <StatCard icon={Trophy} label="Offers" value={application_stats.offered} tone="success" />
      </section>

      <div className="grid items-start gap-6 lg:grid-cols-3">
        <Card
          className="lg:col-span-2"
          title="Upcoming drives"
          description="Drives open at your college"
          actions={<Link to="/student/companies" className="text-sm font-medium text-brand hover:text-brand-hover">View all</Link>}
          flush
        >
          {upcoming_drives.length === 0 ? (
            <EmptyState
              icon={Briefcase}
              title="No drives open to you right now"
              description="Drives you can apply to appear here. Some drives may be closed or need a different CGPA, branch or backlog count."
              action={<Link to="/student/companies" className="text-sm font-medium text-brand hover:text-brand-hover">See all drives and why</Link>}
            />
          ) : (
            <div className="overflow-x-auto">
              <table className="table-base">
                <thead>
                  <tr>
                    <th>Company</th>
                    <th className="text-right">Package</th>
                    <th className="text-right">Min CGPA</th>
                    <th>Branches</th>
                    <th><span className="sr-only">Action</span></th>
                  </tr>
                </thead>
                <tbody>
                  {upcoming_drives.map((drive) => (
                    <tr key={drive.id}>
                      <td>
                        <span className="flex items-center gap-3">
                          <Avatar name={drive.name} className="h-9 w-9 rounded-lg bg-brand-soft text-brand" />
                          <span className="min-w-0">
                            <span className="block font-medium text-ink">{drive.name}</span>
                            <span className="block text-xs text-muted">{drive.role_offered}</span>
                          </span>
                        </span>
                      </td>
                      <td className="num whitespace-nowrap text-right font-semibold">₹{drive.package_lpa} LPA</td>
                      <td className="num text-right">{drive.min_cgpa}</td>
                      <td className="text-muted">{drive.branches}</td>
                      <td className="text-right">
                        <Link to="/student/companies" className="inline-flex rounded-lg border border-line px-3 py-1.5 text-xs font-medium text-ink shadow-card hover:border-brand hover:text-brand">
                          View
                        </Link>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </Card>
        <ReadinessCard steps={steps} done={done} />
      </div>
    </Page>
  );
}

// Navy welcome banner with the student's readiness ring
function WelcomeBanner({ student, done, total }) {
  const R = 30, C = 2 * Math.PI * R;
  return (
    <section className="relative overflow-hidden rounded-2xl bg-navy px-6 py-6 text-white shadow-card sm:px-8">
      <div className="pointer-events-none absolute inset-0 opacity-[0.15] [background-image:radial-gradient(#ffffff_1px,transparent_1px)] [background-size:18px_18px]" aria-hidden="true" />
      {/* Soft glow drawn with a gradient, not a blur filter (blur filters break painting on phones) */}
      <div className="pointer-events-none absolute -right-24 -top-32 h-96 w-96 rounded-full bg-[radial-gradient(circle,rgba(37,99,235,0.45)_0%,rgba(37,99,235,0)_70%)]" aria-hidden="true" />
      <div className="relative flex flex-col gap-6 sm:flex-row sm:items-center sm:justify-between">
        <div className="min-w-0">
          <p className="text-sm text-slate-300">Welcome back,</p>
          <h1 className="mt-0.5 text-2xl font-semibold tracking-tight text-white sm:text-3xl">{student.name}</h1>
          <p className="mt-1 text-sm text-slate-300">{student.branch} · CGPA {student.cgpa}</p>
          <div className="mt-5 flex flex-wrap gap-2">
            <Link to="/student/companies" className="inline-flex items-center gap-2 rounded-lg bg-[#ffffff] px-3.5 py-2 text-sm font-semibold text-navy hover:bg-[#f1f5f9]">
              <Sparkles className="h-4 w-4 text-brand" /> See my job matches
            </Link>
            <Link to="/student/companies" className="inline-flex items-center gap-2 rounded-lg border border-white/25 px-3.5 py-2 text-sm font-medium text-white hover:bg-white/10">
              Browse drives <ArrowRight className="h-4 w-4" />
            </Link>
          </div>
        </div>
        <div className="flex items-center gap-4 rounded-xl bg-white/10 px-5 py-4 ring-1 ring-white/15">
          <div className="relative h-20 w-20 shrink-0">
            <svg viewBox="0 0 80 80" className="h-20 w-20 -rotate-90" role="img" aria-label={`${done} of ${total} readiness steps done`}>
              <circle cx="40" cy="40" r={R} fill="none" stroke="rgba(255,255,255,0.15)" strokeWidth="8" />
              {done > 0 && (
                <circle cx="40" cy="40" r={R} fill="none" stroke="#60A5FA" strokeWidth="8" strokeLinecap="round"
                  strokeDasharray={`${(done / total) * C} ${C}`} />
              )}
            </svg>
            <span className="num absolute inset-0 flex items-center justify-center text-lg font-semibold">{done}/{total}</span>
          </div>
          <div>
            <p className="text-sm font-semibold">Placement readiness</p>
            <p className="mt-0.5 text-xs text-slate-300">
              {done === total ? "All steps done. Keep applying!" : `${total - done} ${total - done === 1 ? "step" : "steps"} left`}
            </p>
          </div>
        </div>
      </div>
    </section>
  );
}

function ReadinessCard({ steps, done }) {
  const pct = Math.round((done / steps.length) * 100);
  return (
    <Card title="Get placement-ready" description={`${done} of ${steps.length} steps done`} flush>
      <div className="px-5 pt-4">
        <div className="h-2 overflow-hidden rounded-full bg-slate-100" role="progressbar" aria-valuenow={pct} aria-valuemin={0} aria-valuemax={100} aria-label="Placement readiness">
          <div className="h-full rounded-full bg-brand transition-[width] duration-500" style={{ width: `${Math.max(pct, 4)}%` }} />
        </div>
      </div>
      <ul className="space-y-1 p-3">
        {steps.map((s, i) => (
          <li key={s.title}>
            <Link to={s.to} className={cn(
              "group flex items-center gap-3 rounded-lg px-3 py-2.5 transition-colors",
              s.done ? "hover:bg-slate-50" : "bg-slate-50/70 hover:bg-brand-soft"
            )}>
              <span
                className={cn(
                  "flex h-7 w-7 shrink-0 items-center justify-center rounded-full text-xs font-semibold",
                  s.done ? "bg-success text-white" : "bg-white text-muted ring-1 ring-slate-200"
                )}
                aria-hidden="true"
              >
                {s.done ? <Check className="h-3.5 w-3.5" strokeWidth={3} /> : i + 1}
              </span>
              <span className="min-w-0 flex-1">
                <span className={cn("block text-sm font-medium", s.done ? "text-muted line-through decoration-slate-300" : "text-ink")}>
                  {s.title}
                  <span className="sr-only">{s.done ? " (done)" : " (to do)"}</span>
                </span>
                {!s.done && <span className="block text-xs text-muted">{s.text}</span>}
              </span>
              <ChevronRight className="h-4 w-4 shrink-0 text-slate-300 transition-colors group-hover:text-brand" aria-hidden="true" />
            </Link>
          </li>
        ))}
      </ul>
    </Card>
  );
}
