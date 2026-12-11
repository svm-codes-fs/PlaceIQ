import { useState, useEffect } from "react";
import { ArrowRight, Briefcase, CalendarDays, Check, ChevronRight, FileText, GraduationCap, Trophy } from "lucide-react";
import { Link } from "react-router-dom";
import { api } from "@/utils/api";
import { Avatar, Card, EmptyState, Page, PageHeader, StatCard } from "@/components/ui/Page";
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
        <div className="h-8 w-64 animate-pulse rounded bg-slate-200" />
        <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
          {[1, 2, 3, 4].map((i) => <div key={i} className="h-28 animate-pulse rounded-lg bg-white" />)}
        </div>
        <div className="grid gap-6 lg:grid-cols-3">
          <div className="h-64 animate-pulse rounded-lg bg-white lg:col-span-2" />
          <div className="h-64 animate-pulse rounded-lg bg-white" />
        </div>
      </Page>
    );
  }

  const { student, upcoming_drives, application_stats, mock_interviews_completed } = data;
  const steps = [
    { done: student.skills.length > 0, title: "Add your skills", text: "Upload a resume or add them by hand.", to: "/student/resume" },
    { done: student.profile_summary.trim().length > 0, title: "Write a profile summary", text: "Projects and experience sharpen your matches.", to: "/student/resume" },
    { done: mock_interviews_completed > 0, title: "Practise a mock interview", text: "Get scored feedback on every answer.", to: "/student/interviews" },
    { done: application_stats.total > 0, title: "Apply to a drive", text: "Start with your best job matches.", to: "/student/matches" },
  ];

  return (
    <Page>
      <PageHeader
        eyebrow={`Welcome back, ${student.name.split(" ")[0]}`}
        title="Dashboard"
        description={`${student.branch} · CGPA ${student.cgpa}`}
        actions={
          <Link to="/student/companies" className="inline-flex items-center gap-2 rounded-md bg-brand px-3.5 py-2 text-sm font-medium text-white shadow-card hover:bg-brand-hover">
            Browse drives <ArrowRight className="h-4 w-4" />
          </Link>
        }
      />

      <section className="grid grid-cols-2 gap-4 lg:grid-cols-4">
        <StatCard icon={GraduationCap} label="CGPA" value={student.cgpa} />
        <StatCard icon={FileText} label="Applications" value={application_stats.total} tone="brand" />
        <StatCard icon={CalendarDays} label="Interviews" value={application_stats.interview} tone={application_stats.interview > 0 ? "warning" : "default"} />
        <StatCard icon={Trophy} label="Offers" value={application_stats.offered} tone={application_stats.offered > 0 ? "success" : "default"} />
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
          <EmptyState icon={Briefcase} title="No upcoming drives" description="New drives appear here when your placement cell posts them." />
        ) : (
          <ul className="divide-y divide-line">
            {upcoming_drives.map((drive) => (
              <li key={drive.id} className="flex items-center gap-4 px-5 py-3.5">
                <Avatar name={drive.name} className="rounded-md" />
                <div className="min-w-0 flex-1">
                  <p className="truncate font-medium text-ink">{drive.name}</p>
                  <p className="truncate text-xs text-muted">{drive.role_offered}</p>
                </div>
                <dl className="hidden shrink-0 gap-8 text-right sm:flex">
                  <Meta label="Package" value={`₹${drive.package_lpa} LPA`} />
                  <Meta label="Min CGPA" value={drive.min_cgpa} />
                  <Meta label="Branches" value={drive.branches} />
                </dl>
                <Link to="/student/companies" className="shrink-0 rounded-md border border-line px-3 py-1.5 text-xs font-medium text-ink shadow-card hover:border-brand hover:text-brand">
                  View
                </Link>
              </li>
            ))}
          </ul>
        )}
      </Card>
      <ReadinessCard steps={steps} />
      </div>
    </Page>
  );
}

function ReadinessCard({ steps }) {
  const done = steps.filter((s) => s.done).length;
  const pct = Math.round((done / steps.length) * 100);
  return (
    <Card title="Get placement-ready" description={`${done} of ${steps.length} steps done`} flush>
      <div className="px-5 pt-4">
        <div className="h-1.5 overflow-hidden rounded-full bg-slate-100" role="progressbar" aria-valuenow={pct} aria-valuemin={0} aria-valuemax={100} aria-label="Placement readiness">
          <div className="h-full rounded-full bg-brand transition-[width] duration-500" style={{ width: `${Math.max(pct, 4)}%` }} />
        </div>
      </div>
      <ul className="p-2">
        {steps.map((s) => (
          <li key={s.title}>
            <Link to={s.to} className="group flex items-center gap-3 rounded-md px-3 py-2.5 transition-colors hover:bg-slate-50">
              <span
                className={cn(
                  "flex h-5 w-5 shrink-0 items-center justify-center rounded-full border",
                  s.done ? "border-success bg-success text-white" : "border-slate-300 bg-white"
                )}
                aria-hidden="true"
              >
                {s.done && <Check className="h-3 w-3" strokeWidth={3} />}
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

function Meta({ label, value }) {
  return (
    <div>
      <dt className="text-xs text-muted">{label}</dt>
      <dd className="num text-sm font-medium text-ink">{value}</dd>
    </div>
  );
}
