# Changelog

## 0.23.1 (2027-01-01)

- Feedback asks first. The server instructions used to let the model draft a report without saying so; it now offers one in a short sentence and drafts only after the user says yes. Sending still needs the user to name the draft. A user's frustration is no longer a reason to draft, and a draft no longer takes a summary of the user's goal.
- `reddit_feedback_send`: the description says where drafts are kept (on the same machine for a local install, server-side for the hosted server), and no reply calls a hosted draft local. The reply to a draft asks the model to say it was saved and not sent.
- `reddit_feedback_send` `action: "list"` shows each draft in full, exactly as a send posts it: every line of the details and every evidence field. It used to show only the first line.
- `action: "list"` takes `ids` to show only those drafts. A reply past about 20,000 characters carries whole drafts, then the ids and titles of the rest; no draft is cut.
- A feedback draft's id is now made from everything a send posts, so a draft rewritten after the user reviewed it has a new id and the old id is refused. Drafts saved by an older version get a new id.
- The message on a failed call offers a report and waits for a yes, like the server instructions. It used to tell the model to draft one.
- `reddit_monitor_webhook_create` no longer says it needs a monitoring plan: every account has one free all-of-Reddit post watch, and it delivers to a webhook. Its `kind` text no longer says email does not work: an email target goes to the account's own address and has no signing secret.
- The README and tool text say what a report carries on each version: a local install fills in the last failing call and the client name, the hosted server remembers nothing between requests. `reddit_explain` says the same about its list.
- No feedback reply or error names a file path; on the hosted server that was a server path.
- A 402 about the monitoring plan (slots, subreddits, keywords, cadence, entitlement) now says so and links the plans. It used to say "insufficient credits", and credits do not change a plan limit.
- `reddit_feedback_send` refuses to send a draft that `action: "list"` has not shown in full, and two sends of the same draft at the same time post it once. A title is kept to one line.
- Every tool that writes now carries `destructiveHint: true`, so a client can ask first. New in this version: `reddit_comment`, `reddit_submit`, `reddit_dm`, `reddit_vote`, `reddit_scheduled_create`, `reddit_login`, `reddit_set_watch`, `reddit_monitor_add`, and `reddit_monitor_webhook_create`, `_update`, `_test` and `_redrive`. The one exception is `reddit_session_check`, which removes nothing you own.
- README: a section naming every tool that writes and what costs money, wording that the client can ask (not that it always does) before a write, and an FAQ answer that says what the local package and the hosted server each keep.
- Security updates: the minimum `@modelcontextprotocol/sdk` is now 1.32.0 (was 1.29.0) and the minimum `zod` is 4.6.6. zod 3 is no longer accepted, because no zod 3 release has the fix. The lockfile moves the other packages with known advisories to patched versions. A tool call sent without arguments is now accepted where a tool needs none.

## 0.23.0 (2026-12-25)

One tool takes a second input and two descriptions are corrected (76 tools).

- `reddit_verify_comments`: besides `ids`, it takes a post (`post_id` or `url`) with `text`, and optionally `author`, to find a comment whose id is unknown. Each result reads `found`, `not_found` or `not_sent`. `ids` sent together with the post inputs, only half of the post inputs, a share link, a comment id in `post_id`, or `post_id` and `url` naming different posts is refused before any request, with the reason. An empty string counts as not sent; a `text` or `author` of only spaces, a link on another site or to something other than a post, and an `author` that is not one username are refused too. The `id` alias of `post_id` is not offered on this tool, where `id` would read as a comment id (feedback dc20153d, c8127328).
- `reddit_subreddit_comments` and the subreddit-audit playbook say what the route returns: a sample of a subreddit's newest comments, marked `coverage: sampled` when the page is rebuilt from a few threads, so its rate is a floor and not a full count (feedback 82147aff).

## 0.22.1 (2026-11-24)

Docs only, no tool change (76 tools).

- README FAQ: the monitor and webhook tool count reads 12, matching the catalog (feedback 61622c1b).

## 0.22.0 (2026-11-23)

Seven new tools (registry 13417, feedback 76cd7e71 and a62b44d6) and input aliases across the catalog (feedback 85f3f21b).

- `reddit_typeahead` (`GET /api/reddit/typeahead`): search-as-you-type subreddit suggestions for a prefix, or with `sub` the posts in that subreddit whose titles match. Read rate.
- `reddit_political_ads` (`GET /api/reddit/political-ads`): Reddit's political-ad disclosures parsed into advertiser, spend band, impressions, run dates and targeting. Read rate.
- `reddit_profile_description`, `reddit_profile_display_name` and `reddit_profile_avatar` (`POST /api/reddit/profile/description`, `/display-name`, `/avatar`): change the connected account's profile through the stored session. Write rate.
- `reddit_monitor_webhook_update` (`POST /api/reddit/monitor/webhook/update`): change an email target's delivery mode, or pause and resume it. Free.
- `reddit_post_comments` also takes `url` or `post_id` (alias `id`) in place of `permalink`, as the REST route does; an existing `permalink` call is unchanged.
- More aliases beside `username`, `query` and `post_id`: `subreddit` for `name` on the `/sub/{name}` tools and for `sub` on `reddit_typeahead`, `name` for `subreddit` on `reddit_subreddit_posts` and `reddit_submit`, `comment_id` for `id` on `reddit_comment_by_id`, and `username` for `to_username` on `reddit_dm`. Each alias is moved onto the canonical name before the request and never sent; the canonical name stays the documented one.

- `reddit_session_check` asks Reddit now whether the connected session is still signed in, before a write: `valid`, the username and which writes it can make (`write_ready`). `reddit_session_status` reports only what is stored. Free; stores no cookies (a session Reddit confirms signed out is marked dead). Needs the API release that ships `POST /api/reddit/session/check`; publish only after that route is live.

## 0.21.0 (2026-11-19)

Eight new tools for the documented REST routes (feedback a62b44d6). The live session check waits for its API route.

- `reddit_dm_threads` and `reddit_dm_messages` read the connected account's chat: conversations (paged with `limit` and `after`, with `total_threads`) and one conversation's messages (paged with `before`).
- `reddit_login` logs in with a username and password and returns the cookies `reddit_connect` stores. It takes credentials, so a host built with `inlineCredentials: false` does not list it.
- `reddit_comment_by_id`, `reddit_post_comments_expanded` (collapsed replies read in), `reddit_subreddit_can_post`, `reddit_subreddits_batch` and `reddit_users_batch` cover the remaining read routes.
- Input aliases (feedback 85f3f21b): the user tools accept `username` for `name`, every tool with a `q` input accepts `query`, and the post tools accept `post_id` for `id`. The alias is moved onto the canonical field before the call and never sent to the API; passing both with different values is an error.

## 0.20.5 (2026-11-19)

No new tools; description updates.

