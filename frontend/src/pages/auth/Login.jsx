import { useEffect, useState } from "react";
import { AnimatePresence, MotionConfig, motion } from "framer-motion";
import { Bell, Building2, GraduationCap, KeyRound, PlayCircle, UserRound } from "lucide-react";
import { Link, useNavigate } from "react-router-dom";
import { api, HOME } from "@/utils/api";
import { Alert } from "@/components/ui/Form";
import { FloatingInput, RoleSwitch, Shake, SubmitButton } from "@/components/auth/AuthFields";

const ROLES = [
  { key: "student", label: "Student", icon: GraduationCap, demoRole: "Student",
    title: "Welcome back", text: "Sign in to see drives matched to your profile.", userLabel: "Username or email" },
  { key: "admin", label: "Placement cell", icon: Building2, demoRole: "College admin",
    title: "Placement cell sign-in", text: "Manage drives, applicants and offers for your college.", userLabel: "Admin username or email" },
];

// Pause on the success state so the check animation is seen before the dashboard opens
const SUCCESS_PAUSE_MS = 650;

export function Login({ onLogin }) {
  const [role, setRole] = useState("student");
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [failures, setFailures] = useState(0);
  const [state, setState] = useState("idle"); // idle | loading | success
  const [demo, setDemo] = useState(null);
  const navigate = useNavigate();
  const current = ROLES.find((r) => r.key === role);

  // On the public demo server the API shares the demo logins; elsewhere it says enabled: false.
  useEffect(() => {
    api.get("/auth/demo").then((d) => d.enabled && setDemo(d)).catch(() => {});
  }, []);

  const signIn = async (user, pass) => {
    setState("loading");
    setError("");
    try {
      const data = await api.post("/auth/login", { username: user, password: pass });
      setState("success");
      setTimeout(() => {
        onLogin(data.user);
        navigate(HOME[data.user.role]);
      }, SUCCESS_PAUSE_MS);
    } catch (err) {
      setError(err.message || "An error occurred during login.");
      setFailures((n) => n + 1);
      setState("idle");
    }
  };

  const handleLogin = (e) => {
    e.preventDefault();
    signIn(username, password);
  };

  const demoAccount = demo?.accounts.find((a) => a.role === current.demoRole);

  return (
    <AuthShell>
      <div className="w-full max-w-[400px]">
        <RoleSwitch roles={ROLES} value={role} onChange={setRole} />

        <div className="mt-8 min-h-[76px]">
          <AnimatePresence mode="wait" initial={false}>
            <motion.div key={role} initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -10 }} transition={{ duration: 0.2 }}>
              <AnimatedTitle text={current.title} />
              <p className="mt-1.5 text-sm text-muted">{current.text}</p>
            </motion.div>
          </AnimatePresence>
        </div>

        {demoAccount && (
          <motion.div layout className="mt-6" data-testid="demo-logins">
            <button
              type="button"
              disabled={state !== "idle"}
              onClick={() => signIn(demoAccount.username, demo.password)}
              className="group flex w-full items-center gap-3 rounded-xl border border-dashed border-brand/40 bg-brand-soft/60 px-4 py-3 text-left transition-colors hover:border-brand hover:bg-brand-soft disabled:opacity-60"
            >
              <PlayCircle className="h-5 w-5 shrink-0 text-brand transition-transform duration-300 group-hover:scale-110" aria-hidden="true" />
              <span className="min-w-0 flex-1">
                <span className="block text-sm font-semibold text-ink">Sign in as {current.demoRole}</span>
                <span className="block text-xs text-muted">One click into the live demo · <span className="font-mono">{demoAccount.username}</span></span>
              </span>
            </button>
            <p className="mt-2 text-xs text-muted">
              Shared sandbox with sample data. Demo password:{" "}
              <code className="rounded bg-slate-100 px-1.5 py-0.5 font-mono text-ink">{demo.password}</code>
            </p>
          </motion.div>
        )}

        {demo && (
          <div className="my-7 flex items-center gap-3 text-xs text-muted" aria-hidden="true">
            <span className="h-px flex-1 bg-line" />or use your account<span className="h-px flex-1 bg-line" />
          </div>
        )}

        <Shake trigger={failures} className={demo ? "" : "mt-8"}>
          <form onSubmit={handleLogin} className="space-y-4">
            {error && <Alert>{error}</Alert>}
            <FloatingInput id="login-username" label={current.userLabel} icon={UserRound} autoComplete="username"
              value={username} onChange={(e) => setUsername(e.target.value)} required />
            <FloatingInput id="login-password" label="Password" icon={KeyRound} type="password" autoComplete="current-password"
              value={password} onChange={(e) => setPassword(e.target.value)} required />
            <div className="pt-2">
              <SubmitButton state={state} loadingText="Signing in…" successText="Signed in">Sign in</SubmitButton>
            </div>
          </form>
        </Shake>

        <AnimatePresence mode="wait" initial={false}>
          <motion.p key={role} initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}
            className="mt-6 text-center text-sm text-muted">
            {role === "student" ? (
              <>New student?{" "}<Link to="/register" className="font-medium text-brand hover:text-brand-hover">Create an account</Link></>
            ) : (
              <>Placement cell accounts are set up for your college by PlaceIQ.</>
            )}
          </motion.p>
        </AnimatePresence>
      </div>
    </AuthShell>
  );
}

