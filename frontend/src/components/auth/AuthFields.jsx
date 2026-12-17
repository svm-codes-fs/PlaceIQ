// Animated building blocks for the sign-in and sign-up pages.
import { useEffect, useState } from "react";
import { AnimatePresence, motion, useAnimationControls } from "framer-motion";
import { ArrowRight, ChevronDown, Eye, EyeOff, Loader2 } from "lucide-react";
import { cn } from "@/utils/cn";

const fieldBox =
  "peer block h-14 w-full rounded-xl border border-line bg-white pb-1.5 pt-5 text-sm text-ink shadow-card outline-none " +
  "transition-[border-color,box-shadow] duration-200 focus:border-brand focus:ring-4 focus:ring-brand/10";

const floatLabel =
  "pointer-events-none absolute top-2 text-2xs font-medium text-muted transition-all duration-200 " +
  "peer-placeholder-shown:top-[18px] peer-placeholder-shown:text-sm peer-placeholder-shown:font-normal " +
  "peer-focus:top-2 peer-focus:text-2xs peer-focus:font-medium peer-focus:text-brand";

// Gradient line that grows from the left while the field is focused
function FocusLine() {
  return (
    <span
      aria-hidden="true"
      className="pointer-events-none absolute bottom-0 left-3 right-3 h-0.5 origin-left scale-x-0 rounded-full bg-gradient-to-r from-brand via-sky-400 to-violet-500 transition-transform duration-300 peer-focus:scale-x-100"
    />
  );
}

// Leading icon that gives a small pulse on every keystroke
function PulseIcon({ icon: Icon, pulse }) {
  return (
    <span className="pointer-events-none absolute inset-y-0 left-3.5 flex items-center text-slate-400 transition-colors group-focus-within:text-brand">
      <motion.span key={pulse} animate={pulse ? { scale: [1, 1.3, 1] } : {}} transition={{ duration: 0.22 }} className="flex">
        <Icon className="h-4 w-4" />
      </motion.span>
    </span>
  );
}

