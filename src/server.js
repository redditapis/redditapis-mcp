// createServer(): one McpServer per caller, holding that caller's key and last
// failure in its own closure.
//
// WHY A FACTORY: the key and the last-failed-call record used to be module
// globals. Under stdio there is one process per user, so that was harmless;
// served remotely, one process serves many users, and a module global would
// send one caller's requests with another caller's key and hand one caller's
// failure (path, request id) to another caller's feedback draft. Every piece
// of per-caller state now lives inside createServer, and nothing in this file
// reads process.env: the entry point (index.js for stdio) resolves config and
// passes it in.

import { createRequire } from "node:module";
import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { TOOLS, buildQuery, buildPath, buildBody, buildHeaders, takesInlineCredentials } from "./tools.js";
import { createFeedbackHandler, sameFailure } from "./feedback.js";
import { createSetWatchHandler } from "./watch.js";
import { createReadLedger, createExplainHandler } from "./provenance.js";
import { registerPlaybooks } from "./playbooks.js";
import { toolAnnotations } from "./annotations.js";
import { aliasedShape, normalizeArgs } from "./input-aliases.js";

// Read from package.json rather than a hand-maintained literal -- this drifted
// silently to "0.1.0" while the published package reached 0.1.12, so every
// User-Agent and MCP server handshake understated its own version for months.
export const { version: VERSION } = createRequire(import.meta.url)("../package.json");

export const DEFAULT_BASE_URL = "https://api.redditapis.com";
export const DEFAULT_TIMEOUT_MS = 30000;

// The trailing sentence appended to a failed call, so the model reads an error
// it can act on rather than a bare status.
//
// A 404 HINT HAS TO KNOW WHICH ENDPOINT WAS CALLED. This was a flat status-only
// ternary, so every 404 in the catalog got the listing-shaped sentence, and a
// caller whose FEEDBACK id was not found was told to check their subreddit,
// post id or permalink. None of those are involved. The feedback endpoints are
// the first mounted outside the /api/reddit surface, so they are the first
// place that assumption is plainly wrong; /account/* would have been next.
//
// Only the 404 varies, because it is the only status whose useful advice
// depends on what was being looked up. Everything else is about the KEY, the
// CREDIT balance or OUR service and reads the same on every endpoint.
const NOT_FOUND_HINTS = [
  [/^\/feedback/, " (not found. No feedback report with that id on this account, and an id from another account will not resolve here. Use the id returned by reddit_feedback_send action=send.)"],
  [/^\/account/, " (not found. That account resource does not exist for this key.)"],
  [/^\/api\/reddit\/schedule/, " (not found. No scheduled action with that id on this account; reddit_scheduled_list shows the ids this account has.)"],
];
const DEFAULT_NOT_FOUND_HINT =
  " (not found. The subreddit, post id, user, or permalink may be wrong or deleted)";

// AGENT-ACTIONABLE PAYWALL. A missing key, a rejected key and an empty balance
// are the moments a user decides whether to keep using the product, and they
// happen inside an agent's turn. Prose like "top up at redditapis.com" leaves
// the agent guessing where to send the user; a structured payload names the
// exact page, so the agent can say "you have used your free credit, top up
// here" and resume after. The payload is both appended to the text (every
// client reads that) and returned as structuredContent (clients that parse it).
export const SIGNUP_URL = "https://www.redditapis.com/signup?utm_source=mcp&utm_medium=tool_error";
export const API_KEYS_URL = "https://www.redditapis.com/dashboard/api-keys?utm_source=mcp&utm_medium=tool_error";
export const TOP_UP_URL = "https://www.redditapis.com/dashboard/buy-credits?utm_source=mcp&utm_medium=tool_error";

