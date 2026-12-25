// request-shape.test.mjs: the 0.22.0 tools send the request their REST route takes (method, path, body keys),
// called over the protocol (createServer + an in-memory client). Also pins the cross-field refusals
// (reddit_profile_avatar one-of, reddit_post_comments conflicting post) and the zod-version-proof array guard
// in the alias table. No network.
import assert from "node:assert/strict";
import { z } from "zod";
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { InMemoryTransport } from "@modelcontextprotocol/sdk/inMemory.js";
import { createServer } from "../src/server.js";
import { aliasesFor, isArraySchema } from "../src/input-aliases.js";

let n = 0;
const ok = (m) => { n += 1; console.log(`  ok  ${m}`); };

const calls = [];
const fetchImpl = async (url, init) => {
  calls.push({ url: new URL(String(url)), method: init?.method || "GET", body: init?.body ? JSON.parse(init.body) : undefined });
  return { ok: true, status: 200, headers: { get: () => null }, text: async () => "{}" };
};
const { server } = createServer({ apiKey: "k", baseUrl: "https://api.test", feedbackEnv: {}, fetchImpl });
const [a, b] = InMemoryTransport.createLinkedPair();
const c = new Client({ name: "t", version: "1" });
await Promise.all([server.connect(a), c.connect(b)]);

async function call(name, args) {
  const before = calls.length;
  const r = await c.callTool({ name, arguments: args });
  return { r, req: calls.length > before ? calls[calls.length - 1] : null };
}

// 1. method, path and body keys for each new or changed tool
{
  const CASES = [
    ["reddit_profile_description", { description: "hello" }, "POST", "/api/reddit/profile/description", ["description"]],
    ["reddit_profile_display_name", { display_name: "Hi" }, "POST", "/api/reddit/profile/display-name", ["display_name"]],
    ["reddit_profile_avatar", { image_url: "https://example.com/a.png", kind: "banner" }, "POST", "/api/reddit/profile/avatar", ["image_url", "kind"]],
    ["reddit_monitor_webhook_update", { id: "wh_1", delivery_mode: "daily", active: false }, "POST", "/api/reddit/monitor/webhook/update", ["active", "delivery_mode", "id"]],
    ["reddit_session_check", {}, "POST", "/api/reddit/session/check", []],
  ];
  for (const [tool, args, method, path, keys] of CASES) {
    const { r, req } = await call(tool, args);
    assert.ok(!r.isError, `${tool}: ${JSON.stringify(r.content)}`);
    assert.equal(req.method, method, `${tool}: method`);
    assert.equal(req.url.pathname, path, `${tool}: path`);
    assert.deepEqual(Object.keys(req.body || {}).sort(), keys, `${tool}: body keys`);
    assert.equal([...req.url.searchParams.keys()].length, 0, `${tool}: a POST puts nothing in the query`);
  }
  const { r, req } = await call("reddit_political_ads", { sort: "top", t: "week", limit: 5 });
  assert.ok(!r.isError);
  assert.equal(req.method, "GET");
  assert.equal(req.url.pathname, "/api/reddit/political-ads");
  assert.deepEqual(Object.fromEntries(req.url.searchParams), { sort: "top", t: "week", limit: "5" });
  assert.equal(req.body, undefined);
  ok(`${CASES.length + 1} tools send their route's method, path and inputs`);
}

// 2. reddit_profile_avatar: exactly one image source, refused before any request otherwise
{
  for (const args of [{}, { image_url: "https://example.com/a.png", image_base64: "iVBORw0KGgo=" }]) {
    const { r, req } = await call("reddit_profile_avatar", args);
    assert.equal(r.isError, true);
    assert.match(r.content[0].text, /exactly one of `image_url` or `image_base64`/);
    assert.equal(req, null, "no request was made");
  }
  const { r } = await call("reddit_profile_avatar", { image_base64: "iVBORw0KGgo=" });
  assert.ok(!r.isError);
  ok("reddit_profile_avatar refuses neither or both image sources without a request");
}

// 3. reddit_post_comments: two inputs naming different posts are refused; the same post twice is fine
{
  const clash = await call("reddit_post_comments", { permalink: "/r/x/comments/abc123/t/", post_id: "zzz999" });
  assert.equal(clash.r.isError, true);
  assert.match(clash.r.content[0].text, /name different posts/);
  assert.equal(clash.req, null);
  const viaAlias = await call("reddit_post_comments", { url: "https://www.reddit.com/r/x/comments/abc123/t/", id: "zzz999" });
  assert.equal(viaAlias.r.isError, true, "the id alias is checked too");
  const same = await call("reddit_post_comments", { permalink: "/r/x/comments/abc123/t/", post_id: "t3_abc123" });
  assert.ok(!same.r.isError);
  assert.equal(same.req.url.searchParams.get("post_id"), "t3_abc123");
  ok("reddit_post_comments refuses a permalink/url and post_id naming different posts");
}

