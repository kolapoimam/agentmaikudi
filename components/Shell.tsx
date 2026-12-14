"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { usePoll } from "./usePoll";

type Status = { mode: "sandbox" | "live"; paused: boolean };

export function Header() {
  const path = usePathname();
  const { data } = usePoll<Status>("/api/status", 15000);
  const nav = [
    { href: "/pay", label: "Pay" },
    { href: "/refund", label: "Refund" },
    { href: "/live", label: "Live" }
  ];
  return (
    <header className="top">
      <Link href="/" className="brand" aria-label="Mai Kudi home">
        <img src="/logo.svg" alt="" width={30} height={30} />
        <span>Mai Kudi</span>
      </Link>
      <nav aria-label="Main">
        {nav.map((n) => (
          <Link key={n.href} href={n.href} className={path?.startsWith(n.href) ? "on" : undefined}>
            {n.label}
          </Link>
        ))}
      </nav>
      {data && (
        <span className={`mode ${data.mode}`} title={data.mode === "sandbox" ? "No real money moves" : "Real money"}>
          {data.paused ? "Paused" : data.mode === "sandbox" ? "Test mode" : "Live"}
        </span>
      )}
    </header>
  );
}