export function paywallFor(kind) {
  if (kind === "no_key") {
    return {
      needs: "account",
      message:
        "Missing REDDITAPIS_KEY: no API key is set. Sign up free at redditapis.com (new accounts start " +
        "with free credit, no card), copy the key from the dashboard, set REDDITAPIS_KEY in the MCP " +
        "client config, then retry this call.",
      action_url: SIGNUP_URL,
      api_keys_url: API_KEYS_URL,
      retry: "same call, after the key is set",
    };
  }
  if (kind === "bad_key") {
    return {
      needs: "valid_key",
      message:
        "The redditapis.com API key was rejected (invalid, revoked or rotated). Copy a current key from " +
        "the dashboard, set REDDITAPIS_KEY, then retry this call.",
      action_url: API_KEYS_URL,
      retry: "same call, after the key is replaced",
    };
  }
  if (kind === "credits") {
    return {
      needs: "credits",
      message:
        "The redditapis.com account is out of credits. Top up (pay as you go, no subscription), then " +
        "retry this call; nothing was charged for the failed request. reddit_account_me shows the balance.",
      action_url: TOP_UP_URL,
      retry: "same call, after topping up",
    };
  }
  return null;
}

// Which failures ARE a paywall is decided from the API's own response BODY, not
// the status alone, because the status is shared (review 2026-09-29): the API
// answers a rejected key with 403 {"error":"Invalid token"} (401 is only a
// MISSING token, which this client never sends), and 402 also means a monitor
// plan or slot limit, which buying credits does not fix. Only the two bodies
// below are paywalls; everything else keeps its ordinary hint.
export function classifyPaywall(status, bodyText) {
  let body = null;
  try {
    body = JSON.parse(bodyText);
  } catch {
    body = null;
  }
  const err = body && typeof body.error === "string" ? body.error : "";
  if ((status === 403 || status === 401) && err === "Invalid token") return { kind: "bad_key" };
  if (status === 402 && (err === "Insufficient credits" || typeof body?.top_up_url === "string")) {
    const url = typeof body?.top_up_url === "string" && /^https:\/\/www\.redditapis\.com\//.test(body.top_up_url)
      ? body.top_up_url
      : null;
    return { kind: "credits", topUpUrl: url };
  }
  return null;
}

function paywallResult(kind, detail = "", overrides = {}) {
  const p = { ...paywallFor(kind), ...overrides };
  return {
    isError: true,
    content: [{ type: "text", text: `${p.message}${detail ? ` (${detail})` : ""}\n\n${JSON.stringify(p)}` }],
    structuredContent: p,
  };
}

export function hintFor(status, path, error) {
  if (status === 401) return " (invalid or missing API key, verify REDDITAPIS_KEY at https://www.redditapis.com)";
  // A monitoring plan answer, not a credits one: topping up does not fix it.
  if (status === 402 && error === "subscription_required") return " (the API recognises no monitoring entitlement on this account; this is about the monitoring plan, not credits. Plans: https://www.redditapis.com/pricing)";
  // Every other 402 code is a monitoring plan limit: a slot, a subreddit, a keyword or a kind of watch the plan does not include.
  if (status === 402 && error && error !== "Insufficient credits") return " (a limit of the monitoring plan, not credits: adding credits does not change it. Plans: https://www.redditapis.com/pricing)";
  if (status === 402) return " (insufficient credits, top up at https://www.redditapis.com)";
  if (status === 403) return " (access forbidden. The subreddit/user may be private, banned, or quarantined)";
  if (status === 404) {
    for (const [re, hint] of NOT_FOUND_HINTS) if (re.test(path || "")) return hint;
    return DEFAULT_NOT_FOUND_HINT;
  }
  // A read that did not complete in time: the API answers it 408, and since the
  // read-budget change a spent budget answers 503 with the same error value
  // (0.11.0). Both get the "did not complete in time" hint, keyed on the error.
  if (status === 408 || (status === 503 && error === "upstream_timeout")) return " (the read did not complete in time; retry after the retry_after seconds)";
  if (status === 429) return " (slow down: wait the retry_after seconds, keep this key's reads in flight under the limit the message names, then retry)";
  // A read Reddit serves only to a signed-in account (post flairs, moderators), asked with no
  // Reddit session connected: the API answers 503 session_required before Reddit is asked, and
  // does not charge it. Retrying cannot help, so it is named rather than called an upstream error.
  // No tool is named: a host built without inline credentials does not list the connect tool.
  if (status === 503 && error === "session_required") return " (Reddit serves this only to a signed-in account and no Reddit session is connected for this API key, so Reddit was not asked. Not charged. Connecting the Reddit account (POST /api/reddit/session) and retrying answers it.)";
  if (status >= 500) return " (upstream API error. Retry in a moment; if persistent, contact https://www.redditapis.com)";
  return "";
}

