# Development log

Daily record of what changed in MaintainIQ Intake, why, and what to understand about it.
Each entry ends with interview practice questions.

---

## 2026-11-30 — Review audit: original report vs. AI suggestion vs. final value

### What changed

| Area | Change | Files |
|---|---|---|
| Feature | New review audit: for each of the 10 editable fields, the AI suggestion, the final value and whether it was Accepted or Changed. Shown as a table on the verified-record screen with a count ("2 of 10 fields changed by reviewer") | `src/utils/reviewAudit.js`, `src/components/WorkRequestSuccess.jsx` |
| Feature | The operator's original report is kept and shown read-only on the review screen and in the audit, so each suggestion can be checked against what was actually said | `src/App.jsx`, `src/components/WorkOrderReview.jsx` |
| Export | JSON record gains `originalReport` and `reviewAudit`; main CSV gains an `Original Report` column (18 columns); new **Download audit CSV** (`WR-xxxxxxxx-audit.csv`, one row per field) with the same quoting and formula-injection protection | `src/utils/exportWorkRequest.js` |
| Bug fix | A field was marked "Edited" as soon as anything was typed, even if the value was changed back. "Edited", the counter and `humanEditedFields` are now derived from comparing the current value with the AI suggestion (spaces at the ends ignored) | `src/components/WorkOrderReview.jsx` |
| UX fix | "Back to request" used to clear the report text; the intake screen now starts with the previous report | `src/components/WorkRequestIntake.jsx`, `src/App.jsx` |
| Tests | 21 new client tests (audit rules, review payload, audit table, audit CSV, back-and-forth flow). Total 121 | `src/__tests__/*` |
| Docs | README (feature section, export list, screenshots 06–07, refreshed 03), ARCHITECTURE (diagram, lifecycle, data model, 3 decisions) | `README.md`, `docs/` |

### Key concepts

**Why an audit of AI suggestions.** The AI only *suggests* fields; a person confirms them. Without a record of what the model said, nobody can later tell whether a wrong priority came from the AI or from the reviewer. Keeping "suggested vs. final" per field makes human oversight visible and gives data to improve the prompt (e.g. "location is corrected in most requests").

**Derived state instead of tracked state.** The old code kept a list of edited fields and added a name on every keystroke — it could never remove one, so it drifted from reality. Now the component keeps only the original suggestion and the current form values, and *computes* the audit with `useMemo`. One source of truth feeds the badges, the counter, the payload and the export, so they can't disagree.

**Normalising before comparing.** Values are trimmed and missing values become `""` before comparison, so "Line 2 " and "Line 2" are the same. The same rule is used for what gets stored.

**Long-format CSV.** The audit CSV has one row per field (Request ID, Field, AI Suggestion, Final Value, Changed) instead of 30 extra columns on the main row. Long format is what spreadsheets and Power BI handle best: filter `Changed = Yes`, or pivot by Field to see which fields are corrected most.

**Backward compatibility.** The success screen and the audit CSV handle a record with no `reviewAudit` (e.g. an older exported file): the table and button are hidden, and the CSV has only its header.

### Verified today
- `npm run lint` passes
- `npm test`: 121/121 passing (59 server + 62 client)
- `npm run build` succeeds
- Production build served locally by the real Express app with the Gemini call replaced by a fixed, fictional analysis; in Chromium: corrected Location and filled in a blank Affected asset → both marked Edited, counter 2, audit table showed 2 Changed / 8 Accepted with "Blank" for the empty suggestion. Screenshots 03, 06 and 07 captured from that run

### Practice questions
1. Why store the AI's suggestion separately from the reviewer's final value? Who would use that audit?
2. The old "Edited" tracking added a field on every keystroke. What was wrong with that, and why is deriving it with `useMemo` better?
3. Why are values trimmed before comparing? What else might you normalise (case, repeated spaces) and what is the risk?
4. Why is the audit CSV one row per field instead of extra columns on the main CSV?
5. The audit lives only in the browser and exported files. What would you change to make it trustworthy for compliance (storage, who can edit it, timestamps)?
6. How would you use the audit data to measure whether the AI prompt is getting better?