- `reddit_post_visibility` describes the new response fields `removed` (boolean) and `removal_marker` (string or null). `removed` is true only when Reddit itself marks the post as taken down (removed_by_category), and is the field to alert on. A `not_visible` verdict from listing absence alone is `confident: false` and `removed: false`, not a removal. Needs the API release that returns both fields.

## 0.20.4 (2026-11-18)

No new tools; one new input.

- `reddit_search`: optional `match` (`exact` | `any`). `exact` keeps only posts whose title or body contains `q` as a whole word or phrase, case-insensitive (surrounding quotes on `q` are ignored), for a brand that Reddit's own search splits and matches loosely. It reads the self-post bodies the page left null to test them, so it answers slower, like `include_bodies`. `any` or omitted keeps Reddit's matching unchanged.

Needs the API release that accepts `match` on `GET /api/reddit/search`. test/format-details.test.mjs checks it reaches the query string, and is left out when absent.

## 0.20.3 (2026-11-12)

No new tools; description updates.

- `reddit_subreddit_about` and `reddit_search_communities` describe the new `weekly_visitors` and `weekly_contributions` fields (the counters Reddit shows in place of the member count). `subscribers` may be null where Reddit does not show it. Needs the API release of 2026-11-12.
- `reddit_subreddits_popular`, `_new` and `_default` say the weekly fields are null on those lists.

## 0.20.2 (2026-11-10)

No new tools; one new input and description fixes.

