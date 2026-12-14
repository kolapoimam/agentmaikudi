"use client";
import { useEffect, useState } from "react";

/** Live field check. Shows the message a moment after typing stops, or straight away on leaving the field. */
export function useValidate(value: string, check: (v: string) => string | null, delay = 500) {
  const [shown, setShown] = useState<string | null>(null);
  const [touched, setTouched] = useState(false);
  const current = check(value);

  useEffect(() => {
    if (!touched && value === "") return;
    const t = setTimeout(() => setShown(check(value)), touched ? 0 : delay);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [value, touched]);

  return {
    error: shown && current ? current : null,
    valid: current === null,
    onBlur: () => setTouched(true),
    touch: () => {
      setTouched(true);
      setShown(check(value));
    }
  };
}

export const checks = {
  name: (v: string) => (v.trim().length < 2 ? "Enter your name." : /\d/.test(v) ? "A name can’t have numbers in it." : null),
  email: (v: string) =>
    v.trim() === "" ? "Enter your email address." : /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(v.trim()) ? null : "That email doesn’t look right. Check it and try again.",
  paymentRef: (v: string) =>
    v.trim() === "" ? "Enter your payment reference." : /^MK-[A-Z0-9]{6}$/.test(v.trim().toUpperCase()) ? null : "It should look like MK-7Q4ZPA.",
  reason: (v: string) => (v.trim().length < 3 ? "Tell us briefly why." : null)
};
