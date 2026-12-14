// Fake model server for local tests. Plays the agent's turns with scripted tool calls.
import http from "node:http";
let n = 0;
http.createServer((req, res) => {
  let body = "";
  req.on("data", (c) => (body += c));
  req.on("end", () => {
    const j = JSON.parse(body || "{}");
    const msgs = j.messages ?? [];
    const last = msgs[msgs.length - 1];
    const results = Array.isArray(last?.content) ? last.content.filter((b) => b.type === "tool_result") : [];
    const ref = /Payment reference: (\S+)/.exec(msgs[0].content)?.[1];
    let content;
    const prev = results.map((r) => JSON.parse(r.content));
    const turns = msgs.filter((m) => m.role === "assistant").length;
    if (turns === 0) content = [{ type: "text", text: "I’ll find the payment first." }, { type: "tool_use", id: "t" + ++n, name: "find_payment", input: { payment_reference: ref } }];
    else if (turns === 1) content = [{ type: "text", text: "Now I’ll check it against the refund rules." }, { type: "tool_use", id: "t" + ++n, name: "check_refund_rules", input: { payment_reference: ref } }];
    else {
      const eligible = prev[0]?.eligible;
      content = eligible
        ? [{ type: "text", text: "Every rule passes, so I’m approving the refund." }, { type: "tool_use", id: "t" + ++n, name: "approve_and_refund", input: { explanation: "We checked your payment against every refund rule and it passed. Your full refund is on its way." } }]
        : [{ type: "text", text: "A rule failed, so I can’t approve this one." }, { type: "tool_use", id: "t" + ++n, name: "reject_request", input: { explanation: "We checked your request against our refund rules and could not approve it. " + ((prev[0]?.rules ?? []).find((r) => !r.passed)?.detail ?? "") } }];
    }
    res.writeHead(200, { "content-type": "application/json" });
    res.end(JSON.stringify({ id: "msg_" + n, type: "message", role: "assistant", model: j.model, content, stop_reason: "tool_use", stop_sequence: null, usage: { input_tokens: 10, output_tokens: 10 } }));
  });
}).listen(4010, () => console.log("mock model on 4010"));