- `reddit_user_comments`: optional boolean `include_parents`. `true` fills `parent_id` on the first 10 comments when the profile page serves the listing (one extra read per comment inside the call's time budget; a failed read keeps `parent_id` null; `meta.parents_filled` reports the count). Needs the API release of 2026-11-10; before it the API ignores the parameter.

- The npm and MCP Registry descriptions now name every tool family, including the Reddit account writes (comment, post, vote, DM, schedule) and feedback, and state the count (61).
- README: the hosted server at api.redditapis.com/mcp registers 55 of the 61 tools. The 6 it leaves out are the ones that take your own Reddit cookies in a tool argument: `reddit_connect` and the five account readers (`reddit_home_feed`, `reddit_user_upvoted`, `reddit_user_saved`, `reddit_user_hidden`, `reddit_user_gilded`). Those run on the local server only; the hosted tool count is not a stale build.

## 0.20.1 (2026-11-09)

No new tools; one description corrected.

- `reddit_monitor_webhook_redrive`: deliveries dropped while the target was paused are now re-sent once it is resumed (the server marks them `webhook_paused`); deliveries that cannot succeed on a replay (a deleted target, a refused URL, an HTTP 410, an email that could not be sent because of a bad or suppressed address or a send failure) are skipped and counted by reason in `skipped_by_reason`. Redrive has its own 10/min limit.

## 0.20.0 (2026-11-07)

### Re-send dead-lettered webhook deliveries

One new tool.

- `reddit_monitor_webhook_redrive` (`POST /api/reddit/monitor/webhook/redrive`): re-sends a webhook's dead-lettered deliveries once the receiver is fixed. `dry_run: true` lists what would be re-sent without changing anything. Only endpoint failures are re-sent; deliveries dead because the target was removed, paused or refused are left alone. Bounded by `since_hours` (up to 720) and `limit` (up to 1000), oldest first. Free.

test/tools.test.mjs and test/smoke.mjs register it as a write tool.

## 0.19.0 (2026-11-07)

### Gallery posts on media search

No new tools; one tool's `kind` gains a value.

- `reddit_search_media`: `kind` now offers `gallery` (multi-image gallery posts), the kind the API has always accepted. Most multi-photo posts on Reddit are galleries, so `kind='image'` (single-image posts only) returned nothing for many photo searches and there was no way to ask for galleries. `gif` stays accepted for older callers and is described as what it does: the same as `all`. The description names the per-post `kind` field (image, video or gallery).

test/format-details.test.mjs checks `gallery` reaches the query string and `gif` is still accepted.

## 0.18.0 (2026-11-07)

### Self-post bodies on search, on request

No new tools; one tool gains an optional parameter.

- `reddit_search`: optional boolean `include_bodies`. `true` reads the self-post bodies (`text`, `is_self`) the search page left null, on up to 25 posts. Default `false`: the page as served, where bodies the free listing fill reached are present and the rest stay null. The description now says so, so a caller can tell a missing body from an empty one.

Needs the API release that accepts `include_bodies` on `GET /api/reddit/search` (live since 2026-11-06). test/format-details.test.mjs checks it reaches the query string, and is left out when absent.

## 0.17.0 (2026-11-06)

### Normalized comment trees, and list details on request

No new tools; five tools gain an optional parameter, and a minor release because the tool surface grows.

- `reddit_post_comments`: optional `format`, `raw` or `normalized`. Absent is `raw`, unchanged (Reddit's `{kind, data}` tree). `normalized` returns flat comments with `id`, `author`, `body`, `subreddit`, `upvotes`, `score_hidden`, `permalink`, `url`, `post_id`, `parent_id`, `is_submitter`, `created`, `depth` and `replies` (nested in the same shape), load-more stubs dropped, and `meta.format: "normalized"`. The description now says that with no `sort` sent, `meta.sort_used` names the sort Reddit applied and `meta.sort_defaulted` is `true`.
- `reddit_search_users`: optional boolean `include_details`. `true` fills `link_karma`, `comment_karma` and `created` on up to the first 10 users, from one extra read per user. Default `false`.
- `reddit_subreddits_popular`, `reddit_subreddits_new`, `reddit_subreddits_default`: optional boolean `include_details`. `true` fills `created` on up to the first 10 subreddits. Default `false`.
- Descriptions name the fields the API now returns so a caller can tell a gap from a value: `meta.unavailable_fields` on the user search and subreddit lists, `sort_requested` and `sort_served` on `reddit_subreddit_posts` when a signed-out `rising` read is served as hot, `url_masked` on `reddit_monitor_webhook_list`, and `attempts` and `retries` on `reddit_monitor_deliveries`.

Needs the API release that accepts `format` on `GET /api/reddit/comments` and `include_details` on the user search and subreddit list routes. test/format-details.test.mjs checks each parameter reaches the query string, and is left out when absent.

## 0.16.0 (2026-11-04)

### Reddit ads library search

One new tool.

- `reddit_ads_search` (`GET /api/reddit/ads/search`): search the promoted posts advertisers run on Reddit. Each ad carries its advertiser, title, landing page, call to action, media, every subreddit it appeared in, first and last seen dates and sightings. Reddit's own house ads are excluded. Optional filters: `q` (title or advertiser text, up to 200 characters), `advertiser` (a `u/` prefix is stripped), `domain` (landing page hostname), `subreddit` (an `r/` prefix is stripped), `campaign_id`, `since` (ads last seen on or after it) and `until` (ads first seen on or before it), with `limit` 1 to 100 (default 25). Newest first; pass the previous response's `after` as `cursor` for the next page. Returns `{ ads, count, after, has_more }`. Billed at the read rate, the same as `reddit_search`.

60 tools, 33 of them Reddit reads.

## 0.15.0 (2026-10-25)

### Post flairs, and posts and comments scheduled for later

Four new tools.

- `reddit_subreddit_flairs` (`GET /api/reddit/sub/{name}/flairs`): a subreddit's post flair templates, each with the `id` a post takes as `flair_id`, its `text`, whether it is `editable`, its colours and whether it is `mod_only`. Reddit lists flairs only to signed-in accounts, so it reads as the connected Reddit session; with none it answers 503 `SESSION_REQUIRED` and is not charged. Billed at the read rate otherwise.
- `reddit_scheduled_create` (`POST /api/reddit/schedule`): schedule a post or a comment, 60 seconds to 30 days ahead. It runs as the connected session at `run_at`. Free to schedule; billed at the write rate only when the run succeeds.
- `reddit_scheduled_list` (`GET /api/reddit/schedule`): the account's scheduled actions with status, result or error, and whether each was billed. Free.
- `reddit_scheduled_cancel` (`POST /api/reddit/schedule/cancel`): cancel an action that has not run. Free. Marked destructive.

None of the four takes a cookie or a proxy, so a host built with `inlineCredentials: false` lists all of them. A 503 `session_required` now reads as "no Reddit session is connected, not charged" instead of an upstream error, and a 404 from the schedule routes names the scheduled action instead of a subreddit or post.

## 0.14.1 (2026-10-25)

- `reddit_monitor_health`: the description now explains the per-feed health fields: `consecutive_errors`, `last_poll_error.detail` (why a feed's checks are failing: `HTTP_403`, `HTTP_429` or `network_error`), and `retry_within_s` (the longest a failing feed waits for its next check). No code change.

## 0.14.0 (2026-10-20)

- New read tool `reddit_post_duplicates`: every other post that shares a post's link, across subreddits (`GET /api/reddit/post/{id}/duplicates`), up to 100 in one read.

## 0.13.0 (2026-10-20)

### Comment, post, vote and DM as your own Reddit account, after one connect

Seven new tools. `reddit_connect` stores your Reddit session once, server-side and encrypted
(AES-256-GCM, key held only by the API), against your API key's account, after checking it with
Reddit. `reddit_comment`, `reddit_submit`, `reddit_vote` and `reddit_dm` then act as that account
with no cookies in the call, so they never sit in an agent's tool arguments or transcript.
`reddit_session_status` shows what is stored (never the cookies) and `reddit_disconnect` deletes it.

Every write is marked `readOnlyHint: false` and `openWorldHint: true`, so a client can ask before it
runs; `reddit_disconnect` is destructive. `reddit_connect` takes cookies, so a remote host built with
`inlineCredentials: false` does not list it, like the other cookie-taking tools.

Needs the API's stored-session endpoints (POST/GET /api/reddit/session, POST /api/reddit/session/delete).

## 0.12.0 (2026-10-18)

### The read price in the server instructions is passed in, never written

The instructions said "most $0.002", a figure written into this file. The day
read plans moved the read rate to $0.0015, every MCP client would have been told
a price the API no longer bills. The hosted server now passes the rate
its own billing charges (`createServer({ readRateUsd })`, the rate the API bills), and the local server names no figure and points at
redditapis.com/pricing. A missing, non-positive or non-finite rate falls back to
the figure-free sentence. test/read-price.test.mjs covers both modes and refuses
a price literal in src/server.js. The instructions stay under the 2048-character
budget (2044 local, 1853 hosted).

The README states the launch prices: $0.0015 per read pay as you go, monthly
read plans from $19 for 30,000 reads, and 1,000 free reads a month.

## 0.11.0 (2026-10-16)

Released to npm as 0.11.0: the changes below plus reddit_account_payments (#23), which makes this a minor release (the version-class gate refuses a patch that adds a tool).

### A read the API answers 503 upstream_timeout is retried once

The API now answers a read whose wall-clock budget ran out with `503` and
`Retry-After`, keeping the `upstream_timeout` error value (it was `408`,
which told the client its own request was slow). The read retry knew only
`503 upstream_unavailable` and `408 upstream_timeout`, so this answer lost its
one retry and got the generic 5xx hint. `(503, upstream_timeout)` is now
retried once like the other two, and carries the "did not complete in time"
hint. The wait is the body's `retry_after`, else the `Retry-After` header,
clamped to 1 to 5 seconds. The retry is sent only when at least 3 seconds of
`REDDITAPIS_TIMEOUT_MS` are left after the wait, and that attempt is aborted
at what is left, so the whole tool call ends inside the client timeout; a
refusal that arrives too late is answered at once with its hint. Writes are
never retried. `test/remote-host.test.mjs` covers the retry, the hint, the
header, the write control and the timeout bound. The same bound now covers the
gateway-page and refused-connection retries too: each is sent only when at least
3 s of `REDDITAPIS_TIMEOUT_MS` are left after its wait, so with a client timeout
under about 3 s plus the delay those retries are no longer sent at all.

### README opening for the listings (README only)

The first paragraph is what Glama, mcpservers.org, the MCP Registry and npm
copy word for word. It now says in one paragraph what the server does and
costs, followed by the install line, the hosted sign-in line and the website.
Three FAQ answers replace the old developer-account and posting answers, and
the FAQ's "Of the other 15" is now "Of the other 17" (47 tools: 30 Reddit
reads plus 17 others). `server.json` `websiteUrl` is now
https://www.redditapis.com/mcp, and `package-lock.json`, which still said
0.9.1, now carries the package version. `test/readme-opening.test.mjs` (in
`npm test`) checks the opening, the Website line against `websiteUrl`, every
tool count the README states against `src/tools.js`, and one version across
`package.json`, `server.json` and `package-lock.json`. No tool change.

### Every tool has a title and all four annotation hints

Each of the 47 tools now registers a short, human-readable `title` (for
example "Search Posts", "Delete Webhook") and the four MCP tool annotation
hints: `readOnlyHint`, `destructiveHint`, `idempotentHint` and
`openWorldHint`. Reads of Reddit data are read-only and open-world; reads of
the account's own state (balance, payments, monitors, webhooks, deliveries,
feedback) are read-only and closed-world. Writes are marked destructive when
they delete, discard or overwrite (`reddit_monitor_remove`,
`reddit_monitor_webhook_delete`, `reddit_monitor_update`, whose filter
replaces the old one, and `reddit_feedback_send`, which can discard drafts),
and idempotent only where repeating the call changes nothing more. Before
this, every tool's title was its own name and only two hints were set. Tool
names, input schemas and behaviour are unchanged. A new test fails if any
registered tool lacks a title or a hint.

### reddit_account_payments

The top-up history of the account behind this API key: each payment's amount,
the credits it added, its status and when it happened, newest first. Free and
never metered, like `reddit_account_me`, which gives the balance. Backed by
`GET /account/payments`, verified live (401 without a key, while an unknown
`/account/*` path is 404). 47 tools.

## 0.10.3 (2026-10-14)

### reddit_post_comments takes limit, depth and sort

A thread read had no knobs, so a 33-comment thread came back as 75k chars in one
line and a 2,700-comment thread was unreadable from any MCP client. The tool now
accepts `limit` (top-level comments, 1 to 500, default 100), `depth` (reply depth,
1 to 10; `depth=1` is top-level only; absent is the full tree) and `sort`
(confidence, top, new, controversial, old, qa). The API echoes what it applied in
`meta` (`limit_used`, `depth_used`, `sort_used`). Reported through feedback
cbf0156d.

### Fan-out tools say when an answer is partial

`reddit_deep_comment_search` reports `meta.partial`, `meta.trees_failed` and
`meta.trees_fetched` when one of its comment-tree reads failed while the others
succeeded, and fails only when every tree failed and at least one was refused
upstream. `reddit_post_visibility` answers `undecidable` with
`checked.listing_error` when the post resolved but the author listing read did
not (`upstream_unavailable` and `upstream_timeout` are not billed;
`listing_unavailable` means Reddit answered the listing with 403 or 404 and is
billed). The descriptions carry both contracts.

## 0.10.2 (2026-10-14)

### The 408 upstream_timeout read gets the same one retry

The API now answers `408 {"error":"upstream_timeout"}` when a read did not complete in
time (the body says it was not billed and names `retry_after`); before this release that
case was a 500 and the model saw it as a failed tool call. A read answered that way is
retried once after its `retry_after` (clamped 1..5 s), exactly like the 503
`upstream_unavailable` retry from 0.10.1, and a 408 that is not retried carries a hint
naming the retry. A 408 with any other error value, and a 408 on a write, are never
retried.

## 0.10.1 (2026-10-14)

### One bounded retry on the API's transient 503, and a clearer 429

A read refused by the API with `503 {"error":"upstream_unavailable"}` (the body says it
was not billed and names `retry_after`) is now retried once after that many seconds
(clamped 1..5) before the error reaches the model; measured on 2026-10-14, a per-read
refusal of about 1 in 3 showed up as failed tool calls that one retry turns into slow
successes. Writes are never retried, any other 503 is never retried, and the gateway
retries are unchanged. The wait is clamped to 5 s, so the API's 60 s `retry_after`
(an exhausted-egress 503) costs one 5 s wait before the error is reported, never a loop. A `429` now tells the model to lower concurrency (stay under the per-key limit the
message names) and wait the `retry_after`, matching the API's
`too_many_concurrent_reads` answer.

## 0.10.0 (2026-10-02)

### The watch compiler refuses rather than guesses

Seventeen defects were found in this compiler across three review rounds. Every
single one had the same signature: it consumed part of the description, emitted
a filter anyway, and said nothing. The worst produced a monitor whose keyword
was a single `"` character.

Rounds one and two were both fixed by writing better rules, and both shipped a
suite that pinned the sentences just fixed and could not fail on an input nobody
had thought of. Round two's rewrite broke nine inputs round one handled. More
rules was never going to end.

**So the contract is inverted.** Every character of a description must be
claimed by exactly one thing: a subreddit, a quoted phrase, a keyword, an
exclusion, a score clause, a delivery clause, or a word with no filter content.
Anything left over, or counted twice, and the compiler returns **no filter at
all** and names the words it could not place. A description that both watches
for and excludes the same phrase is refused too, because that monitor could
never deliver.

That inverts the failure mode from "a silently wrong monitor that looks fine" to
"a refusal that says why", which for this feature is the only safe direction:
every failure here is invisible, and the caller otherwise gets a monitor id, a
green test delivery and then silence or a firehose.

Also fixed in the same pass, all found by the change above or by the corpus:
quoted phrases are now taken out of the sentence **before** anything else reads
it, so a marker word, a subreddit or a kind word inside your own quotes is just
text (`for "ignore list"`, `for "except this"`, `for "send to production"` were
all wrecked by this); the match kind is read from the original word positions
rather than a string with substrings deleted, which had turned `posts and
comments for "post"` into a comments-only watch; a subreddit inside a keyword or
exclusion clause ends that clause instead of being swallowed into the term; and
a bare multi-word keyword is reported in `notes`, because an unquoted keyword is
a free-text run and absorbs whatever follows it.

**The suite that could not see any of this has been replaced, not extended.**
`test/watch-invariants.test.mjs` generates 28,511 sentences from pieces chosen
to collide (marker words inside quotes, subreddits inside quotes, markers before
the main clause, unicode quotes, conjunctions) and asserts seven structural
invariants that hold for every input, listed or not. Measured against the two
previous heads with the same corpus: 20,970 violations on the first, 45,072 on
the second, 0 now.

### Fixed before release, after the first review

The watch compiler matched every field with its own regular expression over the
**whole** sentence, so two clauses read the same words and one of them was
wrong. Four HIGH defects, one cause, each one silent:

- `for pricing except "giveaway"` put the EXCLUDED phrase into `q`, so `q` and
  `exclude_terms[0]` were the same string and the monitor could never deliver,
  while the caller got a monitor id, a green test delivery, and then silence.
- `for posts about pricing`, the most natural sentence there is, watched for the
  literal phrase "posts about pricing".
- `for posts with at least 5 upvotes about pricing` dropped the keyword
  entirely, leaving a firehose of every post over the score floor.
- `for "comment moderation"` read the word *comment* out of the caller's own
  keyword and switched the watch to comments only, missing every post.
- A pasted `reddit.com/r/X` link was not read as a subreddit, so the watch went
  site-wide and consumed the account's one free site-wide slot.

The sentence is now cut into clauses **once** and every field reads only its own
span; the match kind is derived last, from what is left after the subreddits,
the quoted spans and the derived terms are removed, so a keyword can never set
it. Patching the pairs one at a time had already produced three green suites
over four live defects, which is why the fix is the structure and not another
rule.

**And a lossy compile is no longer silent.** Every one of the above reported
`notes: []`. When the compiler drops or rewrites something the description
carries, it says so, and that is asserted per case.

Three more in the same family, all "unknown reported as fine":

- The webhook signing secret was read only to set a boolean and then thrown
  away, while the result asserted the secret was in it. The API returns that
  secret exactly once and the webhook list never returns it again, so a watch
  set up this way left its owner permanently unable to verify a delivery
  signature, and told them otherwise. It is now returned as `delivery.secret`,
  and the sentence is tied to the value rather than to a flag about it.
- A test delivery whose body could not be read counted as a SUCCESS
  (`ok !== false`). It is now tri-state, and an unreadable answer says the
  target is unconfirmed.
- When the created monitor came back without an id, the re-point was skipped
  with no note while the result still reported a registered target.

### Added

- **`reddit_set_watch`: one call where standing up a watch took three.** It compiles a plain-words
  description into a monitor filter, reads the account's own plan capabilities, creates the monitor,
  then registers, points and test-fires an optional `deliver_to` webhook. The compiler is a set of
  regular expressions, not a model, so the same sentence always compiles to the same filter, and
  everything it derived comes back in `understood` and `compiled_filter` for a person to check. It
  reads `r/Name` subreddits, quoted phrases as keyword terms (two or more become an any-of set),
  `comments` / `posts and comments` as the match kind, terms after `except` or `ignoring` as
  exclusions, and `at least N upvotes` as a score floor.
  - **The two rules that need no round trip are checked locally.** A description anchored by neither
    a subreddit nor a keyword is refused with zero network calls, and `r/all` is dropped as Reddit's
    site-wide listing rather than sent to earn a `subreddit_reserved` 400.
  - **Plan awareness is a field read, not a guess.** `GET /api/reddit/monitor/list` is free and its
    `slots` object states the account's capabilities outright (`scoped_allowed`, `comments_allowed`,
    `sitewide_allowed`, the cadence floor and the distinct-subreddit allowance). On a plan without
    subreddit-scoped watches, a description that names subreddits and also carries a keyword is
    built over every subreddit instead, and the swap is reported; a description with no keyword has
    no equivalent, so it goes as written and the API answers for itself. An unreadable `slots`
    object rewrites nothing.
  - **Ordered for the failure mode.** The monitor is created before the webhook, because a monitor
    with no `webhook_ids` still delivers to every active webhook on the account, so a watch survives
    a failed webhook registration. The reverse order would strand a webhook pointing at nothing when
    the monitor hits a slot limit.
- **Three playbooks as MCP resources**, at `playbook://competitor-mention-watch`,
  `playbook://subreddit-audit` and `playbook://pain-point-mining`. Resources rather than tools
  because the protocol makes resources application-driven: a host reads one only when it is asked
  for by URI, and nothing is prefetched. Each is built only from calls this package already exposes,
  and a test checks every tool each playbook names against the live catalog, so a recipe cannot
  quietly start pointing at something that does not exist.
- **`reddit_explain`: where the rows you are holding came from.** Per completed call, the tool that
  made it, the endpoint, when the response arrived, how many seconds old that copy now is, the
  upstream request id and the response size. It reaches no endpoint: the ledger is in memory, holds
  the 20 most recent calls, starts empty and is scoped to one server, so one caller's endpoints and
  request ids never reach another's.
  - **It reports no cache age, because there is no cache.** The read path holds no response cache for
    customer reads, so every call is served live and the age that exists is the age of this
    session's copy of the rows, not of a stored row. The result says `response_cache: "none"` rather
    than implying a freshness guarantee nothing provides, and it points at the published retention
    table instead of restating a figure that would drift the day the table changes.

### Changed

- The README's monitoring note said monitors were "subreddit-scoped, posts-only" with "no
  all-of-Reddit keyword watch, no comment monitoring yet", and that a webhook needs an active plan.
  All three have been untrue since 2026-08-13 and the note ships in the npm tarball. It now
  describes the free entitlement, site-wide and comment watching, and the full `slots` object.
- The catalog test allows a `null` path for a local tool that reaches no endpoint, and for nothing
  else; a red test proves a non-local tool with no path, and a foreign prefix with or without a
  local handler, are still refused.
- The description gate audits resource metadata under the full matcher, and resource bodies for
  hidden text and external links. Full instruction phrasing stays OFF bodies deliberately: a
  description is injected at connect time and nobody chose it, a resource is read only when its URI
  is asked for, and a recipe that could not name the calls it is a recipe for would be useless.
- **A claim about the body gate was withdrawn, because it was measured and was false.** Its
  "adversarial steering" check shipped with five planted defects that were its own five regular
  expressions restated in English. An independent corpus of ten attacks, written attacks-first with
  the patterns never consulted, is caught **0 of 10**. That number is now asserted in the test, so
  the limit cannot rot into a capability nobody re-measured. The check is kept as a mechanical
  tripwire for literal subversion and encoded payloads, and the control that actually fits the risk
  is now in place: each playbook body's content hash is pinned, so no body can change without the
  test failing and a human reading the diff.

### No tool was added for the credit balance

`reddit_account_me` already returns `credits_remaining`, `credits_used` and `total_requests`, is
free, is not metered and is already named in the server instructions. A second tool over the same
endpoint would be a second name for one job and one more entry competing for attention in the
catalog, so there is none.

## 0.9.1 (2026-10-02)

- Feedback reports no longer ask for the user's words: `reddit_feedback_send` `details` is three
  bullets (What happened, Repro, Evidence), optionally after a one-line summary of the goal, and the
  server instructions match. No quote of the conversation is collected (Connectors Directory rule
  against extraneous conversation data).
- The description gate adds check (e) for conversation-data asks in descriptions and instructions,
  and check (d) refuses external links: https on our own or example hosts only, bare hosts on real
  TLDs, backslash authorities, emails, IP addresses and javascript:/data: schemes.

## 0.9.0 (2026-10-02)

### Fixed

- **reddit_post_visibility works again.** Its path was written
  `/api/reddit/post/:id/visibility`, which the client's path builder does not
  fill, so every call sent a literal `:id` and was refused with HTTP 400 (it
  had been broken since the tool shipped). It is now `{id}`, and a test fails
  if any tool path carries an unfillable `:param`.

### Changed

- **Tool descriptions state product facts only; guidance moved to the server
  instructions.** Every tool and parameter description now says what the tool
  returns, what it takes, what it costs and what its errors mean, and nothing
  else: no instructions to the model, no names of other tools, no hidden or
  encoded text. That is the rule the Claude connector directory's compliance
  attestation sets for tool descriptions. The guidance that was spread across
  them (which search or listing tool fits which question, how to get the Reddit
  session the home feed and the four private listings need, how to read a
  partial listing or a monitor's health, what a monitor update replaces, and
  the feedback drafting policy) now lives once in the server instructions,
  which every MCP client hands its model with the tool list. Tool names, input
  schemas, annotations and behaviour are unchanged. Measured with the new gate
  on 0.8.1: 24 of 44 tools named another `reddit_*` token and every tool
  carried at least one instruction-shaped phrase (most through shared
  parameter text such as the pagination cursor); on 0.9.0 both are zero.

### Added

- **`createServer({ inlineCredentials: false })` for remote hosts.** The
  default stays `true`, so a local `npx` install sees no change. With `false`,
  every tool whose input takes the caller's Reddit cookies or session proxy is
  not registered: `reddit_home_feed`, `reddit_user_upvoted`,
  `reddit_user_saved`, `reddit_user_hidden` and `reddit_user_gilded`. They are
  absent from `tools/list`, a call naming one fails without reaching the API,
  and the server instructions drop the sentence that points at them. The test
  is `takesInlineCredentials` in `src/tools.js`, which matches the known cookie
  arguments and any credential-shaped argument name, so a future cookie
  argument is hidden by default. `test/inline-credentials.test.mjs` proves the
  hosted listing has zero such tools while the default keeps all five.
- **`test/description-compliance.test.mjs`, part of `npm test`.** It lists the
  catalog the way a client receives it (`createServer` plus an in-memory MCP
  client) and fails if any tool or parameter description names another tool,
  matches a model-instruction pattern (should, do not, never, always, must,
  use ... instead, second person, sentence-initial imperatives and similar), or
  carries zero-width, bidi, tag or control characters or a base64- or
  hex-looking run. It also checks that the server instructions still carry the
  guidance that moved and stay within 2048 characters. Planted defects for all
  three checks are asserted in the same run, so a matcher that stops catching
  them fails rather than reporting a clean catalog.

## 0.8.1 (2026-09-30)

### Fixed

- **The README's tool counts match the catalog.** It said 34 tools (22 reads, 10
  monitor/webhook, 2 feedback); the server has shipped 44 since the feedback and
  account tools landed: 30 Reddit reads, 10 monitor/webhook management tools, 3
  feedback tools and `reddit_account_me`. No code change.