---

## 2026-11-27 — Rate limiting, structured logging and request IDs

### What changed

| Area | Change | Files |
|---|---|---|
| Reliability / cost | `POST /api/intake/analyze` is limited per client (default 10 requests/minute, `RATE_LIMIT_MAX`, `RATE_LIMIT_WINDOW_MS`). Over the limit: `429` + `Retry-After`, and Gemini is not called | `server/rateLimiter.js`, `server/app.js` |
| Reliability | `TRUST_PROXY` setting so the limiter sees the real client IP behind Render's proxy, without letting clients spoof `X-Forwarded-For` when no proxy is configured | `server/app.js` |
| Observability | Every API request gets an ID (`X-Request-Id` header) and one JSON log line: method, path, status, duration. Failures log the error type and provider status | `server/logger.js`, `server/app.js`, `server/index.js` |
| Privacy | Logs use an allow-list of fields; report text, bodies, query strings, headers and keys are never written. Error *messages* are no longer logged because they can echo user input | `server/logger.js`, `server/app.js` |
| Bug fix | Malformed JSON and bodies over 20 kB returned Express's HTML error page; they now return JSON `400` / `413` | `server/app.js` |
| UX | The intake screen says "Too many requests. Please wait N seconds and try again." instead of a generic failure | `src/services/intakeService.js`, `src/components/WorkRequestIntake.jsx` |
| Tests | 44 new tests (33 server, 11 client). Total 100 | `server/__tests__/rateLimiter.test.js`, `server/__tests__/logger.test.js`, `server/__tests__/app.test.js`, `src/__tests__/intakeService.test.js`, `src/__tests__/WorkRequestIntake.test.jsx` |
| Docs | README (feature section, settings table, API status codes, Render setting, screenshot 05), ARCHITECTURE (diagram, lifecycle, decisions) | `README.md`, `docs/` |

### Key concepts

**Why rate-limit this endpoint.** Every analyze call spends paid AI quota. Without a limit, one script could use the whole quota in minutes and the app would stop working for everyone. The limiter runs *before* validation, so even invalid requests are counted.

**Fixed-window algorithm.** For each client IP we store `{ count, resetAt }`. The first request starts a 60-second window; each request adds 1; when `count > max` we reject until `resetAt`. Simple and predictable. Weakness: a client can send `max` requests at the end of one window and `max` at the start of the next (up to 2× in a short burst). A sliding window or token bucket smooths that out.

**429 and Retry-After.** `429 Too Many Requests` is the HTTP status for "slow down". `Retry-After: 45` tells the client how many seconds to wait; the React screen shows that number. `RateLimit-Limit / -Remaining / -Reset` headers let a client see its budget before it is blocked.

**Trust proxy.** Behind Render's proxy, every request's direct IP is the proxy, so all users would share one bucket. `X-Forwarded-For` carries the real IP, but a client can also type that header themselves. So we only trust it when `TRUST_PROXY=1` says a proxy is really there; a test proves a client can't dodge the limit by inventing addresses otherwise.

**In-memory store trade-off.** The counts live in a `Map` inside the Node process. That is fine for one instance, resets on restart, and is cleaned up when it reaches 1,000 clients. With two or more instances each would count separately — the fix would be a shared store like Redis.

**Structured logging.** A log line like `{"level":"warn","event":"request.completed","status":429,...}` can be filtered by field in any log tool (e.g. "all 502s in the last hour"). Plain-text logs can only be searched.

**Request ID (correlation ID).** A unique ID per request, returned to the browser in `X-Request-Id` and written on every log line for that request. If a user reports "it failed", the ID finds exactly what happened. An incoming ID from a load balancer is reused only if it looks safe, so nobody can inject fake log text.

**Log only what you need.** Maintenance reports can mention names, rooms and incidents. Logging an allow-list of fields (not whole objects or error messages) means the log can't leak that data, and a test checks the report text never appears.

**Testing time without waiting.** The limiter takes a `now()` function. Tests pass a fake clock and move it forward 60 seconds instantly instead of sleeping.

