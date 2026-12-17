import { useState, useEffect } from "react";
import { Link } from "react-router-dom";
import { Users, Briefcase, FileText, TrendingUp, CalendarDays, ArrowRight, BarChart3 } from "lucide-react";
import { api } from "@/utils/api";
import { StatusBadge } from "@/components/ui/StatusBadge";
import { Avatar, Card, EmptyState, LoadingRows, Page, PageHeader, StatCard } from "@/components/ui/Page";

const FUNNEL = [
  { status: "Applied", label: "Applied", color: "#94A3B8" },
  { status: "Shortlisted", label: "Shortlisted", color: "#0EA5E9" },
  { status: "Interview", label: "Interview", color: "#F59E0B" },
  { status: "Offered", label: "Offer made", color: "#2563EB" },
  { status: "Accepted", label: "Offer accepted", color: "#16A34A" },
];

// Drive status colours for the applicants chart
const DRIVE_COLORS = { Upcoming: "#2563EB", Ongoing: "#F59E0B", Completed: "#94A3B8" };

const fmtDate = (d) => new Date(d).toLocaleDateString(undefined, { day: "numeric", month: "short", year: "numeric" });

function Legend({ items }) {
  return (
    <ul className="hidden flex-wrap items-center gap-x-4 gap-y-1 sm:flex">
      {items.map((i) => (
        <li key={i.label} className="flex items-center gap-1.5 text-xs text-muted">
          <span className="h-2.5 w-2.5 rounded-sm" style={{ background: i.color }} aria-hidden="true" />
          {i.label}
        </li>
      ))}
    </ul>
  );
}

// Horizontal bars: applicants per drive, coloured by drive status
function ApplicantsByDrive({ drives }) {
  if (!drives) return <LoadingRows rows={5} className="p-0" />;
  const top = [...drives].sort((a, b) => b.applicant_count - a.applicant_count).slice(0, 7);
  if (top.length === 0) {
    return <EmptyState icon={BarChart3} title="No drives yet" description="Applicants per drive appear here once you add drives." />;
  }
  const max = Math.max(1, ...top.map((d) => d.applicant_count));
  return (
    <ul className="space-y-4" aria-label="Applicants per drive">
      {top.map((d) => (
        <li key={d.id} className="grid grid-cols-[minmax(0,9rem)_1fr_2.5rem] items-center gap-3 text-sm">
          <span className="truncate text-ink" title={`${d.name} · ${d.status}`}>{d.name}</span>
          <span className="h-3 overflow-hidden rounded-full bg-slate-100">
            <span
              className="block h-full rounded-full"
              style={{ width: `${Math.max(2, (d.applicant_count / max) * 100)}%`, background: DRIVE_COLORS[d.status] || DRIVE_COLORS.Completed }}
            />
          </span>
          <span className="num text-right font-semibold text-ink">{d.applicant_count}</span>
        </li>
      ))}
    </ul>
  );
}

// Donut of placed vs not yet placed students
function PlacementDonut({ placed, total, rate }) {
  const R = 52, C = 2 * Math.PI * R;
  const share = total > 0 ? placed / total : 0;
  return (
    <div className="flex flex-col items-center">
      <div className="relative">
        <svg viewBox="0 0 140 140" className="h-44 w-44 -rotate-90" role="img"
          aria-label={`${placed} of ${total} students placed (${rate}%)`}>
          <circle cx="70" cy="70" r={R} fill="none" className="stroke-chart-track" strokeWidth="16" />
          {share > 0 && (
            <circle cx="70" cy="70" r={R} fill="none" stroke="#16A34A" strokeWidth="16" strokeLinecap="round"
              strokeDasharray={`${share * C} ${C}`} />
          )}
        </svg>
        <div className="absolute inset-0 flex flex-col items-center justify-center">
          <span className="num text-3xl font-semibold tracking-tight text-ink">{rate}%</span>
          <span className="text-xs text-muted">placed</span>
        </div>
      </div>
      <dl className="mt-5 grid w-full grid-cols-2 gap-3">
        <div className="rounded-lg bg-success-soft px-3 py-2.5">
          <dt className="flex items-center gap-1.5 text-xs text-muted"><span className="h-2 w-2 rounded-full bg-green-600" />Placed</dt>
          <dd className="num mt-0.5 text-lg font-semibold text-ink">{placed.toLocaleString()}</dd>
        </div>
        <div className="rounded-lg bg-slate-50 px-3 py-2.5">
          <dt className="flex items-center gap-1.5 text-xs text-muted"><span className="h-2 w-2 rounded-full bg-slate-300" />Not placed</dt>
          <dd className="num mt-0.5 text-lg font-semibold text-ink">{(total - placed).toLocaleString()}</dd>
        </div>
      </dl>
    </div>
  );
}

