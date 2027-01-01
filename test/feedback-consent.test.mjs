#!/usr/bin/env node
// feedback-consent.test.mjs: no string a client can receive tells the model to
// draft a feedback report without the user's yes, or calls a draft local when
// the hosted server holds it; and what "list" shows is what "send" posts.
//
// Two sweeps, because neither is enough alone. The SOURCE sweep reads every
// line of src/ that is not a comment, so a string behind a branch no test
// reaches is still read. The RUNTIME sweep collects what a client really gets:
// tools, schemas, instructions, playbooks, error results for every status class,
// a transport failure, and every feedback reply.
import assert from "node:assert/strict";
import { mkdtempSync, readFileSync, readdirSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { InMemoryTransport } from "@modelcontextprotocol/sdk/inMemory.js";
import { createServer, hintFor, paywallFor } from "../src/server.js";

let n = 0;
const ok = (m) => { n += 1; console.log(`  [ok  ] ${m}`); };

// Phrases no client string may carry.
const BANNED = [
  [/\bdraft a report\b/i, "tells the model to draft, with no offer first"],
  [/\bqueue[sd]? (?:\w+ ){0,3}locally\b|\blocally until\b/i, "calls the queue local"],
  [/\blocal (?:feedback |draft )?(?:queue|drafts?)\b|\bdrafts? on this machine\b|\bqueue on this machine\b/i, "calls a draft local"],
  [/\blocal and silent\b|\bnot announced\b|\bnothing needs to be said\b|\bwithout (?:asking|telling) the user\b/i, "hides the draft from the user"],
];
const YES = /only after the user says yes/i;
/** What is wrong with one client-facing string; empty when nothing is. */
function gaps(s) {
  const out = BANNED.filter(([re]) => re.test(s)).map(([, why]) => why);
  // A string that names the tool and speaks of drafting states the consent rule.
  if (/reddit_feedback_send/.test(s) && /\bdraft with\b|\bdraft(?:s|ing)? (?:a|one|it)\b/i.test(s) && !YES.test(s)) out.push("drafts without a yes");
  return out;
}

// Red tests: each old wording must be caught.
for (const old of [
  "looks like a defect, draft a report with reddit_feedback_send (queued locally until the user reviews it).",
  "drafting is local and silent. Draft with reddit_feedback_send (action \"draft\") when a call fails",
  "Draft with reddit_feedback_send when a call fails.",
  "Queued locally as draft ab12.",
  "The local feedback queue already holds 10 drafts.",
  "which differ from the unsent local drafts on this machine.",
  "posted but the local draft could not be removed",
  "Nothing was sent and nothing needs to be said to the user right now.",
]) assert.ok(gaps(old).length > 0, `the sweep missed: ${old}`);
assert.deepEqual(gaps("Saved as draft ab12. Nothing was sent."), [], "negative control");
ok("the sweep catches every old wording and passes the control");

// 1. source sweep
{
  const dir = new URL("../src/", import.meta.url);
  const files = readdirSync(dir).filter((f) => f.endsWith(".js"));
  const found = [];
  let lines = 0;
  for (const f of files) {
    const code = readFileSync(new URL(f, dir), "utf8").split("\n").map((l) => (/^\s*(\/\/|\/?\*)/.test(l) ? "" : l));
    code.forEach((l, i) => {
      if (!l.trim()) return;
      lines += 1;
      for (const [re, why] of BANNED) if (re.test(l)) found.push(`${f}:${i + 1} ${why}`);
    });
  }
  assert.ok(files.length >= 10 && lines > 1000, `swept only ${files.length} files, ${lines} lines`);
  assert.deepEqual(found, [], found.join("\n"));
  ok(`source sweep: ${lines} code lines in ${files.length} files`);
}

// 2. runtime sweep, over the protocol
const dir = mkdtempSync(join(tmpdir(), "redditapis-consent-"));
const posted = [];
let respond = () => new Response("{}", { status: 200 });
const { server } = createServer({
  apiKey: "rk_test",
  feedbackEnv: { REDDITAPIS_FEEDBACK_DIR: dir },
  retryDelaysMs: [],
  fetchImpl: async (url, init) => {
    if (String(url).endsWith("/feedback") && init?.method === "POST") {
      posted.push(JSON.parse(init.body));
      return new Response(JSON.stringify({ id: `srv-${posted.length}` }), { status: 200 });
    }
    return respond();
  },
});
const [ct, st] = InMemoryTransport.createLinkedPair();
await server.connect(st);
const client = new Client({ name: "consent-test", version: "1.2.3" });
await client.connect(ct);
const seen = [];
const call = async (name, args) => {
  const r = await client.callTool({ name, arguments: args });
  seen.push([`${name} ${JSON.stringify(args).slice(0, 60)}`, r.content.map((c) => c.text ?? "").join("\n")]);
  return r.content[0].text;
};
try {
  const strings = (v, at, acc) => {
    if (typeof v === "string") acc.push([at, v]);
    else if (v && typeof v === "object") for (const [k, x] of Object.entries(v)) strings(x, `${at}.${k}`, acc);
    return acc;
  };
  const { tools } = await client.listTools();
  for (const t of tools) strings(t, t.name, seen);
  seen.push(["instructions", client.getInstructions()]);
  const { resources } = await client.listResources();
  strings(resources, "resources", seen);
  for (const r of resources) strings((await client.readResource({ uri: r.uri })).contents, r.uri, seen);
  for (const kind of ["no_key", "bad_key", "credits"]) strings(paywallFor(kind), kind, seen);

  const offered = [];
  for (const status of [400, 401, 402, 403, 404, 408, 409, 418, 429, 500, 501, 502, 503, 504]) {
    for (const p of ["/api/reddit/search", "/feedback/x", "/account/me", "/api/reddit/schedule"]) seen.push([`hint ${status} ${p}`, hintFor(status, p, "") ?? ""]);
    respond = () => new Response('{"error":"x"}', { status, headers: { "content-type": "application/json" } });
    for (const [name, args] of [["reddit_search", { q: "x" }], ["reddit_vote", { id: "t3_abc", direction: 1 }]]) {
      const body = await call(name, args);
      if (name === "reddit_search" && /reddit_feedback_send/.test(body)) offered.push(status);
    }
  }
  assert.deepEqual(offered, [400, 403, 408, 418, 500, 501, 502, 503, 504], "statuses whose message offers a report");
  respond = () => { throw new TypeError("fetch failed"); };
  await call("reddit_search", { q: "x" });

  // 3. list shows exactly what send posts
  respond = () => new Response('{"error":"x"}', { status: 502, headers: { "x-request-id": "req_7" } });
  await call("reddit_search", { q: "x" });
  const details = `- What happened: 502\n- Repro: ${"long ".repeat(60)}\n- Evidence: "quoted", last line`;
  await call("reddit_feedback_send", { type: "bug", title: "search 502", details, area: "search", evidence: { extra_id: "e1" } });
  await call("reddit_feedback_send", { type: "idea", title: "no area", details: "one\ntwo" });
  const listed = await call("reddit_feedback_send", { action: "list" });
  const blocks = [...listed.matchAll(/^([0-9a-f]+)  drafted \S+\n(\{\n[\s\S]*?\n\})$/gm)].map((m) => [m[1], JSON.parse(m[2])]);
  assert.equal(blocks.length, 2, `list shows both drafts in full:\n${listed}`);
  await call("reddit_feedback_send", { action: "send", ids: blocks.map(([id]) => id) });
  assert.deepEqual(posted, blocks.map(([, body]) => body), "what list shows must equal what send posts");
  assert.equal(posted[0].details, details, "every line of the details is shown and sent");
  const { mcp_version, ...ev } = posted[0].evidence;
  assert.match(mcp_version, /^\d+\.\d+\.\d+$/);
  assert.deepEqual(ev, { extra_id: "e1", tool: "reddit_search", endpoint: "/api/reddit/search", status: 502, request_id: "req_7", client: posted[0].client });
  const readme = readFileSync(new URL("../README.md", import.meta.url), "utf8");
  const para = readme.split("**Feedback asks first.**")[1]?.split("\n")[0] ?? "";
  for (const k of Object.keys(posted[0].evidence).filter((x) => x !== "extra_id")) assert.ok(para.includes(`\`${k}\``), `README does not name the evidence field ${k}`);
  ok("list shows exactly what send posts, and the README names every evidence field");

  // the remaining feedback replies
  await call("reddit_feedback_send", { action: "list" });
  await call("reddit_feedback_send", { action: "send" });
  await call("reddit_feedback_send", { action: "send", ids: ["zz"] });
  await call("reddit_feedback_send", { type: "bug", title: "", details: "d" });
  await call("reddit_feedback_send", { type: "bug", title: "t", details: "" });
  for (let i = 0; i < 11; i++) await call("reddit_feedback_send", { type: "idea", title: `cap ${i}`, details: "d" });
  const bad = seen.flatMap(([at, s]) => gaps(s).map((g) => `${at}: ${g}`));
  assert.deepEqual(bad, [], bad.join("\n"));
  assert.ok(seen.length > 500, `only ${seen.length} strings collected`);
  ok(`runtime sweep: ${seen.length} client-facing strings`);
} finally {
  await client.close();
  rmSync(dir, { recursive: true, force: true });
}
console.log(`feedback-consent: ${n} passed`);