### Verified today
- `npm run lint` passes
- `npm test`: 100/100 passing (59 server + 41 client)
- `npm run build` succeeds
- Production server run locally with `RATE_LIMIT_MAX=2`: requests 1–2 passed the limiter (502 because the local key is fake and the AI call cannot reach the network), request 3 returned `429` with `Retry-After: 60`; health check stayed `200`; malformed JSON returned JSON `400`; stdout showed one JSON line per request with matching request IDs and no report text
- Screenshot 05 captured from the production build with `RATE_LIMIT_MAX=1`

### Practice questions
1. Why is the rate limiter placed before input validation, and why isn't the health check limited?
2. Explain the fixed-window algorithm. What is its burst weakness, and what would you use instead?
3. What does `TRUST_PROXY` do, and how could a user bypass the limit if it were always on?
4. What would break if you ran three instances of this server, and how would you fix it?
5. What is a request ID for, and why does the server refuse some incoming `X-Request-Id` values?
6. Why does the server log the error's type but not its message?

---

## 2026-11-26 — JSON/CSV export, frontend tests, architecture doc

### What changed

| Area | Change | Files |
|---|---|---|
| Feature | Verified record can be downloaded as JSON or CSV (one header row + one data row, 17 columns) named after the request ID | `src/utils/exportWorkRequest.js`, `src/components/WorkRequestSuccess.jsx` |
| Security | CSV cells that start with `=`, `+`, `-` or `@` are prefixed with `'` so a spreadsheet won't run them as formulas | `src/utils/exportWorkRequest.js` |
| UX | "Copy JSON" now confirms success, or explains what to do when the browser blocks the clipboard (it previously failed silently) | `src/components/WorkRequestSuccess.jsx` |
| Bug fix | Review dropdowns were missing "Fire and Life Safety" and "Fire and Life Safety Technician", which the server accepts. A valid value from the server was shown as a different option. Allowed values now come from one shared module used by both the Zod schema and the form | `shared/workRequestOptions.js`, `server/workRequestSchema.js`, `src/components/WorkOrderReview.jsx`, `Dockerfile` |
| Tests | Client test project (jsdom + React Testing Library + user-event): 30 new tests across 5 files. Total 56 | `src/__tests__/*`, `src/test/*`, `vitest.config.js` |
| Docs | `docs/ARCHITECTURE.md` (diagram, lifecycle, data model, decisions), README screenshots, export and testing sections, "How this was built" | `docs/`, `README.md` |

### Key concepts

**Vitest projects.** One `vitest.config.js` defines two projects: `server` runs in Node, `client` runs in jsdom (a simulated browser DOM). `npm test` runs both, so CI checks everything with one command.

**React Testing Library.** Tests find elements the way a user would — by label text or button name (`getByRole("button", { name: "Download CSV" })`) — instead of CSS classes. If a label or button name changes, the test fails, which also catches accessibility regressions.

**Mocking at the boundary.** Component tests replace only the edges: `analyzeWorkRequest` (the API call), `fetch`, `navigator.clipboard` and the file download. Everything in between — state, validation, payload building — runs for real.

**Regression test.** The dropdown test was run against the old component and failed, then passed after the fix. That proves the test actually detects the bug.

**CSV escaping (RFC 4180).** A cell containing a comma, quote or line break must be wrapped in quotes, and quotes inside it doubled (`"` → `""`). Otherwise "Building A, Room 204" would split into two columns.

**CSV injection.** If a user types `=HYPERLINK(...)` as a location and someone opens the CSV in Excel, Excel runs it as a formula. Prefixing with `'` makes it plain text.

**Blob download.** `new Blob([...])` + `URL.createObjectURL` creates a temporary in-browser file; a hidden `<a download>` link is clicked and the URL is released. No server round trip or storage.

**Single source of truth.** The same list of allowed values feeds the server's validation and the browser's dropdowns, so they can't drift apart again.

### Verified today
- `npm run lint` passes
- `npm test`: 56/56 passing (26 server + 30 client)
- `npm run build` succeeds
- Regression test fails on the previous `WorkOrderReview.jsx` and passes with the fix
- Production build run locally with a fake analyzer; a real Chromium download produced `WR-xxxxxxxx.csv` with the expected header and quoted location; screenshots captured from that run