// Standing instructions the client hands its model alongside the tool list.
//
// THIS IS THE ONLY PLACE GUIDANCE LIVES (0.9.0). Tool and parameter
// descriptions state product facts only: what a tool returns, its inputs, its
// cost, its errors. Which tool to use when, how to read a partial answer, how
// to get a Reddit session and the feedback policy are model guidance, and the
// protocol's place for that is the server instructions, so it is here and
// nowhere else. test/description-compliance.test.mjs fails if a description
// names another tool or instructs the model, and checks that this text still
// carries the guidance that moved. Kept within 2048 characters: Claude Code
// 2.1.287 truncates server instructions past that (its default
// CLAUDE_CODE_MAX_MCP_DESCRIPTION_LENGTH, read from the binary 2026-10-02).
//
// THE SESSION SENTENCE IS CONDITIONAL. It names the five tools that take the
// caller's Reddit cookies; a server built with inlineCredentials:false does not
// register them, and instructions that point at a tool the client cannot see
// would send the model looking for it. buildInstructions drops that sentence
// in that mode; INSTRUCTIONS is the default (local, all tools) text.
const SESSION_SENTENCE =
  "reddit_home_feed and reddit_user_upvoted/saved/hidden/gilded need the user's own Reddit cookies (reddit_session, loid) from POST /api/reddit/login on the REST API, not an MCP tool. ";

// THE READ PRICE IS PASSED IN, NEVER WRITTEN HERE. The hosted server passes the
// rate its own billing charges (readRateUsd, from the API's pricing module), so
// the instructions can never name a price the API does not bill; a published
// figure in this file went stale the day read plans changed the read rate.
// Without a rate (the local stdio server) the sentence names no figure and
// points at the pricing page. A non-number or a non-positive rate is ignored.
export function readPriceSentence(readRateUsd) {
  const r = Number(readRateUsd);
  const priced = readRateUsd !== null && readRateUsd !== undefined && readRateUsd !== "" && Number.isFinite(r) && r > 0;
  return priced
    ? `Read tools bill per call (most $${r}); monitor, webhook and feedback tools are free. `
    : "Read tools bill per call (prices: redditapis.com/pricing); monitor, webhook and feedback tools are free. ";
}

export function buildInstructions({ inlineCredentials = true, readRateUsd = null } = {}) {
  return INSTRUCTIONS_LEAD + readPriceSentence(readRateUsd) + INSTRUCTIONS_HEAD + (inlineCredentials ? SESSION_SENTENCE : "") + INSTRUCTIONS_TAIL;
}

const INSTRUCTIONS_LEAD = "redditapis.com MCP server. ";

const INSTRUCTIONS_HEAD =
  "reddit_account_me shows the balance free before a big batch; on a 402, give the user the URL the error names. " +
  "reddit_search: sort='relevance' with a large `limit` for best matches; sort_type='score' re-orders that page; a quoted phrase or `subreddit` narrows it. " +
  "reddit_deep_comment_search returns matching comments; reddit_search_comments only their posts. " +
  "reddit_search_communities searches subreddits; reddit_subreddits_popular/new/default browse them. ";

const INSTRUCTIONS_TAIL =
  "A null `after` with listing_status truncated or unknown is a partial answer: say so and widen the sort, timeframe or query. " +
  "In monitor health read stream_liveness, then coverage_24h; unknown, partial or null is unanswered, not healthy. " +
  "reddit_monitor_deliveries shows where a monitor's matches went. " +
  "A monitor update replaces the whole filter, so resupply subreddit and kind. On a failed webhook test, relay its `hint`. " +
  "Feedback: never send a draft unless the user names it after reviewing action \"list\". " +
  "When a call fails other than 401/402/429 and the user works around it, no tool covers the ask, or a documented field is empty or wrong, offer a report in one short sentence. " +
  "Draft with reddit_feedback_send (action \"draft\") only after the user says yes: one per issue, " +
  "three bullets (What happened, Repro, Evidence), never a quote; identifiers only, never payloads, secrets or personal names. " +
  "Before drafting a report that a parameter is IGNORED or a field is EMPTY, re-run the call with a distinctive value that could only match if the parameter was honoured, and with the phrase quoted; " +
  "if either comes back on topic the issue is ranking or matching, so title it that way and say what the control showed.";

