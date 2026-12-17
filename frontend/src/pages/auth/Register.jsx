import { useEffect, useState } from "react";
import { motion } from "framer-motion";
import { AtSign, BookOpen, Building2, GraduationCap, Hash, KeyRound, Phone, UserRound } from "lucide-react";
import { Link, useNavigate } from "react-router-dom";
import { api } from "@/utils/api";
import { Alert, errorMessage } from "@/components/ui/Form";
import { FloatingInput, FloatingSelect, PasswordStrength, Shake, SubmitButton } from "@/components/auth/AuthFields";
import { AuthShell } from "./Login";

const BRANCHES = ["CSE", "ECE", "ME", "CE", "EE", "CHE"];

const EMPTY = {
  college_id: "", username: "", email: "", password: "", name: "",
  roll_no: "", phone: "", branch: "CSE", cgpa: "", backlogs: "0",
};

// Pause on the success state so the check animation is seen before the dashboard opens
const SUCCESS_PAUSE_MS = 650;

// Fields slide in one after another
const list = { hidden: {}, show: { transition: { staggerChildren: 0.04 } } };
const item = { hidden: { opacity: 0, y: 12 }, show: { opacity: 1, y: 0, transition: { duration: 0.3 } } };

export function Register({ onLogin }) {
  const [colleges, setColleges] = useState([]);
  const [form, setForm] = useState(EMPTY);
  const [error, setError] = useState(null);
  const [failures, setFailures] = useState(0);
  const [state, setState] = useState("idle"); // idle | loading | success
  const [accepted, setAccepted] = useState(false);
  const [demo, setDemo] = useState(false);
  const navigate = useNavigate();

  useEffect(() => {
    api.get("/colleges").then(setColleges).catch(() => setColleges([]));
    api.get("/auth/demo").then((d) => setDemo(!!d.enabled)).catch(() => {});
  }, []);

  const set = (key) => (e) => setForm((f) => ({ ...f, [key]: e.target.value }));

  const submit = async (e) => {
    e.preventDefault();
    setState("loading");
    setError(null);
    try {
      const data = await api.post("/auth/register", { ...form, college_id: Number(form.college_id), accept_terms: accepted });
      setState("success");
      setTimeout(() => {
        onLogin(data.user);
        navigate("/student");
      }, SUCCESS_PAUSE_MS);
    } catch (err) {
      setError(errorMessage(err));
      setFailures((n) => n + 1);
      setState("idle");
    }
  };

  return (
    <AuthShell wide>
      <div className="w-full max-w-2xl">
        <span className="inline-flex items-center gap-1.5 rounded-full bg-brand-soft px-3 py-1 text-xs font-medium text-brand">
          <GraduationCap className="h-3.5 w-3.5" /> Student account
        </span>
        <h1 className="mt-3 text-[28px] font-semibold tracking-tight text-ink">Create your account</h1>
        <p className="mt-1.5 text-sm text-muted">Register at your college to see the drives you are eligible for.</p>

        <Shake trigger={failures} className="mt-8">
          <form onSubmit={submit}>
            {error && <div className="mb-5"><Alert items={error.items}>{error.text}</Alert></div>}

            <motion.div variants={list} initial="hidden" animate="show" className="grid gap-4 sm:grid-cols-2">
              <motion.div variants={item} className="sm:col-span-2">
                <FloatingSelect id="reg-college" label="College" icon={Building2} required value={form.college_id} onChange={set("college_id")}
                  options={[{ value: "", label: "Choose your college" }, ...colleges.map((c) => ({ value: c.id, label: `${c.name} (${c.code})` }))]} />
              </motion.div>
              <motion.div variants={item}>
                <FloatingInput id="reg-name" label="Full name" icon={UserRound} required value={form.name} onChange={set("name")} autoComplete="name" />
              </motion.div>
              <motion.div variants={item}>
                <FloatingInput id="reg-roll" label="Roll number" icon={Hash} required value={form.roll_no} onChange={set("roll_no")} />
              </motion.div>
              <motion.div variants={item}>
                <FloatingInput id="reg-username" label="Username" icon={UserRound} required value={form.username} onChange={set("username")} autoComplete="username"
                  validate={(v) => (/^[a-zA-Z0-9_.-]{3,}$/.test(v) ? null : "Use 3+ letters or numbers, no spaces")} />
              </motion.div>
              <motion.div variants={item}>
                <FloatingInput id="reg-email" label="Email" icon={AtSign} type="email" required value={form.email} onChange={set("email")} autoComplete="email"
                  validate={(v) => (/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v) ? null : "That doesn't look like an email address")} />
              </motion.div>
              <motion.div variants={item}>
                <FloatingInput id="reg-password" label="Password (8+ characters)" icon={KeyRound} type="password" required minLength={8}
                  value={form.password} onChange={set("password")} autoComplete="new-password"
                  validate={(v) => (v.length >= 8 ? null : `${8 - v.length} more character${v.length === 7 ? "" : "s"} needed`)}>
                  <PasswordStrength value={form.password} />
                </FloatingInput>
              </motion.div>
              <motion.div variants={item}>
                <FloatingInput id="reg-phone" label="Phone (optional)" icon={Phone} value={form.phone} onChange={set("phone")} autoComplete="tel" inputMode="tel"
                  validate={(v) => (v.replace(/\D/g, "").length >= 10 ? null : "Enter a 10-digit number")} />
              </motion.div>
              <motion.div variants={item}>
                <FloatingSelect id="reg-branch" label="Branch" icon={BookOpen} value={form.branch} onChange={set("branch")} options={BRANCHES} />
              </motion.div>
              <motion.div variants={item} className="grid grid-cols-2 gap-3">
                <FloatingInput id="reg-cgpa" label="CGPA" type="number" step="0.01" min="0" max="10" required value={form.cgpa} onChange={set("cgpa")} inputMode="decimal"
                  validate={(v) => (Number(v) >= 0 && Number(v) <= 10 ? null : "Between 0 and 10")} />
                <FloatingInput id="reg-backlogs" label="Backlogs" type="number" min="0" required value={form.backlogs} onChange={set("backlogs")} />
              </motion.div>
            </motion.div>

            {demo && (
              <p className="mt-6 rounded-lg border border-amber-200 bg-warning-soft px-4 py-3 text-sm text-warning">
                This is a public demo: anyone with the demo logins can see what you enter. Please use made-up details, not your real data.
              </p>
            )}

            {/* Consent must be a clear action: unticked by default, and the server checks it too */}
            <label className="mt-6 flex cursor-pointer items-start gap-3 text-sm text-muted">
              <input type="checkbox" required checked={accepted} onChange={(e) => setAccepted(e.target.checked)}
                className="mt-0.5 h-4 w-4 shrink-0 rounded border-slate-300 text-brand focus:ring-brand" />
              <span>
                I agree to the <Link to="/privacy" target="_blank" className="font-medium text-brand hover:text-brand-hover">privacy policy</Link> and{" "}
                <Link to="/terms" target="_blank" className="font-medium text-brand hover:text-brand-hover">terms of use</Link>, and to my
                college's placement cell using these details for campus placements. I am 18 or older, or my parent or guardian agrees.
              </span>
            </label>

            <div className="mt-6 sm:max-w-xs">
              <SubmitButton state={state} loadingText="Creating account…" successText="Account created">Create account</SubmitButton>
            </div>
          </form>
        </Shake>

        <p className="mt-6 text-sm text-muted">
          Already registered?{" "}
          <Link to="/login" className="font-medium text-brand hover:text-brand-hover">Sign in</Link>
        </p>
      </div>
    </AuthShell>
  );
}