## 0.8.0 (2026-09-29)

### Added

- **Remote hosting.** `redditapis-mcp/server` exports `createServer`, and an
  `authHeaders` option authenticates calls with headers the host supplies
  instead of an API key, for a remote MCP endpoint that has already signed the
  caller in (a connected app over OAuth).

### Changed

- **A read rides out an API restart.** A read that gets the gateway's HTML
  502/503, or a refused connection, is retried after 3 and then 8
  seconds. The API's own JSON errors, gateway timeouts, DNS or TLS failures
  and every write are never retried, so a request the API may already have
  handled is not sent twice.

## 0.7.0 (2026-09-29)

### Added

- **Agent-actionable paywall.** A missing key, a rejected key (403 Invalid token)
  and an empty balance (402 Insufficient credits) now return a structured payload
  instead of a prose hint:
  `needs` (`account`, `valid_key` or `credits`), the exact page to send the user
  to (`action_url`: signup, API keys, or buy credits), and one sentence the
  agent can relay, both in the text and as `structuredContent`. An agent that
  runs out of credit mid-task can now tell the user where to top up and retry
  the same call. Other failures keep their existing hints, including a 402 for
  a monitoring plan or slot limit, which buying credits would not fix.
- The MCP SDK floor is pinned to ^1.29.0.