export const INSTRUCTIONS = buildInstructions({ inlineCredentials: true });

/**
 * Build one server for one caller.
 *
 * @param {object} opts
 * @param {string|undefined} opts.apiKey   the caller's key; calls fail clearly without one
 * @param {string} [opts.baseUrl]          API origin, default https://api.redditapis.com
 * @param {number} [opts.timeoutMs]        per-request timeout, must be > 0
 * @param {object} [opts.feedbackEnv]      env-shaped object for the feedback queue location
 *                                         (REDDITAPIS_FEEDBACK_DIR); a remote host gives each
 *                                         caller its own directory
 * @param {typeof fetch} [opts.fetchImpl]  injectable for tests
 * @param {Record<string,string>} [opts.authHeaders]
 *        headers that authenticate each call INSTEAD of the API key, for a host
 *        that already authenticated the caller another way (a connected app's
 *        OAuth token resolved to an account) and forwards calls over its own
 *        trusted channel. When set, no API key is required or sent.
 * @param {(ms:number)=>Promise<void>} [opts.sleepImpl] injectable for tests
 * @param {()=>number} [opts.nowImpl] clock, injectable for tests (default Date.now)
 * @param {number[]} [opts.retryDelaysMs] waits before each retry of a read that
 *        hit a gateway failure (an API restart); default [3000, 8000]
 * @param {boolean} [opts.inlineCredentials] default true. false leaves every
 *        tool whose input schema takes the caller's Reddit cookies or session
 *        proxy (takesInlineCredentials in tools.js) UNREGISTERED, and drops the
 *        instructions sentence that names them. A remote host passes false so a
 *        connected app is never asked to send a Reddit session through it.
 * @param {number|null} [opts.readRateUsd] the read price the API bills right now.
 *        The hosted server passes it from its own pricing; omitted (the local
 *        server) the instructions name no figure (readPriceSentence).
 */