### Practice questions
1. Why do the component tests fake `analyzeWorkRequest` and `fetch` but not the review form's state?
2. What is CSV injection, and how does the export prevent it?
3. How would "Building A, Room 204" break a CSV without quoting, and what does RFC 4180 say to do?
4. What was the dropdown bug, how did you prove the fix, and how does the shared module stop it recurring?
5. Why generate the export in the browser instead of adding a server endpoint? When would you move it to the server?

---

## 2026-11-26 — Tests, CI, Docker and two bug fixes

### What changed

| Area | Change | Files |
|---|---|---|
| Cleanup | Removed 5 empty files and ~180 lines of unused rule-based code left over from before Gemini was added | `src/utils/*`, `src/components/{ConfidenceBadge,MissingFieldsAlert,SafetyAlert}.jsx`, `src/services/intakeService.js` |
| Lint | ESLint failed with 14 errors. Fixed: server files now use Node globals (`process`), unused variables removed | `eslint.config.js`, `server/workRequestSchema.js` |
| Structure | Split the server into `app.js` (builds the Express app) and `index.js` (starts it). Moved input checks into `validation.js` | `server/app.js`, `server/index.js`, `server/validation.js` |
| Bug fix | Safety keywords matched inside other words, so "firewall" or "unsafely" could trigger a hazard. Now uses whole-word regex (`\b`) | `server/safetyRules.js` |
| Bug fix | On failure the API returned the raw error message (e.g. Zod schema errors) to the browser. Now logs it on the server and returns a generic 502 | `server/app.js` |
| Status codes | Missing API key → 503 (service unavailable) instead of 500; model failure → 502 (bad gateway); unknown `/api` route → JSON 404 | `server/app.js` |
| Tests | 26 tests with Vitest + Supertest across 4 files | `server/__tests__/*` |
| CI | GitHub Actions: lint → test → build, then Docker build | `.github/workflows/ci.yml` |
| Docker | Two-stage Dockerfile, non-root user, health check | `Dockerfile`, `.dockerignore` |

### Key concepts

**Why split `app.js` from `index.js`?** If the file that defines routes also calls `app.listen()`, importing it in a test starts a real server on a port. `createApp()` returns the app without listening, so Supertest can send requests to it in memory. This is the "app factory" pattern.

**Dependency injection.** `createApp({ analyze, isConfigured })` takes the Gemini function as a parameter. Production uses the real one by default; tests pass a fake (`vi.fn()`), so tests are fast, free and don't need an API key or internet.

**`\b` word boundaries.** `\bfire\b` matches "fire" only when it isn't part of a longer word. `escapeRegExp` makes sure keywords containing characters like `.` or `(` are treated literally.

**Why hide error messages?** Internal errors can expose library names, file paths or schema details that help an attacker and confuse users. Log details server-side; show users a safe message.

**502 vs 503 vs 500.** 500 = our own code failed. 502 = an upstream service we depend on (Gemini) returned something bad. 503 = the service is temporarily unavailable (here: not configured).

**Two-stage Docker build.** Stage 1 has dev tools (Vite) to build the frontend. Stage 2 copies only the output and production dependencies, giving a smaller image with less attack surface. `USER node` avoids running as root.

**CI pipeline.** Every push and pull request runs the same checks in a clean machine, so "works on my laptop" problems get caught before merging.

### Verified today
- `npm run lint` passes (was 14 errors)
- `npm test`: 26/26 passing
- `npm run build` succeeds
- Production server started locally; `/api/health`, `/` and input validation responded correctly
- Docker build not yet run (no Docker daemon in the build environment); CI will build it on first push

### Practice questions
1. Why does the test suite not need a Gemini API key?
2. What would happen to "The firewall is down" with the old safety-rule code, and why?
3. Why does the API return 502 instead of the actual error message when Gemini fails?
4. What does each stage of the Dockerfile do, and why not use one stage?
5. What runs in the CI workflow, and in what order?