export function FloatingInput({ id, label, icon, type = "text", value, onChange, hint, validate, className, children, ...props }) {
  const [show, setShow] = useState(false);
  // Inline check: shown once the user leaves the field, then updates live as they fix it
  const [touched, setTouched] = useState(false);
  const problem = touched && validate && value ? validate(value) : null;
  const [caps, setCaps] = useState(false);
  const [pulse, setPulse] = useState(0);
  const isPassword = type === "password";

  const handleChange = (e) => {
    setPulse((p) => p + 1);
    onChange?.(e);
  };
  const checkCaps = (e) => isPassword && setCaps(Boolean(e.getModifierState?.("CapsLock")));

  return (
    <div className={className}>
      <div className="group relative">
        {icon && <PulseIcon icon={icon} pulse={pulse} />}
        <input
          id={id}
          type={isPassword && show ? "text" : type}
          value={value}
          onChange={handleChange}
          onKeyDown={checkCaps}
          onKeyUp={checkCaps}
          onBlur={() => { setCaps(false); setTouched(true); }}
          aria-invalid={problem ? true : undefined}
          aria-describedby={problem ? `${id}-problem` : undefined}
          placeholder=" "
          className={cn(fieldBox, icon ? "pl-10" : "pl-3.5", isPassword ? "pr-11" : "pr-3.5")}
          {...props}
        />
        <label htmlFor={id} className={cn(floatLabel, icon ? "left-10" : "left-3.5")}>{label}</label>
        <FocusLine />
        {isPassword && (
          <button
            type="button"
            onClick={() => setShow((s) => !s)}
            aria-label={show ? "Hide password" : "Show password"}
            className="absolute inset-y-0 right-2 my-auto flex h-9 w-9 items-center justify-center rounded-lg text-slate-400 hover:bg-slate-100 hover:text-ink"
          >
            <AnimatePresence mode="wait" initial={false}>
              <motion.span
                key={show ? "hide" : "show"}
                initial={{ rotate: -90, opacity: 0, scale: 0.6 }}
                animate={{ rotate: 0, opacity: 1, scale: 1 }}
                exit={{ rotate: 90, opacity: 0, scale: 0.6 }}
                transition={{ duration: 0.18 }}
                className="flex"
              >
                {show ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
              </motion.span>
            </AnimatePresence>
          </button>
        )}
      </div>
      <AnimatePresence initial={false}>
        {caps && (
          <motion.p
            initial={{ opacity: 0, height: 0 }}
            animate={{ opacity: 1, height: "auto" }}
            exit={{ opacity: 0, height: 0 }}
            className="overflow-hidden pt-1.5 text-xs font-medium text-warning"
          >
            Caps Lock is on
          </motion.p>
        )}
      </AnimatePresence>
      <AnimatePresence initial={false}>
        {problem && (
          <motion.p
            id={`${id}-problem`}
            initial={{ opacity: 0, height: 0 }}
            animate={{ opacity: 1, height: "auto" }}
            exit={{ opacity: 0, height: 0 }}
            className="overflow-hidden pt-1.5 text-xs font-medium text-danger"
          >
            {problem}
          </motion.p>
        )}
      </AnimatePresence>
      {hint && <p className="pt-1.5 text-xs text-muted">{hint}</p>}
      {children}
    </div>
  );
}

export function FloatingSelect({ id, label, icon, options, className, ...props }) {
  return (
    <div className={cn("group relative", className)}>
      {icon && <PulseIcon icon={icon} pulse={0} />}
      <select id={id} className={cn(fieldBox, "appearance-none pr-9", icon ? "pl-10" : "pl-3.5")} {...props}>
        {options.map((o) => {
          const { value, label: text } = typeof o === "object" ? o : { value: o, label: o };
          return <option key={value} value={value}>{text}</option>;
        })}
      </select>
      <label htmlFor={id} className={cn("pointer-events-none absolute top-2 text-2xs font-medium text-muted group-focus-within:text-brand", icon ? "left-10" : "left-3.5")}>{label}</label>
      <ChevronDown className="pointer-events-none absolute right-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" aria-hidden="true" />
      <FocusLine />
    </div>
  );
}

// Four-bar strength meter for new passwords (guidance only)
export function PasswordStrength({ value }) {
  const score = [value.length >= 8, /[A-Z]/.test(value) && /[a-z]/.test(value), /\d/.test(value), /[^A-Za-z0-9]/.test(value) || value.length >= 12]
    .filter(Boolean).length;
  const levels = ["Too short", "Weak", "Fair", "Good", "Strong"];
  const colors = ["#CBD5E1", "#EF4444", "#F59E0B", "#0EA5E9", "#16A34A"];
  const level = value.length === 0 ? null : value.length < 8 ? 0 : score;
  if (level === null) return null;
  return (
    <div className="pt-2" aria-live="polite">
      <div className="flex gap-1.5">
        {[1, 2, 3, 4].map((i) => (
          <span key={i} className="h-1 flex-1 overflow-hidden rounded-full bg-slate-100">
            <motion.span
              className="block h-full rounded-full"
              initial={false}
              animate={{ width: level >= i ? "100%" : "0%", backgroundColor: colors[level] }}
              transition={{ duration: 0.3, delay: i * 0.04 }}
            />
          </span>
        ))}
      </div>
      <p className="pt-1 text-xs font-medium" style={{ color: colors[level] }}>{levels[level]}</p>
    </div>
  );
}

// Submit button: ripple on press, spinner while working, drawn check on success
export function SubmitButton({ state = "idle", children, loadingText, successText, className }) {
  const [ripples, setRipples] = useState([]);

  const addRipple = (e) => {
    const rect = e.currentTarget.getBoundingClientRect();
    const r = { id: Date.now(), x: e.clientX - rect.left, y: e.clientY - rect.top };
    setRipples((list) => [...list, r]);
    setTimeout(() => setRipples((list) => list.filter((x) => x.id !== r.id)), 650);
  };

  return (
    <motion.button
      type="submit"
      disabled={state !== "idle"}
      onPointerDown={addRipple}
      whileHover={state === "idle" ? { y: -1 } : undefined}
      whileTap={state === "idle" ? { scale: 0.97 } : undefined}
      className={cn(
        "group relative flex h-12 w-full items-center justify-center overflow-hidden rounded-xl text-sm font-semibold text-white transition-colors duration-300 disabled:cursor-default",
        state === "success" ? "bg-green-600 shadow-[0_10px_28px_-10px_rgba(22,163,74,0.7)]" : "bg-brand shadow-[0_10px_28px_-10px_rgba(37,99,235,0.8)] hover:bg-brand-hover",
        className
      )}
    >
      {/* Shine that sweeps across on hover */}
      <span aria-hidden="true" className="pointer-events-none absolute inset-y-0 -left-1/2 w-1/3 -skew-x-12 bg-white/25 opacity-0 transition-all duration-700 group-hover:left-[130%] group-hover:opacity-100" />
      {ripples.map((r) => (
        <motion.span
          key={r.id}
          aria-hidden="true"
          className="pointer-events-none absolute h-10 w-10 rounded-full bg-white/40"
          style={{ left: r.x - 20, top: r.y - 20 }}
          initial={{ scale: 0, opacity: 0.6 }}
          animate={{ scale: 12, opacity: 0 }}
          transition={{ duration: 0.6, ease: "easeOut" }}
        />
      ))}
      <AnimatePresence mode="wait" initial={false}>
        {state === "idle" && (
          <motion.span key="idle" className="relative flex items-center gap-2"
            initial={{ y: 14, opacity: 0 }} animate={{ y: 0, opacity: 1 }} exit={{ y: -14, opacity: 0 }} transition={{ duration: 0.18 }}>
            {children}
            <ArrowRight className="h-4 w-4 transition-transform duration-200 group-hover:translate-x-1" />
          </motion.span>
        )}
        {state === "loading" && (
          <motion.span key="loading" className="relative flex items-center gap-2"
            initial={{ y: 14, opacity: 0 }} animate={{ y: 0, opacity: 1 }} exit={{ y: -14, opacity: 0 }} transition={{ duration: 0.18 }}>
            <Loader2 className="h-4 w-4 animate-spin" /> {loadingText}
          </motion.span>
        )}
        {state === "success" && (
          <motion.span key="success" className="relative flex items-center gap-2"
            initial={{ scale: 0.6, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} transition={{ type: "spring", stiffness: 420, damping: 22 }}>
            <svg viewBox="0 0 24 24" className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round">
              <motion.path d="M5 12.5l4.5 4.5L19 7.5" initial={{ pathLength: 0 }} animate={{ pathLength: 1 }} transition={{ duration: 0.35, delay: 0.05 }} />
            </svg>
            {successText}
          </motion.span>
        )}
      </AnimatePresence>
    </motion.button>
  );
}

// Segmented control with a sliding pill
export function RoleSwitch({ roles, value, onChange }) {
  return (
    <div role="tablist" aria-label="Who is signing in" className="grid grid-cols-2 gap-1 rounded-xl bg-slate-100 p-1">
      {roles.map((r) => {
        const active = value === r.key;
        const Icon = r.icon;
        return (
          <button
            key={r.key}
            type="button"
            role="tab"
            aria-selected={active}
            onClick={() => onChange(r.key)}
            className={cn("relative z-10 flex items-center justify-center gap-2 rounded-lg py-2.5 text-sm font-medium transition-colors", active ? "text-ink" : "text-muted hover:text-ink")}
          >
            {active && (
              <motion.span layoutId="role-pill" className="absolute inset-0 -z-10 rounded-lg bg-white shadow-card"
                transition={{ type: "spring", stiffness: 500, damping: 36 }} />
            )}
            <Icon className={cn("h-4 w-4 transition-colors", active ? "text-brand" : "")} aria-hidden="true" />
            {r.label}
          </button>
        );
      })}
    </div>
  );
}

// Shakes its children whenever `trigger` changes (used for failed sign-ins)
export function Shake({ trigger, children, className }) {
  const controls = useAnimationControls();
  useEffect(() => {
    if (trigger) controls.start({ x: [0, -10, 10, -7, 7, -3, 0], transition: { duration: 0.45 } });
  }, [trigger, controls]);
  return <motion.div animate={controls} className={className}>{children}</motion.div>;
}