// Heading whose words rise in one after another
function AnimatedTitle({ text }) {
  return (
    <h1 className="text-[28px] font-semibold tracking-tight text-ink" aria-label={text}>
      {text.split(" ").map((w, i) => (
        <motion.span key={`${w}-${i}`} aria-hidden="true" className="mr-[0.25em] inline-block"
          initial={{ opacity: 0, y: 14, filter: "blur(4px)" }} animate={{ opacity: 1, y: 0, filter: "blur(0px)" }}
          transition={{ duration: 0.35, delay: i * 0.07 }}>
          {w}
        </motion.span>
      ))}
    </h1>
  );
}

// Two-column auth layout: product preview on large screens, form on the right.
export function AuthShell({ children, wide = false }) {
  return (
    <MotionConfig reducedMotion="user">
      <div className="flex min-h-screen bg-white">
        <aside className="relative hidden w-[52%] max-w-[760px] shrink-0 flex-col justify-between overflow-hidden border-r border-line bg-canvas p-12 lg:flex xl:p-16">
          <Brand />
          <div>
            <motion.h2 initial={{ opacity: 0, y: 16 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.5 }}
              className="max-w-md text-[40px] font-semibold leading-[1.1] tracking-tight text-ink">
              Every placement drive,{" "}
              <span className="bg-gradient-to-r from-brand via-sky-500 to-violet-500 bg-clip-text text-transparent">in one place.</span>
            </motion.h2>
            <motion.p initial={{ opacity: 0, y: 16 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.5, delay: 0.08 }}
              className="mt-4 max-w-md text-base leading-relaxed text-muted">
              Eligibility checks, applications, interviews and offers, for the placement cell and every student.
            </motion.p>
            <ProductPreview />
          </div>
          <p className="text-xs text-muted">PlaceIQ · Built for college placement cells · Preview shows sample data</p>
        </aside>
        <main className={`flex flex-1 flex-col px-5 py-10 sm:px-10 ${wide ? "" : "justify-center"}`}>
          <div className="mb-10 lg:hidden"><Brand /></div>
          <motion.div initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.4 }}
            className="flex flex-1 items-start justify-center lg:items-center">
            {children}
          </motion.div>
          <nav className="mt-10 flex justify-center gap-4 text-xs text-muted" aria-label="Legal">
            <Link to="/privacy" className="hover:text-ink">Privacy policy</Link>
            <Link to="/terms" className="hover:text-ink">Terms of use</Link>
          </nav>
        </main>
      </div>
    </MotionConfig>
  );
}

