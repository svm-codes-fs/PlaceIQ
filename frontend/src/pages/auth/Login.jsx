import { useEffect, useState } from "react";
import { ArrowRight, Bell, Building2, GraduationCap } from "lucide-react";
import { Link, useNavigate } from "react-router-dom";
import { api, HOME } from "@/utils/api";
import { Alert, Field, PrimaryButton, TextInput } from "@/components/ui/Form";

export function Login({ onLogin }) {
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);
  const [demo, setDemo] = useState(null);
  const navigate = useNavigate();

  // On the public demo server the API shares the demo logins; elsewhere it says enabled: false.
  useEffect(() => {
    api.get("/auth/demo").then((d) => d.enabled && setDemo(d)).catch(() => {});
  }, []);

  const signIn = async (user, pass) => {
    setLoading(true);
    setError("");

    try {
      const data = await api.post("/auth/login", { username: user, password: pass });
      onLogin(data.user);
      navigate(HOME[data.user.role]);
    } catch (err) {
      setError(err.message || "An error occurred during login.");
    }

    setLoading(false);
  };

  const handleLogin = (e) => {
    e.preventDefault();
    signIn(username, password);
  };

  return (
    <AuthShell>
      <div className="w-full max-w-[380px]">
        <h1 className="text-[28px] font-semibold tracking-tight text-ink">Welcome back</h1>
        <p className="mt-1.5 text-sm text-muted">Sign in with the account your placement cell gave you, or the one you registered.</p>

        {demo && <DemoLogins demo={demo} disabled={loading} onPick={signIn} />}

        {demo && (
          <div className="my-7 flex items-center gap-3 text-xs text-muted" aria-hidden="true">
            <span className="h-px flex-1 bg-line" />or sign in with your account<span className="h-px flex-1 bg-line" />
          </div>
        )}

        <form onSubmit={handleLogin} className={`space-y-5 ${demo ? "" : "mt-8"}`}>
          {error && <Alert>{error}</Alert>}

          <Field label="Username or email">
            <TextInput
              id="login-username"
              type="text"
              autoComplete="username"
              value={username}
              onChange={(e) => setUsername(e.target.value)}
              required
            />
          </Field>

          <Field label="Password">
            <TextInput
              id="login-password"
              type="password"
              autoComplete="current-password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              required
            />
          </Field>

          <PrimaryButton type="submit" disabled={loading} className="w-full py-2.5">
            {loading ? "Signing in…" : "Sign in"}
          </PrimaryButton>
        </form>

        <p className="mt-6 text-center text-sm text-muted">
          New student?{" "}
          <Link to="/register" className="font-medium text-brand hover:text-brand-hover">Create an account</Link>
        </p>
      </div>
    </AuthShell>
  );
}

const DEMO_ICONS = { Student: GraduationCap, "College admin": Building2 };

// Shared demo accounts, shown only when the server runs as a public demo.
function DemoLogins({ demo, disabled, onPick }) {
  return (
    <section className="mt-7" data-testid="demo-logins" aria-label="Live demo">
      <p className="text-xs font-semibold uppercase tracking-wider text-muted">Explore the live demo</p>
      <div className="mt-3 grid grid-cols-2 gap-3">
        {demo.accounts.map((a) => {
          const Icon = DEMO_ICONS[a.role] || GraduationCap;
          return (
            <button
              key={a.username}
              type="button"
              disabled={disabled}
              onClick={() => onPick(a.username, demo.password)}
              className="group rounded-xl border border-line bg-white p-3.5 text-left shadow-card transition-colors hover:border-brand disabled:opacity-60"
            >
              <span className="flex items-center justify-between">
                <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-brand-soft text-brand">
                  <Icon className="h-4 w-4" aria-hidden="true" />
                </span>
                <ArrowRight className="h-4 w-4 text-slate-300 transition-transform group-hover:translate-x-0.5 group-hover:text-brand" aria-hidden="true" />
              </span>
              <span className="mt-3 block text-sm font-semibold text-ink">{a.role}</span>
              <span className="block font-mono text-xs text-muted">{a.username}</span>
              <span className="sr-only">Sign in as {a.role}</span>
            </button>
          );
        })}
      </div>
      <p className="mt-3 text-xs text-muted">
        Shared sandbox with sample data. Password for both:{" "}
        <code className="rounded bg-slate-100 px-1.5 py-0.5 font-mono text-ink">{demo.password}</code>
      </p>
    </section>
  );
}

