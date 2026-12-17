import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { ArrowLeft, GraduationCap } from "lucide-react";
import { api } from "@/utils/api";

// Shown where the operator hasn't filled a detail in yet (set through environment variables)
function Detail({ value, label }) {
  if (value) return <span className="font-medium text-ink">{value}</span>;
  return <span className="rounded bg-warning-soft px-1.5 py-0.5 text-sm font-medium text-warning">[{label}: to be added]</span>;
}

function useLegal() {
  const [legal, setLegal] = useState(null);
  useEffect(() => { api.get("/legal").then(setLegal).catch(() => setLegal({ grievance_officer: {} })); }, []);
  return legal;
}

function LegalShell({ title, updated, children }) {
  useEffect(() => { document.title = `${title} · PlaceIQ`; return () => { document.title = "PlaceIQ"; }; }, [title]);
  return (
    <div className="min-h-screen bg-canvas">
      <header className="border-b border-line bg-white">
        <div className="mx-auto flex max-w-3xl items-center justify-between px-5 py-4">
          <Link to="/" className="flex items-center gap-2 text-sm font-semibold text-ink">
            <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-brand text-white"><GraduationCap className="h-4 w-4" /></span>
            PlaceIQ
          </Link>
          <Link to="/" className="inline-flex items-center gap-1 text-sm font-medium text-brand hover:text-brand-hover">
            <ArrowLeft className="h-4 w-4" aria-hidden="true" /> Back
          </Link>
        </div>
      </header>
      <main className="mx-auto max-w-3xl px-5 py-10">
        <h1 className="text-3xl font-semibold tracking-tight text-ink">{title}</h1>
        {updated && <p className="mt-2 text-sm text-muted">Last updated {new Date(updated).toLocaleDateString(undefined, { day: "numeric", month: "long", year: "numeric" })}</p>}
        <div className="legal mt-8 space-y-8 text-[15px] leading-relaxed text-ink">{children}</div>
        <p className="mt-12 border-t border-line pt-6 text-sm text-muted">
          <Link to="/privacy" className="text-brand hover:text-brand-hover">Privacy policy</Link> ·{" "}
          <Link to="/terms" className="text-brand hover:text-brand-hover">Terms of use</Link>
        </p>
      </main>
    </div>
  );
}

function Section({ title, children }) {
  return (
    <section>
      <h2 className="mb-3 text-lg font-semibold text-ink">{title}</h2>
      <div className="space-y-3 text-muted [&_strong]:text-ink [&_li]:ml-5 [&_li]:list-disc [&_ul]:space-y-1.5">{children}</div>
    </section>
  );
}

function Grievance({ legal }) {
  const g = legal.grievance_officer || {};
  return (
    <ul>
      <li>Name: <Detail value={g.name} label="Name" /></li>
      <li>Designation: <Detail value={g.designation} label="Designation" /></li>
      <li>Email: <Detail value={g.email} label="Email" /></li>
      <li>Phone: <Detail value={g.phone} label="Phone" /></li>
    </ul>
  );
}