// 4. the array guard works on the installed zod: a required array `subreddit` gets no `name` alias
{
  assert.equal(isArraySchema(z.array(z.string())), true);
  assert.equal(isArraySchema(z.string()), false);
  const fake = { name: "t", path: "/api/reddit/x", shape: { subreddit: z.array(z.string().min(1)).min(1) } };
  assert.deepEqual(aliasesFor(fake), [], "no `name` alias on a required array subreddit");
  const single = { name: "t", path: "/api/reddit/x", shape: { subreddit: z.string().min(1) } };
  assert.deepEqual(aliasesFor(single).map((x) => x.alias), ["name"]);
  ok("a required z.array subreddit is not aliased; a required string one is");
}

// 5. reddit_verify_comments takes either `ids`, or a post (`post_id` or `url`) with `text`; anything else is
//    refused before a request, with the reason (0.23.0). An empty string counts as not sent, as the API reads it.
{
  const PATH = "/api/reddit/comments/verify";
  const LINK = "https://www.reddit.com/r/test/comments/1abcde/x/";
  const GOOD = [
    [{ ids: ["n5abcde", "t1_n5abcdf"] }, ["ids"]],
    [{ post_id: "1abcde", text: "the exact words" }, ["post_id", "text"]],
    [{ url: LINK, text: "the exact words", author: "someone" }, ["author", "text", "url"]],
    [{ post_id: "t3_1abcde", url: LINK, text: "the exact words" }, ["post_id", "text", "url"]],
    [{ post_id: LINK, text: "x".repeat(10000) }, ["post_id", "text"]],
    // a client that fills every optional field with "" still gets its by-id and by-text calls through
    [{ ids: ["n5abcde"], post_id: "", url: "", text: "", author: "" }, ["author", "ids", "post_id", "text", "url"]],
    [{ post_id: "1abcde", text: "the exact words", author: "" }, ["author", "post_id", "text"]],
    // every form of a post reference the API reads, and an author with its prefix
    [{ post_id: "redd.it/1abcde", text: "words" }, ["post_id", "text"]],
    [{ url: "www.redd.it/1abcde", text: "words" }, ["text", "url"]],
    [{ url: "https://www.redd.it/1abcde", text: "words" }, ["text", "url"]],
    [{ post_id: "https://www.reddit.com/r/test/comments/1abcde.json", text: "words" }, ["post_id", "text"]],
    [{ post_id: "T3_1abcde", text: "words" }, ["post_id", "text"]],
    [{ url: "redd.it./comments/1abcde", text: "words", author: "t2abc" }, ["author", "text", "url"]],
    [{ post_id: "1ABCDE", text: "words" }, ["post_id", "text"]],
    [{ post_id: "/r/test/comments/1abcde/x/", text: "words", author: "u/some-one_1" }, ["author", "post_id", "text"]],
    [{ url: "old.reddit.com/r/test/comments/1abcde/x/n5abcde/?context=3", text: "words", author: "/user/someone" }, ["author", "text", "url"]],
    [{ url: "https://www.reddit.com/gallery/1abcde", post_id: " 1abcde ", text: " words ", author: " someone " }, ["author", "post_id", "text", "url"]],
    // a `post_id` or `url` of only spaces beside a real one counts as not sent, as the API reads it
    [{ post_id: " ", url: "https://redd.it/1abcde", text: "words" }, ["post_id", "text", "url"]],
    [{ ids: ["n5abcde"], post_id: " ", url: " " }, ["ids", "post_id", "url"]],
  ];
  for (const [args, keys] of GOOD) {
    const { r, req } = await call("reddit_verify_comments", args);
    assert.ok(!r.isError, `verify ${JSON.stringify(args).slice(0, 120)}: ${JSON.stringify(r.content)}`);
    assert.equal(req.method, "POST");
    assert.equal(req.url.pathname, PATH);
    assert.deepEqual(Object.keys(req.body || {}).sort(), keys, `verify ${keys}: body keys`);
    assert.deepEqual(req.body, args, "the inputs go through unchanged");
  }
  const BAD = [
    [{}, /`ids` is required, or `post_id` \(or `url`\) with `text`/],
    [{ ids: ["n5abcde"], text: "words" }, /either `ids`, or `post_id` \(or `url`\) with `text`, not both/],
    [{ ids: ["n5abcde"], post_id: "1abcde" }, /not both/],
    [{ ids: ["n5abcde"], url: LINK }, /not both/],
    [{ ids: ["n5abcde"], author: "someone" }, /not both/],
    [{ text: "words" }, /`post_id` \(or `url`\) is required with `text`/],
    [{ post_id: "1abcde" }, /`text` is required with `post_id` or `url`/],
    [{ url: LINK, author: "someone" }, /`text` is required/],
    // a string of only spaces: the API answers 400 for one, so it stops here
    [{ post_id: "1abcde", text: "   " }, /`text` is blank/],
    [{ post_id: " ", text: "words" }, /`post_id` \(or `url`\) is required with `text`/],
    [{ url: "https://www.reddit.com/r/test/", text: "words" }, /`url` is a Reddit link that does not point at a post/],
    [{ post_id: "https://redd.it/", text: "words" }, /`post_id` is a redd\.it link without a post id/],
    [{ ids: ["n5abcde"], text: "  " }, /`text` is blank/],
    [{ post_id: "1abcde", text: "great tool", author: "  " }, /`author` is blank/],
    // `id` is not an input here: it would read as a comment id, and it is never moved onto `post_id`
    [{ id: "n5abcde", text: "great tool" }, /`post_id` \(or `url`\) is required with `text`/],
    [{ id: "n5abcde" }, /`ids` is required/],
    // what the API would answer 400 for (a billed read) stops here
    [{ post_id: "t1_n5abcde", text: "words" }, /`post_id` is a comment id \(t1_\)/],
    [{ post_id: "not a post", text: "words" }, /`post_id` does not name a Reddit post/],
    [{ url: "https://example.com/x", text: "words" }, /`url` is not a reddit\.com or redd\.it link/],
    [{ post_id: "https://example.com/r/test/comments/1abcde/x/", text: "words" }, /`post_id` is not a reddit\.com or redd\.it link/],
    [{ post_id: "r/test/comments/1abcde/x/", text: "words" }, /`post_id` does not name a Reddit post/],
    [{ url: "https://v.redd.it/1abcde", text: "words" }, /`url` is not a reddit\.com or redd\.it link/],
    [{ url: "1abcde", text: "words" }, /`url` takes the post's link/],
    [{ url: "https://www.reddit.com/r/test/s/AbCdEf", text: "words" }, /`url` is a Reddit share link/],
    [{ post_id: "1abcde", url: "https://www.reddit.com/r/test/comments/1zzzzz/x/", text: "words" }, /name different posts/],
    [{ post_id: "1abcde", text: "words", author: "a b" }, /`author` is one Reddit username/],
    [{ post_id: "1abcde", text: "words", author: "@bobby" }, /`author` is one Reddit username/],
    [{ post_id: "1abcde", text: "words", author: "t2_abc" }, /`author` is one Reddit username/],
    [{ post_id: "1abcde", text: "words", author: "u/T2_abc" }, /`author` is one Reddit username/],
    [{ url: "https://redd.it./1abcde", text: "words" }, /`url` is a Reddit link that does not point at a post/],
    [{ post_id: "1abcde", text: "words", author: "u/" }, /`author` is one Reddit username/],
    [{ post_id: "1abcde", text: "words", author: "a".repeat(21) }, /`author` is one Reddit username/],
    [{ post_id: "1abcde", text: "words", author: "https://www.reddit.com/user/bob" }, /`author` is one Reddit username/],
    [{ ids: [" "] }, /`ids` holds an empty id/],
    [{ ids: ["t1_"] }, /`ids` holds an empty id/],
    // the schema's own limits
    [{ ids: [] }, /ids/],
    [{ ids: Array.from({ length: 101 }, (_, i) => `n5abc${i}`) }, /ids/],
    [{ post_id: "1abcde", text: "x".repeat(10001) }, /text/],
  ];
  for (const [args, why] of BAD) {
    const { r, req } = await call("reddit_verify_comments", args);
    assert.ok(r.isError, `verify ${JSON.stringify(args).slice(0, 120)} must be refused`);
    assert.equal(req, null, `verify ${JSON.stringify(args).slice(0, 120)}: no request is made`);
    assert.match(r.content[0].text, why);
  }
  const { tools } = await c.listTools();
  const props = Object.keys(tools.find((t) => t.name === "reddit_verify_comments").inputSchema.properties).sort();
  assert.deepEqual(props, ["author", "ids", "post_id", "text", "url"], "the published inputs are these five; no `id` alias");
  const other = tools.find((t) => t.name === "reddit_post_comments").inputSchema.properties;
  assert.ok(other.id && other.post_id, "the `id` alias of `post_id` stays on the tools that take one post");
  ok(`reddit_verify_comments: ${GOOD.length} accepted input shapes reach POST ${PATH}, ${BAD.length} mixed, partial or malformed ones are refused first, and 5 inputs are published`);
}

console.log(`\nrequest-shape: ${n} passed`);
