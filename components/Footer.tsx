export function Footer({ dark }: { dark?: boolean }) {
  return (
    <footer className={dark ? "site-foot dark" : "site-foot"}>
      <div className="site-foot-in">
        <span className="site-foot-brand">
          <img src="/logo.svg" alt="" width={22} height={22} /> Mai Kudi
        </span>
        <span>A live AI agent demo for payments and commerce</span>
        <span>
          Built by{" "}
          <a href="https://kolapo.ng" target="_blank" rel="noopener">
            Kolapo Imam
          </a>
        </span>
      </div>
    </footer>
  );
}