export function PrivacyPolicy() {
  const legal = useLegal();
  if (!legal) return <LegalShell title="Privacy policy" />;
  return (
    <LegalShell title="Privacy policy" updated={legal.policy_version}>
      {legal.public_demo && (
        <p className="rounded-lg border border-amber-200 bg-warning-soft px-4 py-3 text-sm text-warning">
          This is a public demo. Anyone using the shared demo logins can see what is entered here, so please use made-up details, not your real data.
        </p>
      )}

      <Section title="Who we are">
        <p>PlaceIQ is a campus placement platform used by your college's placement cell to run recruitment drives.
          It is operated by <Detail value={legal.operator_name} label="Operator name" />, <Detail value={legal.operator_address} label="Address" />.
          Your college's placement cell decides how your placement data is used; PlaceIQ processes it on the college's behalf.</p>
      </Section>

      <Section title="What we collect">
        <ul>
          <li><strong>Account:</strong> username, email address and password (stored only as a one-way hash).</li>
          <li><strong>Academic profile:</strong> name, roll number, branch, CGPA, number of backlogs, placement status and, if you add it, your phone number.</li>
          <li><strong>Resume and skills:</strong> the resume PDF you upload, the skills and projects read from it, your summary and your certifications.</li>
          <li><strong>Placement activity:</strong> drives you apply to, each application's status history, offers, and your mock interview answers and scores.</li>
          <li><strong>Technical:</strong> sign-in cookies and the IP address of requests, used to keep you signed in and to block password-guessing.</li>
        </ul>
        <p>We do not collect your date of birth, address, Aadhaar, bank details or any payment information.</p>
      </Section>

      <Section title="Why we use it">
        <ul>
          <li>To check which drives you are eligible for and let you apply.</li>
          <li>To let your placement cell manage drives, shortlists, interviews and offers.</li>
          <li>To show how well each drive matches your skills and to run mock interviews.</li>
          <li>To send you notifications about your applications.</li>
          <li>To keep the service secure.</li>
        </ul>
        <p>We do not sell your data and we do not use it for advertising.</p>
      </Section>

      <Section title="Who can see it">
        <ul>
          <li><strong>You.</strong></li>
          <li><strong>Your college's placement cell</strong>, including your full resume and certifications. Other colleges using PlaceIQ cannot see your data.</li>
          <li><strong>Companies you apply to</strong>, when your placement cell shares your application with them for that drive.</li>
          <li><strong>Service providers</strong> that run PlaceIQ for us: Microsoft Azure (servers in India) hosts the application and database.
            {legal.ai_enabled && <> Anthropic (Claude) processes your resume text and mock interview answers to read skills and score answers; it does not use them to train its models.</>}
          </li>
        </ul>
      </Section>

      <Section title="Cookies">
        <p>PlaceIQ uses only the cookies needed to keep you signed in (and to protect forms from cross-site attacks), plus a saved light or dark theme in your browser.
          There are no analytics, advertising or tracking cookies, and no third-party scripts. Fonts are served from PlaceIQ itself.</p>
      </Section>

      <Section title="How long we keep it">
        <p>Your data is kept while your account exists. When you delete your account, or your placement cell removes you, your profile, resume file,
          certifications, applications and interview records are deleted. Your placement cell may also remove accounts after your batch graduates.</p>
      </Section>

      <Section title="Your rights">
        <ul>
          <li><strong>See your data:</strong> download everything we hold about you from <em>Profile → Your data</em>.</li>
          <li><strong>Correct it:</strong> edit your name, phone, skills and resume yourself. Your CGPA and backlogs are corrected by your placement cell.</li>
          <li><strong>Delete it:</strong> delete your account from <em>Profile → Your data</em>. This also withdraws your consent.</li>
          <li><strong>Complain or nominate someone:</strong> contact the grievance officer below.</li>
        </ul>
      </Section>

      <Section title="How we protect it">
        <p>Connections use HTTPS. Passwords are hashed. Each college's data is kept apart by the application and checked again by the database.
          Sign-in is limited after repeated wrong passwords, and signing out or changing your password ends your other sessions.</p>
      </Section>

      <Section title="Age">
        <p>If you are under 18, please create an account only with your parent's or guardian's agreement.</p>
      </Section>

      <Section title="Grievance officer">
        <p>For questions, corrections or complaints about your data, contact:</p>
        <Grievance legal={legal} />
        <p>We will acknowledge your complaint within 48 hours and aim to resolve it within one month.</p>
      </Section>

      <Section title="Changes">
        <p>If we change this policy, we will update the date above and tell you in PlaceIQ before the change applies to you.</p>
      </Section>
    </LegalShell>
  );
}

export function TermsOfUse() {
  const legal = useLegal();
  if (!legal) return <LegalShell title="Terms of use" />;
  return (
    <LegalShell title="Terms of use" updated={legal.policy_version}>
      <Section title="About these terms">
        <p>These terms apply when you use PlaceIQ, operated by <Detail value={legal.operator_name} label="Operator name" />.
          By creating an account you agree to them and to the <Link to="/privacy" className="text-brand hover:text-brand-hover">privacy policy</Link>.</p>
      </Section>
      <Section title="What PlaceIQ does">
        <p>PlaceIQ helps your college's placement cell run recruitment drives and helps you apply to them. PlaceIQ does not guarantee
          interviews, offers or placement. Eligibility rules, shortlists and offers are decided by your placement cell and the recruiting companies.
          Match scores and mock interview scores are guidance only.</p>
        <p>PlaceIQ is free for students. It does not take payments.</p>
      </Section>
      <Section title="Your responsibilities">
        <ul>
          <li>Give accurate information. Your placement cell checks your CGPA and backlogs; false information can lead to your applications or account being removed.</li>
          <li>Upload only your own resume and certificates.</li>
          <li>Keep your password private and don't share your account.</li>
          <li>Don't try to access other people's data, overload the service or get around its security.</li>
        </ul>
      </Section>
      <Section title="Accounts">
        <p>You can delete your account at any time. Your placement cell may suspend or remove accounts that break these terms or after your batch graduates.</p>
      </Section>
      <Section title="Availability">
        <p>We work to keep PlaceIQ available and your data safe, but the service is provided as it is, and there may be interruptions.
          Keep your own copy of your resume and important documents.</p>
      </Section>
      <Section title="Law">
        <p>These terms are governed by the laws of India. Complaints go first to the grievance officer:</p>
        <Grievance legal={legal} />
      </Section>
      <Section title="Changes">
        <p>We may update these terms. We will change the date above and tell you in PlaceIQ before changes apply to you.</p>
      </Section>
    </LegalShell>
  );
}
