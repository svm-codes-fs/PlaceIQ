import { useState, useEffect } from "react";
import { Link } from "react-router-dom";
import { Briefcase, AlertCircle, Lock, Sparkles } from "lucide-react";
import { api } from "@/utils/api";
import { Alert, Select, errorMessage } from "@/components/ui/Form";
import { Avatar, Card, EmptyState, LoadingRows, Page, PageHeader, SearchInput, Tabs } from "@/components/ui/Page";
import { StatusBadge } from "@/components/ui/StatusBadge";
import { useToast } from "@/components/ui/Toast";
import { fuzzyMatch, shortDate, whenInWords } from "@/utils/format";
import { motion } from "framer-motion";
import { ScoreBar, SkillChips } from "@/components/ui/SkillInput";

const SORTS = [
  { value: "match", label: "Best match" },
  { value: "date", label: "Drive date" },
  { value: "package", label: "Highest package" },
];

const FILTERS = [
  { key: "all", label: "All drives" },
  { key: "eligible", label: "Eligible" },
  { key: "applied", label: "Applied" },
];

export function StudentCompanies() {
  const [companies, setCompanies] = useState([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState("");
  const [filter, setFilter] = useState("all");
  const [applyingId, setApplyingId] = useState(null);
  const [message, setMessage] = useState(null);
  const [sort, setSort] = useState("match");
  const [hasProfile, setHasProfile] = useState(true);

  const load = () => api.get("/student/companies").then(setCompanies).finally(() => setLoading(false));
  useEffect(() => { load(); }, []);
  useEffect(() => {
    api.get("/student/profile").then((p) => setHasProfile(p.skills.length > 0 || p.profile_summary.trim().length > 0)).catch(() => {});
  }, []);

  const toast = useToast();
  const [justApplied, setJustApplied] = useState(null);

  // Optimistic: the row shows "Applied" at once (well under 400 ms) and rolls back if the server says no
  const handleApply = async (company) => {
    setApplyingId(company.id);
    setMessage(null);
    setJustApplied(company.id);
    setCompanies((list) => list.map((c) => (c.id === company.id ? { ...c, application_status: "Applied" } : c)));
    try {
      const data = await api.post(`/student/apply/${company.id}`);
      toast(data.message);
      load();
    } catch (err) {
      setJustApplied(null);
      setCompanies((list) => list.map((c) => (c.id === company.id ? { ...c, application_status: null } : c)));
      setMessage({ type: "error", ...errorMessage(err) });
    }
    setApplyingId(null);
  };

  const q = search.toLowerCase();
  // Open drives you can act on come first; within that, the chosen order
  const isOpen = (c) => c.status === "Upcoming";
  const order = {
    match: (a, b) => b.score - a.score,
    date: (a, b) => String(a.visit_date || "9999").localeCompare(String(b.visit_date || "9999")),
    package: (a, b) => b.package_lpa - a.package_lpa,
  }[sort];
  const filtered = companies.filter((c) =>
    fuzzyMatch(q, c.name, c.role_offered) &&
    (filter === "all" ||
      (filter === "eligible" && c.is_eligible && !c.application_status) ||
      (filter === "applied" && c.application_status))
  ).sort((a, b) => (isOpen(b) - isOpen(a)) || order(a, b));

  return (
    <Page>
      <PageHeader
        title="Opportunities"
        description={`${companies.filter((c) => c.is_eligible).length} of ${companies.length} drives match your profile. Each drive shows how well it fits your skills.`}
      />

      {message && <Alert type={message.type} items={message.items}>{message.text}</Alert>}

      {!hasProfile && (
        <div className="flex flex-col gap-3 rounded-lg border border-blue-200 bg-brand-soft px-5 py-4 sm:flex-row sm:items-center">
          <Sparkles className="h-5 w-5 shrink-0 text-brand" aria-hidden="true" />
          <p className="flex-1 text-sm text-ink">Add your skills or upload your resume to get accurate match scores.</p>
          <Link to="/student/resume" className="text-sm font-medium text-brand hover:text-brand-hover">Set up profile</Link>
        </div>
      )}

      <Card flush>
        <div className="flex flex-col gap-3 border-b border-line px-4 py-3 sm:flex-row sm:flex-wrap sm:items-center sm:justify-between">
          <Tabs value={filter} onChange={setFilter} options={FILTERS} />
          <div className="flex flex-col gap-2 sm:min-w-0 sm:flex-1 sm:flex-row sm:flex-wrap sm:items-center sm:justify-end">
            <SearchInput value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Search company or role" label="Search companies" className="w-full sm:w-auto sm:min-w-[12rem] sm:max-w-xs sm:flex-1" />
            <label className="flex items-center gap-2 text-sm text-muted">
              <span className="shrink-0">Sort</span>
              <Select value={sort} onChange={(e) => setSort(e.target.value)} options={SORTS} aria-label="Sort drives" className="min-w-[10.5rem]" />
            </label>
          </div>
        </div>
        {loading ? (
          <LoadingRows rows={5} />
        ) : filtered.length === 0 ? (
          <EmptyState icon={Briefcase} title="No drives found" description="Try a different filter, or check back when new drives are posted." />
        ) : (
          <ul className="divide-y divide-line">
            {filtered.map((company) => (
              <li key={company.id} className="px-5 py-4">
                <div className="flex items-center gap-4">
                  <Avatar name={company.name} className="rounded-md" />
                  <div className="min-w-0 flex-1">
                    <p className="truncate font-medium text-ink">{company.name}</p>
                    <p className="truncate text-xs text-muted">{company.role_offered}</p>
                    <div className="mt-1.5"><ScoreBar score={company.score} /></div>
                  </div>
                  <dl className="hidden shrink-0 gap-8 text-right xl:flex">
                    <Meta label="Package" value={`₹${company.package_lpa} LPA`} />
                    <Meta label="Min CGPA" value={company.min_cgpa} />
                    <Meta label="Max backlogs" value={company.max_backlogs} />
                    <Meta label="Drive date" value={shortDate(company.visit_date)} />
                  </dl>
                  <div className="flex w-28 shrink-0 justify-end">
                    {company.application_status ? (
                      // Pulse once to confirm the application went through
                      <motion.span
                        key={justApplied === company.id ? "pulse" : "still"}
                        className="relative inline-flex rounded-md"
                        initial={justApplied === company.id ? { scale: 0.85 } : false}
                        animate={{ scale: [0.85, 1.12, 1] }}
                        transition={{ duration: 0.45, ease: "easeOut" }}
                      >
                        {justApplied === company.id && (
                          <motion.span className="absolute inset-0 rounded-md ring-2 ring-brand" aria-hidden="true"
                            initial={{ opacity: 0.6, scale: 1 }} animate={{ opacity: 0, scale: 1.6 }} transition={{ duration: 0.7 }} />
                        )}
                        <StatusBadge status={company.application_status} />
                      </motion.span>
                    ) : !company.is_eligible ? (
                      <span className="rounded-md bg-slate-100 px-2.5 py-1 text-xs font-medium text-muted">Ineligible</span>
                    ) : company.status !== "Upcoming" ? (
                      <span className="inline-flex items-center gap-1 whitespace-nowrap rounded-md bg-slate-100 px-2.5 py-1 text-xs font-medium text-muted">
                        <Lock className="h-3 w-3" aria-hidden="true" /> Closed
                      </span>
                    ) : (
                      // Many drives per screen: Apply is a quiet outline button, not a row of loud primaries
                      <button onClick={() => handleApply(company)} disabled={applyingId === company.id}
                        className="inline-flex min-h-[36px] items-center justify-center whitespace-nowrap rounded-md border border-brand/40 px-4 text-sm font-semibold text-brand transition-[background-color,transform] hover:bg-brand-soft active:scale-[0.97] disabled:opacity-60">
                        Apply
                      </button>
                    )}
                  </div>
                </div>
                <p className="num mt-2 pl-12 text-xs text-muted xl:hidden">
                  ₹{company.package_lpa} LPA · Min CGPA {company.min_cgpa} · Max backlogs {company.max_backlogs}
                </p>
                {company.status === "Upcoming" && company.visit_date && !company.application_status && company.is_eligible
                  && new Date(company.visit_date) >= new Date(new Date().toDateString()) && (
                  <p className="mt-2 pl-12 text-xs font-medium text-brand">Drive {whenInWords(company.visit_date).toLowerCase()}</p>
                )}

                {/* How the student's skills line up with the drive */}
                {(company.matched_skills.length > 0 || company.missing_skills.length > 0) && (
                  <div className="mt-3 flex flex-col gap-2 sm:ml-12 md:flex-row md:gap-6">
                    {company.matched_skills.length > 0 && (
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span className="text-xs font-medium text-muted">You have</span>
                        <SkillChips skills={company.matched_skills} tone="matched" />
                      </div>
                    )}
                    {company.missing_skills.length > 0 && (
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span className="text-xs font-medium text-muted">Skills to build</span>
                        <SkillChips skills={company.missing_skills} tone="missing" />
                      </div>
                    )}
                  </div>
                )}

                {/* Eligible, but the drive has stopped taking applications */}
                {company.is_eligible && !company.application_status && company.status !== "Upcoming" && (
                  <p className="mt-3 flex items-start gap-2 rounded-md bg-slate-50 px-3 py-2 text-xs text-muted sm:ml-12">
                    <Lock className="mt-0.5 h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                    {company.status === "Ongoing"
                      ? "Applications are closed: this drive is already under way. You meet its requirements, so watch for its next drive."
                      : "Applications are closed: this drive has finished."}
                  </p>
                )}

                {/* Why the student cannot apply */}
                {!company.is_eligible && !company.application_status && (
                  <ul className="mt-3 space-y-1 rounded-md bg-slate-50 px-3 py-2 sm:ml-12">
                    {company.ineligibility_reasons.map((reason) => (
                      <li key={reason} className="flex items-start gap-2 text-xs text-muted">
                        <AlertCircle className="mt-0.5 h-3.5 w-3.5 shrink-0 text-danger" /> {reason}
                      </li>
                    ))}
                  </ul>
                )}
              </li>
            ))}
          </ul>
        )}
      </Card>
    </Page>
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
