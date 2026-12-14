// Fake model server for local tests. Speaks the Anthropic Messages API on /v1/messages
// and the OpenAI style chat API (as Gemini does) on /chat/completions.
import http from "node:http";
let n = 0;

function plan(turns, ref, prev) {
  if (turns === 0) return { say: "I’ll find the payment first.", tool: "find_payment", input: { payment_reference: ref } };
  if (turns === 1) return { say: "Now I’ll check it against the refund rules.", tool: "check_refund_rules", input: { payment_reference: ref } };
  const eligible = prev?.eligible;
  return eligible
    ? { say: "Every rule passes, so I’m approving the refund.", tool: "approve_and_refund", input: { explanation: "We checked your payment against every refund rule and it passed. Your full refund is on its way." } }
    : { say: "A rule failed, so I can’t approve this one.", tool: "reject_request", input: { explanation: "We checked your request against our refund rules and could not approve it. " + ((prev?.rules ?? []).find((r) => !r.passed)?.detail ?? "") } };
}

http
  .createServer((req, res) => {
    let body = "";
    req.on("data", (c) => (body += c));
    req.on("end", () => {
      const j = JSON.parse(body || "{}");
      const msgs = j.messages ?? [];
      res.writeHead(200, { "content-type": "application/json" });
      if (req.url.endsWith("/chat/completions")) {
        const user = msgs.find((m) => m.role === "user");
        const ref = /Payment reference: (\S+)/.exec(user.content)?.[1];
        const turns = msgs.filter((m) => m.role === "assistant").length;
        const lastTool = [...msgs].reverse().find((m) => m.role === "tool");
        const p = plan(turns, ref, lastTool ? JSON.parse(lastTool.content) : null);
        res.end(JSON.stringify({ choices: [{ message: { role: "assistant", content: p.say, tool_calls: [{ id: "c" + ++n, type: "function", function: { name: p.tool, arguments: JSON.stringify(p.input) } }] } }] }));
        return;
      }
      const last = msgs[msgs.length - 1];
      const results = Array.isArray(last?.content) ? last.content.filter((b) => b.type === "tool_result") : [];
      const ref = /Payment reference: (\S+)/.exec(msgs[0].content)?.[1];
      const turns = msgs.filter((m) => m.role === "assistant").length;
      const p = plan(turns, ref, results[0] ? JSON.parse(results[0].content) : null);
      res.end(JSON.stringify({ id: "msg_" + ++n, type: "message", role: "assistant", model: j.model, content: [{ type: "text", text: p.say }, { type: "tool_use", id: "t" + n, name: p.tool, input: p.input }], stop_reason: "tool_use", stop_sequence: null, usage: { input_tokens: 10, output_tokens: 10 } }));
    });
  })
  .listen(4010, () => console.log("mock model on 4010"));