### Changed

- **Per-caller server state.** The server is now built by `createServer()` in
  `src/server.js`, which holds the API key and the last-failed-call record in
  its own closure instead of module globals. Under stdio nothing changes (one
  process, one caller); it is the prerequisite for serving the same tools
  remotely, where one process serves many callers. `src/index.js` is now only
  the stdio entry and the one place config is read from the environment.
  `test/per-caller-state.test.mjs` proves two servers in one process never
  share a key or a failure record.

## 0.6.1 (2026-09-11)

### Changed

- **The server instructions now ask for a control before an "ignored parameter" report.** A generic query on a score-ordered sort returns the site-wide listing, which reads exactly like a dropped parameter and is not one; a report with that title was sent on 2026-09-11 and needed a correction. The instructions now say: before drafting a report that a parameter is ignored or a field is empty, re-run with a distinctive value that could only match if the parameter was honoured, and with the phrase quoted, then title the report by what the control showed.
- **`prepublish-tenant-check` refuses a patch bump when the tool catalog grew.** It reads the published tarball from npm (the emitting system, never a recorded count), counts the catalog on both sides, and blocks a publish whose version is a patch over the published one while the catalog is larger. 0.6.0 was first cut as 0.5.4 with a new tool and only a reviewer caught it. Fails closed when npm cannot be read.