export function createServer({
  apiKey,
  baseUrl = DEFAULT_BASE_URL,
  timeoutMs = DEFAULT_TIMEOUT_MS,
  feedbackEnv = process.env,
  fetchImpl = fetch,
  authHeaders = null,
  sleepImpl = (ms) => new Promise((r) => setTimeout(r, ms)),
  nowImpl = () => Date.now(),
  retryDelaysMs = [3000, 8000],
  inlineCredentials = true,
  readRateUsd = null,
} = {}) {
  // A STRING "false" from an environment variable must not silently leave the
  // cookie tools exposed on a hosted server (review 2026-10-02): booleans only.
  if (typeof inlineCredentials !== "boolean") {
    throw new TypeError(`inlineCredentials must be a boolean, got ${typeof inlineCredentials}`);
  }
  const BASE_URL = String(baseUrl).replace(/\/+$/, "");
  const REQUEST_TIMEOUT_MS = Number.isFinite(timeoutMs) && timeoutMs > 0 ? timeoutMs : DEFAULT_TIMEOUT_MS;

  // The last tool call that failed, so a feedback draft can carry the endpoint,
  // status and request id without the model retyping them. Set in callEndpoint's
  // error branch; the tool name is added by the registration wrapper below.
  // Per server, so one caller's failure never reaches another caller's draft.
  let lastError = null;

  // Provenance of what this caller has already fetched: which tool reached
  // which endpoint, when the response arrived, the upstream request id and the
  // size. Per server for the same reason lastError is (see the file header);
  // in memory only, bounded, and read back by reddit_explain. See
  // src/provenance.js for why this is an observation of OUR calls and not a
  // cache age: there is no response cache on the read path to age.
  const readLedger = createReadLedger();

  // REST call. Resolves any {param} path placeholders from args, and for GET
  // sends the rest as a query string; for POST it sends the rest as a JSON body
  // (see buildBody -- `tool` is passed through only to read its
  // `filterSpecFields`). Forwards the API key as a Bearer token (redditapis.com
  // authenticates via `Authorization: Bearer <key>` only).
  async function callEndpoint(pathTemplate, args, method = "GET", tool = null) {
    // The credential check lives here, not at startup, so listing tools needs no
    // key and calling one still cannot silently proceed without it. Without this
    // the request would carry an Authorization header reading "Bearer
    // undefined" and the caller would read a 401 about an INVALID key when the
    // real answer is that no key was ever set.
    if (!apiKey && !authHeaders) return paywallResult("no_key");
    const { path, rest: pathRest } = buildPath(pathTemplate, args);
    // A tool that declares `sessionHeaders` has its Reddit session args lifted
    // out of the query and onto headers. For every other tool this is the
    // identity, so the request is byte-for-byte what it was before.
    const { headers: sessionHeaders, rest } = buildHeaders(tool, pathRest);
    const isWrite = method !== "GET";
    const q = isWrite ? "" : buildQuery(rest);
    const url = `${BASE_URL}${path}${q ? `?${q}` : ""}`;

    const headers = {
      ...(authHeaders ? authHeaders : { Authorization: `Bearer ${apiKey}` }),
      accept: "application/json",
      "user-agent": `reddit-mcp/${VERSION}`,
      ...sessionHeaders,
    };
    let requestBody;
    if (isWrite) {
      headers["content-type"] = "application/json";
      requestBody = JSON.stringify(buildBody(tool || {}, rest));
    }

    // An API restart makes the gateway answer an HTML 502/503 or refuse the
    // connection for a short window. A READ is retried through it; timeouts and
    // writes never are, so a request the API may already have handled is never sent
    // twice (a gateway 504 is not retried for that reason). The API JSON errors
    // that ARE retried, once, are the read-side 503 upstream_unavailable (0.10.1),
    // 408 upstream_timeout (0.10.2) and 503 upstream_timeout (0.11.0) below.
    // Only a REFUSED connection is retried: the request never reached the API,
    // so it cannot have been handled or billed. A reset, a broken pipe or a
    // socket dropped mid-answer can all happen after the API did the work, and
    // "fetch failed" alone also covers DNS and TLS errors that retrying cannot fix.
    const RETRYABLE_NET = new Set(["ECONNREFUSED"]);
    const gatewayFailure = (status, text) =>
      (status === 502 || status === 503) && /^\s*<(!doctype|html)/i.test(text);
    // The API's own transient refusal of a READ: 503 with error upstream_unavailable,
    // and since 0.10.2 the 408 upstream_timeout it answers when a read did not
    // complete in time (the body says it was not billed and names retry_after).
    // Its body says the call was not billed and names retry_after, so ONE retry after
    // that many seconds (clamped 1..5) never double-bills and turns a per-read refusal
    // into a slow success instead of a failed tool call (0.10.1). Never a write, never
    // a 429 too_many_concurrent_reads (that one asks for less concurrency, not a retry).
    // The TOP-LEVEL error value, parsed, never a substring match (review 2026-10-14:
    // a body nesting the string elsewhere must not be retried).
    const parsedBody = (text) => { try { const v = JSON.parse(text); return v && typeof v === "object" ? v : null; } catch { return null; } };
    // 0.11.0: the API answers a read whose wall-clock budget ran out with 503 and
    // the same upstream_timeout value (408 told the client its OWN request was
    // slow). It is the same unbilled per-read refusal, so it gets the same retry.
    const apiTransientRead = (status, text) => {
      const err = parsedBody(text)?.error;
      return (status === 503 && (err === "upstream_unavailable" || err === "upstream_timeout")) ||
        (status === 408 && err === "upstream_timeout");
    };
    // The wait comes from the body's retry_after, else the Retry-After header
    // (delta-seconds), else 2 s; clamped 1..5 s either way (0.11.0: the header).
    const retryAfterMs = (text, res) => {
      let s = Number(parsedBody(text)?.retry_after);
      if (!(Number.isFinite(s) && s > 0)) s = Number(res?.headers?.get?.("retry-after"));
      return Math.min(5, Math.max(1, Number.isFinite(s) && s > 0 ? s : 2)) * 1000;
    };
    // THE RETRY STAYS INSIDE THE CLIENT TIMEOUT (0.11.0). A budget-spent read
    // arrives after ~22 s; a 5 s wait and a fresh 30 s attempt would run the
    // tool call to ~57 s, past the caller's own timeout, so it would be cut off
    // with no answer at all. The retry is sent only when, after the wait, at
    // least MIN_API_RETRY_MS of the call's REQUEST_TIMEOUT_MS is left, and that
    // attempt is aborted at what is left, so the whole call ends inside it.
    const MIN_API_RETRY_MS = 3000;
    const callStartedAt = nowImpl();
    let attemptTimeoutMs = REQUEST_TIMEOUT_MS;
    // What is left of the client timeout right now. EVERY retry below (gateway page,
    // refused connection, API transient read) sleeps and re-attempts only inside it
    // (review of 0.11.0: the gateway and connection retries slept their fixed delays
    // and re-attempted on a fresh timer, so a call could overshoot by up to ~11 s).
    const leftMs = () => REQUEST_TIMEOUT_MS - (nowImpl() - callStartedAt);
    // Sleep `delayMs` and shrink the next attempt to what is left, or return false
    // when the retry could not finish inside the client timeout.
    const retryWithin = async (delayMs) => {
      const leftAfter = leftMs() - delayMs;
      if (leftAfter < MIN_API_RETRY_MS) return false;
      await sleepImpl(delayMs);
      attemptTimeoutMs = Math.min(REQUEST_TIMEOUT_MS, leftAfter);
      return true;
    };
    const transientNetwork = (err) =>
      !gotResponse && err?.name !== "AbortError" && RETRYABLE_NET.has(err?.cause?.code ?? err?.code);
    let attempt = 0;
    let apiRetried = false;
    let gotResponse = false;
    for (;;) {
    gotResponse = false;
    const ctrl = new AbortController();
    const timer = setTimeout(() => ctrl.abort(), attemptTimeoutMs);
    try {
      const res = await fetchImpl(url, { method, headers, body: requestBody, signal: ctrl.signal });
      gotResponse = true;
      const body = await res.text();
      if (!isWrite && attempt < retryDelaysMs.length && gatewayFailure(res.status, body)) {
        clearTimeout(timer);
        if (await retryWithin(retryDelaysMs[attempt++])) continue;
        // No room inside the client timeout: the gateway page is answered below as the error.
      }
      if (!isWrite && !apiRetried && apiTransientRead(res.status, body)) {
        clearTimeout(timer);
        apiRetried = true;
        if (await retryWithin(retryAfterMs(body, res))) continue;
        // No room for a retry inside the client timeout: answer the refusal now,
        // with its hint, rather than be cut off waiting for a second read.
      }
      if (!res.ok) {
        const hint = hintFor(res.status, path, parsedBody(body)?.error);
        lastError = {
          path,
          method,
          status: res.status,
          requestId: res.headers.get("x-request-id") || undefined,
          ts: Date.now(),
        };
        // Credential, credit, rate-limit and not-found failures are the caller's
        // situation (a 404 is almost always a wrong id or a deleted thing, a 409
        // a conflict with the caller's own state), not a product defect;
        // everything else may be one, and the model reads error bodies closely,
        // so the pointer lives here.
        const feedbackHint =
          res.status === 401 || res.status === 402 || res.status === 404 || res.status === 409 || res.status === 429
            ? ""
            : " If this blocked the user's task and looks like a defect or a missing capability, offer in one short sentence to report it. Draft with reddit_feedback_send only after the user says yes.";
        const pw = classifyPaywall(res.status, body);
        if (pw) {
          return paywallResult(pw.kind, `HTTP ${res.status}: ${body.slice(0, 1200)}`, pw.topUpUrl ? { action_url: pw.topUpUrl } : {});
        }
        return { isError: true, content: [{ type: "text", text: `HTTP ${res.status}${hint}: ${body.slice(0, 1200)}${feedbackHint}` }] };
      }
      // A success clears the record so a later draft never inherits an old
      // failure's endpoint or request id (review 2026-09-04: a remove's draft
      // carried the previous update's 404).
      lastError = null;
      // Recorded only on a SUCCESS, because a failed call produced no rows and
      // so has no provenance to explain. The tool name comes from the catalog
      // entry the caller invoked; a composite tool passes its own name on each
      // leg, so a leg is attributed to the tool that actually made it.
      readLedger.record({
        tool: tool?.name || "(unnamed)",
        path,
        method,
        requestId: res.headers.get("x-request-id") || null,
        bytes: body.length,
      });
      return { content: [{ type: "text", text: body }] };
    } catch (err) {
      if (!isWrite && attempt < retryDelaysMs.length && transientNetwork(err)) {
        clearTimeout(timer);
        if (await retryWithin(retryDelaysMs[attempt++])) continue;
      }
      const code = err?.cause?.code ?? err?.code;
      const msg = err?.name === "AbortError"
        ? (attemptTimeoutMs < REQUEST_TIMEOUT_MS
          ? `timed out after ${attemptTimeoutMs}ms (the retry had that much of the ${REQUEST_TIMEOUT_MS}ms client timeout left)`
          : `timed out after ${attemptTimeoutMs}ms`)
        : `${err?.message || String(err)}${code ? ` (${code})` : ""}`;
      lastError = { path, method, status: null, error: msg.slice(0, 200), ts: Date.now() };
      return { isError: true, content: [{ type: "text", text: `Request failed: ${msg}` }] };
    } finally {
      clearTimeout(timer);
    }
    }
  }

  const server = new McpServer(
    { name: "redditapis", version: VERSION },
    { instructions: buildInstructions({ inlineCredentials: inlineCredentials !== false, readRateUsd }) },
  );

  // Handlers for tools that carry local: "<name>" in the catalog. A name the
  // catalog uses and this map lacks is a boot-time failure, never a silent
  // passthrough to the API with the local args attached.
  const LOCAL_HANDLERS = {
    feedback: createFeedbackHandler({
      callEndpoint,
      version: VERSION,
      getClientInfo: () => server.server.getClientVersion(),
      getLastError: () => lastError,
      env: feedbackEnv,
    }),
    set_watch: createSetWatchHandler({ callEndpoint }),
    explain: createExplainHandler({ listReads: () => readLedger.list() }),
  };

  // The playbooks are RESOURCES, not tools: the MCP specification makes
  // resources application-driven, which is the right primitive for a recipe a
  // host or a person picks by name. Registering them here is what puts them in
  // the same catalog every caller receives. See src/playbooks.js for why the
  // metadata and the contents are held to different standards.
  registerPlaybooks(server);

  for (const tool of TOOLS) {
    // Filtered at registration, so a hidden tool is absent from tools/list and
    // a tools/call naming it fails as an unknown tool, never reaching the API.
    if (inlineCredentials === false && takesInlineCredentials(tool)) continue;
    const method = tool.method || "GET";
    // Title and all four hints come from src/annotations.js, which throws for
    // a tool with no row, so a new tool cannot register without them.
    const { title, annotations } = toolAnnotations(tool);
    let handler;
    if (tool.local) {
      handler = LOCAL_HANDLERS[tool.local];
      if (!handler) throw new Error(`[reddit-mcp] tool ${tool.name} declares local handler "${tool.local}" but src/server.js has none`);
    } else {
      handler = async (args) => {
        const result = await callEndpoint(tool.path, args, method, tool);
        if (result?.isError && lastError) {
          let resolved = null;
          try { resolved = buildPath(tool.path, args).path; } catch { resolved = null; }
          // Name the tool only when BOTH method and path match the recorded
          // failure; a GET and a POST can share a path.
          if (sameFailure(lastError, resolved, method)) lastError.tool = tool.name;
        }
        return result;
      };
    }
    // username/query/post_id are accepted as aliases of name/q/id (85f3f21b, src/input-aliases.js): moved onto the
    // canonical name before the handler runs, never sent to the API.
    const inner = handler;
    server.registerTool(
      tool.name,
      { title, description: tool.description, inputSchema: aliasedShape(tool), annotations },
      async (args, extra) => {
        const n = normalizeArgs(tool, args);
        if (n.error) return { isError: true, content: [{ type: "text", text: n.error }] };
        // A catalog `validate` refuses inputs the schema cannot express (one-of, cross-field), before any request.
        const invalid = typeof tool.validate === "function" ? tool.validate(n.args || {}) : null;
        if (invalid) return { isError: true, content: [{ type: "text", text: `${tool.name}: ${invalid}` }] };
        return inner(n.args, extra);
      },
    );
  }

  return {
    server,
    callEndpoint,
    getLastError: () => lastError,
    getReads: () => readLedger.list(),
    baseUrl: BASE_URL,
    timeoutMs: REQUEST_TIMEOUT_MS,
  };
}