export function AdminDashboard({ user }) {
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [allDrives, setAllDrives] = useState(null);

  useEffect(() => {
    api.get("/admin/dashboard").then(setData).finally(() => setLoading(false));
    api.get("/admin/companies").then(setAllDrives).catch(() => setAllDrives([]));
  }, []);

  if (loading || !data) {
    return (
      <Page>
        <div className="h-8 w-48 animate-pulse rounded bg-slate-200" />
        <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
          {[1, 2, 3, 4].map((i) => <div key={i} className="h-32 animate-pulse rounded-xl bg-white" />)}
        </div>
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
          <div className="h-80 animate-pulse rounded-xl bg-white lg:col-span-8" />
          <div className="h-80 animate-pulse rounded-xl bg-white lg:col-span-4" />
        </div>
      </Page>
    );
  }

  const { stats, funnel, recent_applications } = data;
  const funnelMax = Math.max(1, ...FUNNEL.map((f) => funnel[f.status] || 0));
  const upcomingAll = allDrives ? allDrives.filter((c) => c.status === "Upcoming") : null;
  const upcoming = upcomingAll
    ? [...upcomingAll].sort((a, b) => (a.visit_date || "9").localeCompare(b.visit_date || "9")).slice(0, 5)
    : null;
  const inProcess = (funnel.Shortlisted || 0) + (funnel.Interview || 0);

  return (
    <Page>
      <PageHeader
        title="Dashboard"
        description={`Placement overview for ${user?.college?.name || "your college"}.`}
        actions={
          <Link to="/admin/applications" className="inline-flex items-center gap-1.5 rounded-lg bg-brand px-3.5 py-2 text-sm font-medium text-white shadow-card hover:bg-brand-hover">
            View applications <ArrowRight className="h-4 w-4" />
          </Link>
        }
      />

      <section className="grid grid-cols-2 gap-4 lg:grid-cols-4">
        <StatCard label="Students" value={stats.total_students.toLocaleString()} icon={Users} tone="brand" />
        <StatCard label="Recruitment drives" value={stats.total_companies.toLocaleString()} icon={Briefcase} tone="violet"
          chip={upcomingAll ? `${upcomingAll.length} upcoming` : null} />
        <StatCard label="Applications" value={stats.total_applications.toLocaleString()} icon={FileText} tone="warning"
          chip={`${inProcess} in process`} />
        <StatCard label="Placement rate" value={`${stats.placement_rate}%`} icon={TrendingUp} tone="success"
          chip={`${stats.placed_students.toLocaleString()} of ${stats.total_students.toLocaleString()} placed`} />
      </section>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        <Card title="Applicants by drive" description="Drives with the most applicants" className="lg:col-span-8"
          actions={<Legend items={[
            { label: "Upcoming", color: DRIVE_COLORS.Upcoming },
            { label: "Ongoing", color: DRIVE_COLORS.Ongoing },
            { label: "Completed", color: DRIVE_COLORS.Completed },
          ]} />}>
          <ApplicantsByDrive drives={allDrives} />
        </Card>

        <Card title="Placement status" description="Students placed so far" className="lg:col-span-4">
          <PlacementDonut placed={stats.placed_students} total={stats.total_students} rate={stats.placement_rate} />
        </Card>
      </div>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        <Card title="Recent applications" className="lg:col-span-8" flush
          actions={<Link to="/admin/applications" className="text-sm font-medium text-brand hover:text-brand-hover">View all</Link>}>
          {recent_applications.length === 0 ? (
            <EmptyState icon={FileText} title="No applications yet" description="Applications appear here as students apply to drives." />
          ) : (
            <div className="overflow-x-auto">
              <table className="table-base">
                <thead>
                  <tr><th>Student</th><th>Drive</th><th>Status</th><th className="text-right">Applied on</th></tr>
                </thead>
                <tbody>
                  {recent_applications.map((app) => (
                    <tr key={app.id}>
                      <td>
                        <span className="flex items-center gap-2.5">
                          <Avatar name={app.student_name} className="bg-brand-soft text-brand" />
                          <span className="font-medium">{app.student_name}</span>
                        </span>
                      </td>
                      <td className="text-muted">{app.company_name}</td>
                      <td><StatusBadge status={app.status} /></td>
                      <td className="num whitespace-nowrap text-right text-muted">{fmtDate(app.date)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </Card>

        <Card title="Recruitment funnel" description="Applications currently at each stage" className="lg:col-span-4">
          <ul className="space-y-4">
            {FUNNEL.map((f) => {
              const count = funnel[f.status] || 0;
              return (
                <li key={f.status}>
                  <div className="mb-1.5 flex items-center justify-between text-sm">
                    <span className="flex items-center gap-2 text-ink">
                      <span className="h-2 w-2 rounded-full" style={{ background: f.color }} aria-hidden="true" />
                      {f.label}
                    </span>
                    <span className="num font-semibold text-ink">{count}</span>
                  </div>
                  <div className="h-2 overflow-hidden rounded-full bg-slate-100">
                    <div className="h-full rounded-full" style={{ width: `${(count / funnelMax) * 100}%`, background: f.color }} />
                  </div>
                </li>
              );
            })}
          </ul>
          {(funnel.Rejected || 0) > 0 && (
            <p className="mt-4 border-t border-line pt-3 text-sm text-muted">
              <span className="num font-medium text-ink">{funnel.Rejected}</span> rejected
              {(funnel.Declined || 0) > 0 && <> · <span className="num font-medium text-ink">{funnel.Declined}</span> declined</>}
              {(funnel.Expired || 0) > 0 && <> · <span className="num font-medium text-ink">{funnel.Expired}</span> expired</>}
            </p>
          )}
        </Card>
      </div>

      <Card title="Upcoming drives" flush
        actions={<Link to="/admin/companies" className="text-sm font-medium text-brand hover:text-brand-hover">Manage drives</Link>}>
        {!upcoming ? (
          <LoadingRows rows={3} />
        ) : upcoming.length === 0 ? (
          <EmptyState icon={CalendarDays} title="No upcoming drives" description="Add a recruitment drive from the Companies page." />
        ) : (
          <div className="overflow-x-auto">
            <table className="table-base">
              <thead>
                <tr><th>Company</th><th>Role</th><th className="text-right">Package</th><th>Eligibility</th><th>Drive date</th><th className="text-right">Applicants</th></tr>
              </thead>
              <tbody>
                {upcoming.map((d) => (
                  <tr key={d.id}>
                    <td>
                      <span className="flex items-center gap-2.5">
                        <Avatar name={d.name} className="rounded-lg" />
                        <span className="font-medium">{d.name}</span>
                      </span>
                    </td>
                    <td className="text-muted">{d.role_offered}</td>
                    <td className="num text-right font-medium">₹{d.package_lpa} LPA</td>
                    <td className="text-muted">CGPA ≥ {d.min_cgpa} · {d.allowed_branches.join(", ")}</td>
                    <td className="num whitespace-nowrap text-muted">{d.visit_date ? fmtDate(d.visit_date) : "To be announced"}</td>
                    <td className="num text-right font-semibold">{d.applicant_count}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Card>
    </Page>
  );
}