## 0.6.0 (2026-09-11)

A minor rather than a patch because a tool was added: anyone pinned to 0.5.x opts in rather than receiving it silently, the same rule the 0.5.0 and 0.4.0 entries below state.

### Added

- **`reddit_user_achievements`.** A user's public achievements, the trophies on their reddit.com/user/<name>/achievements page, with name, description, granted timestamp and icons. An account with none returns an empty list, so a zero count is a real answer.

### Changed

- **`reddit_search` no longer steers you into site-wide `sort=top`.** Reddit orders `top`, `new` and `comments` by that one number over a LOOSELY matched set (OCR image text and comments count, and the word "reddit" is in almost every large post), so a generic multi-word query with `sort=top` and no `subreddit` returned the site-wide viral listing rather than the topic. Measured 2026-09-11: `q=reddit api pricing`, `sort=top`, `t=year` returned r/MadeMeSmile at 107k upvotes and a bathroom remodel; `sort=relevance` on the same query returned API-pricing threads; the quoted phrase returned exact matches only; `q=pgvector` was on topic on any sort. The tool description and the `sort` enum text now say only `relevance` weights match quality and point at `sort=relevance` plus `sort_type=score`, a quoted phrase, or a `subreddit` scope. The worked example no longer models `sort=top`.

### Housekeeping

- The authoring repo had fallen behind the published package: 0.5.3 shipped from the org repo on 2026-09-06 without landing here, so `src/index.js` in this repo still exited on a missing key. That change and its test are now back in the authoring repo, and this release is cut from it.

## 0.5.3 (2026-09-06)

### Fixed

- **A registry scanner can now read the tool catalog without a key.** `src/index.js` used to `process.exit(1)` when `REDDITAPIS_KEY` was unset, so a directory that spawns the server to enumerate its tools got no answer to `initialize` and nothing from `tools/list`, and listed the server as uninspectable. Measured 2026-09-06 by speaking raw MCP stdio to the published 0.5.2 with an empty env. The server now warns and continues; a tool CALL with no key fails at the call with a clear message, and no `Bearer undefined` header is ever sent. Not a security relaxation: this is a stdio server, whoever spawns it already has local execution. Test: `test/scannable-without-key.test.mjs`. (This entry was written on 2026-09-11; the 0.5.3 release carried no changelog line.)

## 0.5.2 (2026-09-06)

### Added

- **`reddit_post_visibility`.** Is a post still publicly visible, or did it quietly stop being so? A removed Reddit post still returns when you fetch it by id, with its title and score, so asking the post does not answer the question. This fetches the post and then one page of its author's submitted listing and compares them, returning a verdict of `live`, `not_visible` or `undecidable` with a plain-language reason and a `confident` flag. It never says WHY a post is not visible: a moderator removal, an admin removal, a spam filter and an author who has hidden their post history are indistinguishable from outside, and only one of them is a removal. `undecidable` is a real answer, not a failure. Two upstream calls, billed as one request at $0.004.

## 0.5.1 (2026-09-06)

### Fixed

