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
    <>
      {data?.mode === "sandbox" && !data.paused && (
        <div className="test-bar" role="status">
          <span className="test-tag">TEST MODE</span>
          <span>No real money moves on this site right now</span>
        </div>
      )}
      {data?.paused && (
        <div className="test-bar paused" role="status">
          <span className="test-tag">PAUSED</span>
          <span>Payments and refunds are paused for a moment</span>
        </div>
      )}
      <header className="top">
        <Link href="/" className="brand" aria-label="Mai Kudi home">
          <img src="/logo.svg" alt="" width={30} height={30} />
          <span>Mai Kudi</span>
        </Link>
        <nav aria-label="Main" className="nav-pill">
          {nav.map((n) => (
            <Link key={n.href} href={n.href} className={path?.startsWith(n.href) ? "on" : undefined}>
              {n.label}
            </Link>
          ))}
        </nav>
        <span className="top-end">
          {data && (
            <span className={`mode ${data.paused ? "paused" : data.mode}`}>
              {data.paused ? "Paused" : data.mode === "sandbox" ? "TEST" : "Live"}
            </span>
          )}
        </span>
      </header>
    </>
  );
}
