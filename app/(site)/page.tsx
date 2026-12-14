import Link from "next/link";
import { Icon } from "@/components/Icon";
import { RULES_SUMMARY } from "@/lib/rules";

export default function Home() {
  return (
    <>
      <section className="hero">
        <div>
          <h1>
            Pay. Ask for it back. <span>Watch Mai Kudi decide.</span>
          </h1>
          <p className="lead" style={{ marginTop: 20 }}>
            Mai Kudi is a support agent that checks every refund against clear rules and settles it in under two
            minutes. You get an email at every step.
          </p>
          <div className="actions">
            <Link className="btn" href="/pay">
              <Icon name="card" /> Make a payment
            </Link>
            <Link className="btn ghost" href="/refund">
              <Icon name="refund" /> Request a refund
            </Link>
          </div>
        </div>
        <img src="/robot-coin.svg" alt="Mai Kudi, a friendly robot holding a naira coin" width={560} height={640} />
      </section>

      <section className="split">
        <div className="card">
          <h2 style={{ fontSize: 28 }}>How the demo works</h2>
          <ol className="steps-list">
            <li><span className="n">1</span><p>Pay any amount with a card. Your receipt and payment reference arrive by email.</p></li>
            <li><span className="n">2</span><p>Request a refund with the same email and your reference.</p></li>
            <li><span className="n">3</span><p>Mai Kudi finds the payment, checks the rules, decides and refunds or explains why not.</p></li>
            <li><span className="n">4</span><p>Follow every step live on screen and in your inbox.</p></li>
          </ol>
        </div>
        <div className="card dark">
          <h2 style={{ fontSize: 28 }}>The refund rules</h2>
          <p className="small" style={{ margin: "8px 0 12px" }}>Set in code. Mai Kudi explains them but can’t bend them.</p>
          {RULES_SUMMARY.map((r) => (
            <div className="rule" key={r}>
              <Icon name="check" />
              <p>{r}</p>
            </div>
          ))}
        </div>
      </section>
    </>
  );
}