- **The npm package page was showing a description cut off mid-word.** `package.json` carried a 394-character description; npm stores at most 255 and truncates the rest without an error or a warning, so the visible end of the description on npmjs.com was the fragment `register/test/dele`. 139 characters were being silently discarded. Measured against `registry.npmjs.org` rather than guessed. The description is now 249 characters and ends as a sentence, and `scripts/prepublish-tenant-check.mjs` refuses to publish one that is over the bound or that does not end in a full stop, the second check being the one that catches a cut string regardless of its length.

## 0.5.0 (2026-09-06)

### Added

- **`reddit_home_feed`, the caller's own front page.** A shared account pool can never answer "what is on MY home feed", so this reads it with your own Reddit session, sent as headers rather than in the URL. Part of the same change that gave nine existing read tools an authenticated mode: send `x-reddit-session` and `x-reddit-loid` and a private, restricted or member-only subreddit is readable as the account that belongs there, instead of coming back empty. Send neither and the read is served anonymously from the pool exactly as before, so existing integrations are untouched.
- **`reddit_verify_comments`, verify up to a hundred comments in one call.**
- **`reddit_feedback_list`, find a report whose id you lost.** `GET /feedback` with cursor paging and a type filter, so a report you sent and did not record is still reachable.

### Fixed

- **A foreign-tenant token that `git push` shipped and `npm pack` did not.** The published tarball was clean, so this never reached a customer through npm, but the string was in the repo.
- The stuck-lock test used the wrong queue-directory env var and wrote to the real home directory instead of its fixture.
- `send` now releases the queue lock across the network, a 409 carries no hint, and a posted draft fails soft rather than stranding the queue.

### Why a minor rather than a patch

The catalog moved from 38 tools to 41. A client enumerating tools sees three it did not have, which is a capability change, so anyone pinned to 0.4.x opts in rather than receiving it silently.

### Note on the gap this closes

0.4.0 was published on 2026-09-04 and the registry served it unchanged for two days while HEAD moved 50 commits ahead. Because both the registry and the repo said `0.4.0`, every version-based freshness check read clean while the BYTES differed: `src/index.js`, `src/tools.js` and `README.md` all diverged, and customers running `npx redditapis-mcp` were enumerating 38 tools against a repo that shipped 41. Found by `ship-chain.sh`, which compares the published tarball to HEAD file by file rather than comparing version strings.

## 0.4.0 (2026-09-04)

### Added

- **`reddit_feedback_send` and `reddit_feedback_get`, report a bug or a gap to the redditapis.com team from inside the session you are already in.** Modelled on Claude Code's own feedback tool: the model drafts a report at a high-signal moment (a call failed in a way that is not your key, credits or a rate limit and you had to work around it; you asked for something no tool covers; a documented field came back empty or wrong; you were plainly frustrated with a result) into a local queue at `~/.redditapis/feedback-queue.json` (override with `REDDITAPIS_FEEDBACK_DIR`, at most 10 drafts), and nothing is sent until you review the queue and name the drafts to send. Each draft carries the last failing call's endpoint, status and request id, your MCP client's name and this package's version, filled in automatically, so a report is actionable without a follow-up. `reddit_feedback_send` takes `action` (`draft`, `list`, `send`, `discard`); `reddit_feedback_get` reads a sent report's status and the team's response. Both are free and need only your API key. The trigger list also ships as the server's MCP `instructions`, so a client that honours them nudges its model at the right moments, and every non-credential error body (anything but 401/402/429) now ends with a one-line pointer to the tool. This takes the catalog to 38 tools (34 documented in the table above plus the 4 cookie-authenticated user-history reads).
- **Catalog support for local handlers.** A tool may declare `local: "<handler>"` in `src/tools.js` and name its local-only args in `localArgs`; those args are consumed in this package and never sent to the API. `src/index.js` refuses to boot if a catalog entry names a handler it does not implement, and the catalog test pins that every `localArgs` entry is a real key of the tool's shape, so neither flag can turn into a silent passthrough.

### Fixed

- `test/smoke.mjs` asserted a tool count of 32 against a catalog of 36; it now derives the expected count from the catalog it lists.

## 0.3.0 (2026-08-16)

### Added

- **`exclude_subreddits` and `exclude_terms` on `reddit_monitor_add` and `reddit_monitor_update`.** Per-monitor subreddit exclusion for sitewide keyword watches, and term exclusion for every monitor. Published as a minor rather than a patch because a real capability was added; anyone pinned to 0.2.x opts in rather than receiving it silently. (This entry was written retroactively on 2026-09-04: the version shipped with no changelog line.)

## 0.2.0
- **10 new monitor/webhook management tools** (task #43), the first WRITES this
  catalog has ever carried. Unlike the reddit comment/vote/DM writes this MCP
  still excludes, these configure the caller's OWN redditapis.com account (an
  alerting subscription), never Reddit itself:
  - **`reddit_monitor_add`** / **`reddit_monitor_list`** / **`reddit_monitor_update`** /
    **`reddit_monitor_remove`** — create, list, update (pause/resume/re-filter/
    re-cadence), and permanently delete a monitor. Requires an active plan to
    create/update (monitoring has no free tier); reading your own list never does.
  - **`reddit_monitor_health`** — per-monitor delivered/failed/suppressed counts and
    whether the delivery ceiling has been hit.
  - **`reddit_monitor_deliveries`** — the actual Reddit posts a monitor's webhook
    has received, not just counts (task #47, the feature the operator asked for
    directly: "can they check which all posts their webhook has received").
  - **`reddit_monitor_webhook_create`** / **`reddit_monitor_webhook_list`** /
    **`reddit_monitor_webhook_test`** / **`reddit_monitor_webhook_delete`** —
    register a delivery target (secret shown once), list registered webhooks
    (secret never re-shown), send a one-off test delivery, and permanently
    delete one.
  - All 10 verified live end to end against production (real create/update/
    pause/resume/remove/re-add round trips, a real signed test delivery), not
    just unit-tested against a mock.
  - `remove`/`webhook_delete` are marked `destructive: true`; every write is
    `write: true`; every other tool remains a pure, `readOnlyHint: true` read.
  - Fixed two pre-existing drifts found while touching this file: the reported
    `VERSION` was hardcoded `"0.1.0"` while the package had shipped up to
    0.1.12 for months (now read live from package.json, so it can't drift
    again), and `test/tools.test.mjs` / `test/smoke.mjs` both hardcoded stale
    tool counts (12 and 11) against an actual catalog of 22 -- neither test
    file had been updated as the catalog grew.
  - Brings the tool count to 32 (22 reads + 10 monitor/webhook writes).

## 0.1.12
- reddit_search gains advanced filters applied to the returned page (the pullpush
  filter-power model): min_score/max_score, min_comments/max_comments, is_video,
  is_self, over_18, locked, stickied, spoiler, contest_mode, and sort_type
  (score/num_comments/created). Because filtering is post-hoc on a page, the
  response adds a meta object (fetched, returned, filtered_out); paginate with
  after to filter more. No price change ($0.002), no new endpoint.