// Two-column auth layout: product preview on large screens, form on the right.
export function AuthShell({ children, wide = false }) {
  return (
    <div className="flex min-h-screen bg-white">
      <aside className="relative hidden w-[52%] max-w-[760px] shrink-0 flex-col justify-between border-r border-line bg-canvas p-12 lg:flex xl:p-16">
        <Brand />
        <div>
          <h2 className="max-w-md text-[40px] font-semibold leading-[1.1] tracking-tight text-ink">
            Every placement drive, in one place.
          </h2>
          <p className="mt-4 max-w-md text-base leading-relaxed text-muted">
            Eligibility checks, applications, interviews and offers, for the placement cell and every student.
          </p>
          <ProductPreview />
        </div>
        <p className="text-xs text-muted">PlaceIQ · Built for college placement cells</p>
      </aside>
      <main className={`flex flex-1 flex-col px-5 py-10 sm:px-10 ${wide ? "" : "justify-center"}`}>
        <div className="mb-10 lg:hidden"><Brand /></div>
        <div className="flex flex-1 items-start justify-center lg:items-center">{children}</div>
      </main>
    </div>
  );
}

// Stacked fragments of the real interface (illustrative sample data)
function ProductPreview() {
  const R = 22, C = 2 * Math.PI * R;
  return (
    <div className="relative mt-12 h-[300px] max-w-[520px]" aria-hidden="true">
      {/* Job match */}
      <div className="absolute left-0 top-0 w-[360px] rounded-xl border border-line bg-white p-4 shadow-pop">
        <div className="flex items-center gap-3">
          <span className="flex h-9 w-9 items-center justify-center rounded-lg bg-brand-soft text-sm font-semibold text-brand">M</span>
          <div className="min-w-0 flex-1">
            <p className="text-sm font-semibold text-ink">Microsoft</p>
            <p className="text-xs text-muted">Software Engineer · ₹44 LPA</p>
          </div>
          <div className="text-right">
            <p className="num text-sm font-semibold text-ink">76%</p>
            <p className="text-[10px] text-muted">match</p>
          </div>
        </div>
        <div className="mt-3 h-1.5 overflow-hidden rounded-full bg-slate-100">
          <div className="h-full w-[76%] rounded-full bg-green-600" />
        </div>
        <div className="mt-3 flex flex-wrap gap-1.5">
          {["Data Structures", "System Design", "C++"].map((s) => (
            <span key={s} className="rounded-md bg-green-50 px-2 py-0.5 text-[11px] font-medium text-green-700">{s}</span>
          ))}
          <span className="rounded-md bg-amber-50 px-2 py-0.5 text-[11px] font-medium text-amber-800">Azure · to build</span>
        </div>
      </div>

      {/* Placement rate */}
      <div className="absolute right-0 top-24 flex w-[210px] items-center gap-3 rounded-xl border border-line bg-white p-4 shadow-pop">
        <svg viewBox="0 0 56 56" className="h-14 w-14 shrink-0 -rotate-90">
          <circle cx="28" cy="28" r={R} fill="none" className="stroke-chart-track" strokeWidth="6" />
          <circle cx="28" cy="28" r={R} fill="none" stroke="#16A34A" strokeWidth="6" strokeLinecap="round" strokeDasharray={`${0.62 * C} ${C}`} />
        </svg>
        <div>
          <p className="num text-xl font-semibold text-ink">62%</p>
          <p className="text-xs text-muted">placed this season</p>
        </div>
      </div>

      {/* Drive alert */}
      <div className="absolute bottom-0 left-12 flex w-[330px] items-start gap-3 rounded-xl border border-line bg-white p-4 shadow-pop">
        <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-slate-100 text-ink">
          <Bell className="h-4 w-4" />
        </span>
        <div className="min-w-0">
          <p className="text-sm font-semibold text-ink">Amazon drive opens 29 Dec</p>
          <p className="text-xs text-muted">SDE-1 · CGPA 7.5 and above · CSE, ECE</p>
          <span className="mt-2 inline-flex items-center gap-1.5 rounded-md bg-green-50 px-2 py-0.5 text-[11px] font-medium text-green-700">
            <span className="h-1.5 w-1.5 rounded-full bg-green-600" /> You're eligible
          </span>
        </div>
      </div>
    </div>
  );
}

function Brand() {
  return (
    <div className="flex items-center gap-2.5">
      <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-brand text-white"><GraduationCap className="h-4 w-4" /></span>
      <span className="text-base font-semibold text-ink">PlaceIQ</span>
    </div>
  );
}