// A card that drifts in, then floats gently
function Floating({ delay = 0, className, children }) {
  return (
    <motion.div className={className}
      initial={{ opacity: 0, y: 24 }}
      animate={{ opacity: 1, y: [0, -6, 0] }}
      transition={{ opacity: { duration: 0.5, delay }, y: { duration: 6, delay, repeat: Infinity, ease: "easeInOut" } }}>
      {children}
    </motion.div>
  );
}

// Stacked fragments of the real interface (illustrative sample data)
function ProductPreview() {
  const R = 22, C = 2 * Math.PI * R;
  return (
    <div className="relative mt-12 h-[300px] max-w-[520px]" aria-hidden="true">
      <Floating delay={0.15} className="absolute left-0 top-0 w-[360px] rounded-xl border border-line bg-white p-4 shadow-pop">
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
          <motion.div className="h-full rounded-full bg-green-600" initial={{ width: "0%" }} animate={{ width: "76%" }} transition={{ duration: 1.1, delay: 0.5, ease: "easeOut" }} />
        </div>
        <div className="mt-3 flex flex-wrap gap-1.5">
          {["Data Structures", "System Design", "C++"].map((s, i) => (
            <motion.span key={s} initial={{ opacity: 0, scale: 0.8 }} animate={{ opacity: 1, scale: 1 }} transition={{ delay: 0.8 + i * 0.08 }}
              className="rounded-md bg-green-50 px-2 py-0.5 text-[11px] font-medium text-green-700">{s}</motion.span>
          ))}
          <motion.span initial={{ opacity: 0, scale: 0.8 }} animate={{ opacity: 1, scale: 1 }} transition={{ delay: 1.05 }}
            className="rounded-md bg-amber-50 px-2 py-0.5 text-[11px] font-medium text-amber-800">Azure · to build</motion.span>
        </div>
      </Floating>

      <Floating delay={0.35} className="absolute right-0 top-24 flex w-[210px] items-center gap-3 rounded-xl border border-line bg-white p-4 shadow-pop">
        <svg viewBox="0 0 56 56" className="h-14 w-14 shrink-0 -rotate-90">
          <circle cx="28" cy="28" r={R} fill="none" className="stroke-chart-track" strokeWidth="6" />
          <motion.circle cx="28" cy="28" r={R} fill="none" stroke="#16A34A" strokeWidth="6" strokeLinecap="round"
            initial={{ strokeDasharray: `0 ${C}` }} animate={{ strokeDasharray: `${0.62 * C} ${C}` }} transition={{ duration: 1.2, delay: 0.7, ease: "easeOut" }} />
        </svg>
        <div>
          <p className="num text-xl font-semibold text-ink">62%</p>
          <p className="text-xs text-muted">placed this season</p>
        </div>
      </Floating>

      <Floating delay={0.55} className="absolute bottom-0 left-12 flex w-[330px] items-start gap-3 rounded-xl border border-line bg-white p-4 shadow-pop">
        <motion.span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-slate-100 text-ink"
          animate={{ rotate: [0, -14, 12, -8, 0] }} transition={{ duration: 0.8, delay: 1.4, repeat: Infinity, repeatDelay: 5 }}>
          <Bell className="h-4 w-4" />
        </motion.span>
        <div className="min-w-0">
          <p className="text-sm font-semibold text-ink">Amazon drive opens 29 Dec</p>
          <p className="text-xs text-muted">SDE-1 · CGPA 7.5 and above · CSE, ECE</p>
          <span className="mt-2 inline-flex items-center gap-1.5 rounded-md bg-green-50 px-2 py-0.5 text-[11px] font-medium text-green-700">
            <span className="relative flex h-1.5 w-1.5">
              <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-green-500 opacity-70" />
              <span className="relative inline-flex h-1.5 w-1.5 rounded-full bg-green-600" />
            </span>
            You're eligible
          </span>
        </div>
      </Floating>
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