## 0.1.11
- Two new read tools for subreddit governance (both $0.002, one upstream read each):
  - **`reddit_subreddit_moderators`** (`GET /api/reddit/sub/{name}/moderators`),
    a subreddit's moderator team: each moderator's username, id, mod permissions,
    flair text, and the time they were added. Returns a `moderators` list.
  - **`reddit_subreddit_wiki`** (`GET /api/reddit/sub/{name}/wiki/{page}`), a
    subreddit's wiki page by name and page: the page's markdown and HTML content,
    a may-revise flag, and the last revision's metadata. Returns a single object.
    The page may be multi-segment, for example index, rules, or config/sidebar.
  - Brings the published read-only tool count to 22.

## 0.1.10
- Three new read tools for community DISCOVERY (all $0.002, one upstream read each):
  - **`reddit_subreddits_popular`** (`GET /api/reddit/subreddits/popular`), browse
    the most-subscribed, trending subreddits right now, no keyword needed.
  - **`reddit_subreddits_new`** (`GET /api/reddit/subreddits/new`), browse the
    newest subreddits, the communities most recently created.
  - **`reddit_subreddits_default`** (`GET /api/reddit/subreddits/default`), browse
    Reddit's default front-page set of subreddits.
  - Each returns a `subreddits` list (same per-item shape as
    `reddit_subreddit_about`) plus an `after` cursor, and takes only `after` +
    `limit`. These BROWSE communities; `reddit_search_communities` SEARCHES by
    keyword. Brings the published read-only tool count to 20.

## 0.1.9
- Two new read tools (both $0.002, one upstream read each):
  - **`reddit_subreddit_rules`** (`GET /api/reddit/sub/{name}/rules`), a
    subreddit's posting rules: each rule's name, description, what it applies to
    (posts, comments, or all), violation reason, priority, and creation date,
    plus Reddit's site-wide rules. Check a community's rules before posting.
  - **`reddit_by_id`** (`GET /api/reddit/by_id/{fullnames}`) — bulk-fetch posts
    by comma-separated t3_ fullnames (up to 100) in one call. Same post shape as
    the subreddit listings. Hydrate ids you already have without a call per post.
  - Brings the published read-only tool count to 17.

## 0.1.8
- **`reddit_deep_comment_search`** gains a research mode: pass `group_by="author"`
  to get the distinct PEOPLE who mentioned your query (ranked by matching-comment
  count, then total score) instead of a flat comment list. Each author carries
  `comment_count`, `total_score`, the `subreddits` they matched in, and their
  `top_comment`. `max_authors` caps the people returned; `meta.authors_capped`
  flags a trim. `[deleted]` accounts are dropped. No price change (still $0.02).

## 0.1.7
- Three new read tools (all $0.002, one upstream read each):
  - **`reddit_user_submitted`** (`GET /api/reddit/user/{name}/submitted`) — a
    user's submitted POSTS, the sibling of `reddit_user_comments`. Same post
    shape as the subreddit listings.
  - **`reddit_subreddit_comments`** (`GET /api/reddit/sub/{name}/comments`), the
    subreddit NEW-COMMENT stream (every new comment across a community, not one
    post's thread). Same comment shape as `reddit_user_comments`.
  - **`reddit_subreddit_about`** (`GET /api/reddit/sub/{name}/about`), a
    subreddit's public metadata (title, public description, subscriber count,
    active-user count, creation date, type, NSFW flag). Returns a single object.
  - Brings the published read-only tool count to 15.

## 0.1.6
- `reddit_deep_comment_search` v1.1, driven by a customer report that there was
  no reliable way to expand a search past the first few posts:
  - **Pagination.** The response `after` cursor is now honoured on input — pass it
    back as `after` to expand the next batch of parent posts. Each call stays
    bounded, so a caller can page as deep as they want. (The cursor was previously
    returned but ignored.)
  - **`limit` cap raised 10 -> 25** parent posts per call.
  - **`max_comments`** optional cap on how many comments are returned; the
    highest-scored are kept.
  - Comments now come back **sorted by score** (highest first).
  - Honest completeness meta: `comments_matched` (found) vs `comments_returned`
    (after cap) vs `capped`, alongside `truncated`.
  - Matching now runs on the **visible comment text at word boundaries** (link
    URLs stripped), so a result always mentions the query where a reader can see
    it — fixes the false positives from matching inside link URLs / as substrings.

## 0.1.5
- Description honesty pass, three tool descriptions promised fields the live
  response does not return. All found by the new V-DESC gate
  (reconcile-description-shape.mjs), which probes EVERY tool against the live API
  and asserts no description claims a field the response lacks:
  - `reddit_search_media` claimed a `permalink`; the response carries `url`. Corrected.
  - `reddit_subreddit_posts` claimed `flair` and `media`; neither is in the
    `/posts` response (fields are title, author, upvotes, comments, permalink, url,
    text). Removed.
  - `reddit_post` claimed `body/selftext` and `media`; `/post/{id}` returns `text`
    (no `body`, no `selftext`, no `media`). Corrected to `text`.

## 0.1.4
- New tool `reddit_deep_comment_search`. Where `reddit_search_comments` returns
  the parent posts (Reddit's comment search never hands back the comment), this
  returns the ACTUAL matching comments with body, score, author, a comment-deep
  permalink, and the parent post. It fetches each matching post's comment tree
  and filters the bodies. Premium call (`limit` = parent posts to expand, 1-10).
  Best-effort: a deleted or deeply-nested comment may be missed. Also cross-links
  the two tools in their descriptions.

## 0.1.3
- `reddit_search_comments` description no longer overpromises. It previously
  claimed to "Return matching comments with author, body, score" and to find
  "opinions/answers buried in threads", but the endpoint returns PARENT POSTS,
  not comment objects: Reddit's comment search is a MODE that matches comment
  text and hands back the t3 posts, and does not expose which comment matched or
  its body. The openapi spec already said this; the MCP tool description and the
  README table had drifted and still promised comment bodies/scores the response
  never contained. A customer relied on the old text and reported it as a bug.
  The description now states the real behaviour. No API surface change.

## 0.1.2
- `reddit_search` and `reddit_search_comments` now describe the `t` time window
  accurately. Unlike a subreddit listing, search applies `t` to the `relevance`
  and `top` sorts as well, and when it is omitted Reddit defaults to `all` — so a
  broad relevance query surfaces old high-upvote posts that only loosely match.
  The tool description now says so, which materially changes the queries an agent
  writes. No API surface change.

## 0.1.1
- Corrected package metadata.


## 0.1.0
- Initial release: 11 read tools over the redditapis.com API (subreddit listings,
  post/comment/community/user/media search, comment tree, subreddit top posts,
  user profile + comments). Stdio transport, Bearer auth, per-request timeout.
