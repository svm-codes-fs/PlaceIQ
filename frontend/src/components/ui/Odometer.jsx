import { motion, useReducedMotion } from "framer-motion";

const DIGITS = "0123456789";

// Numbers roll into place digit by digit, like an odometer. Non-digits (%, commas, ₹) stay still.
export function Odometer({ value, className }) {
  const reduce = useReducedMotion();
  const text = String(value ?? "");
  if (reduce) return <span className={className}>{text}</span>;
  return (
    <span className={className} aria-label={text} role="text">
      <span aria-hidden="true" className="inline-flex overflow-hidden leading-none">
        {text.split("").map((ch, i) => {
          const d = DIGITS.indexOf(ch);
          if (d === -1) return <span key={i}>{ch}</span>;
          return (
            <span key={i} className="relative inline-block h-[1em]" style={{ width: "0.62em" }}>
              <motion.span
                className="absolute left-0 top-0 flex flex-col"
                initial={{ y: "0em" }}
                animate={{ y: `${-d}em` }}
                transition={{ type: "spring", stiffness: 90, damping: 18, delay: i * 0.04 }}
              >
                {DIGITS.split("").map((n) => <span key={n} className="block h-[1em] leading-none">{n}</span>)}
              </motion.span>
            </span>
          );
        })}
      </span>
    </span>
  );
}
