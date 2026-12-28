# FolioMuse MCP compatibility plan
**Status:** local implementation and reference SDK-tested; client-specific setup instructions below are proposed verification steps, not evidence of successful connection to every client. No live endpoint, client account, configuration file, OAuth service, or payment provider was accessed or modified in preparing this plan.

## 1. Actual FolioMuse transports and endpoints

- Canonical intended public Streamable HTTP endpoint: `https://foliomuse.attafii.dev/api/mcp` (use after the reviewed deployment is live).
- Local developer endpoint: `http://localhost:3000/api/mcp` or `http://127.0.0.1:3000/api/mcp`, only in nonproduction mode and with the isolated database. A production build on an arbitrary localhost port is intentionally rejected by the origin guard. For approved HTTPS staging, set server-only `MCP_ALLOWED_ORIGIN` to the exact HTTPS origin without a trailing slash.
- The HTTP endpoint uses the official TypeScript MCP SDK, stateless POST, JSON responses, JSON-RPC 2.0 framing, no bulk JSON-RPC batches and no SSE GET stream. A client's optional GET/SSE session attempt may receive 405; test the client rather than adding a fake SSE shim. POST Accept should allow both application/json and text/event-stream. Origin and host checks reject unknown origins and mismatched hosts.
- Local stdio transport: `npm run mcp`, which invokes `tsx src/mcp/server.ts`. Start from an isolated checked-out repo with dependencies installed and authorized fixture database configuration. Never distribute database credentials, real API tokens, or direct database access as a connector install recipe. Stdio is a developer/testing transport; the public remote endpoint is the user-facing installation.
- Both transports register the same tool factory and validated schemas. None of these tools writes to FolioMuse data or calls an external AI provider. There is no checkout, account-authenticated tool, or paid tool in this public read surface.

## 2. Available tools
| Name | Inputs | Result and limits |
|---|---|---|
| search_portfolios | optional q (120 chars), role (20), tag (40), limit (1–25) | Eligible attributed metadata, source links and safe screenshot references. Limit default 10. |
| get_portfolio_reference | id (1–64 chars) | One public eligible portfolio DTO: provenance, section presence, curated strengths, metadata and related examples. Unknown or hidden references return not_found_or_not_public. |
| list_section_patterns | empty arguments | Bounded sample, up to 500 eligible derivation-permitted section records. R2 floor requires at least 3 items and 2 distinct creators; below-floor examples are withheld. |
| recommend_portfolios_for_resume | resumeText (20–8,000 chars), limit (1–25) | Metadata-only relevance scoring against up to 500 eligible recent items. No external LLM. Users should provide a role/skills summary rather than a full résumé with personal details. |

All results include a reference-and-derive note. Original creator material is not a template or license to copy. Do not return raw DOM, full source, downloadable copied designs, private claimant data, unverified data, or removed/quarantined portfolios. The founder's homepage feature is not a recommendation ranking signal.

## 3. Client installation guides (public endpoint)

Use the exact canonical HTTPS endpoint when release verification is complete; local fixture URLs are for developer testing only. Do not assume all editions/plans allow MCP.

### Claude Code
Official docs support remote HTTP and local stdio. For remote testing in a user-approved terminal:
```sh
claude mcp add --transport http foliomuse https://foliomuse.attafii.dev/api/mcp
```
Review installed scope and tool permissions before using. Run the client's MCP list/status check; ask it to search a profession, inspect a returned ID and provide attributed references. Do not enable unrelated tools.
Source: [Claude Code agent SDK MCP](https://code.claude.com/docs/es/agent-sdk/mcp).

### Cursor
Add an HTTP MCP server using the editor's MCP settings or its supported mcp.json configuration:
```json
{"mcpServers":{"foliomuse":{"url":"https://foliomuse.attafii.dev/api/mcp"}}}
```
Reload/start the connector and confirm the actual four tool names. Do not globally overwrite existing client configuration.
Source: [Cursor MCP guide](https://cursor.com/guides/coding-agent-mcp).

### VS Code / GitHub Copilot
In VS Code's Agent Customizations / MCP Servers, add **HTTP**, then the canonical endpoint. Example native VS Code configuration, in its supported mcp.json context:
```json
{"servers":{"foliomuse":{"type":"http","url":"https://foliomuse.attafii.dev/api/mcp"}}}
```
Confirm activation and tool availability in the selected agent harness. For Copilot CLI, where installed and supported:
```sh
copilot mcp add --transport http foliomuse https://foliomuse.attafii.dev/api/mcp
```
This is distinct from GitHub-hosted connectors and policy-restricted Copilot environments. Follow each host's configuration format.
Sources: [VS Code MCP setup](https://code.visualstudio.com/docs/agent-customization/mcp-servers), [VS Code MCP configuration](https://code.visualstudio.com/docs/agents/reference/mcp-configuration), [GitHub Copilot CLI reference](https://docs.github.com/en/copilot/reference/copilot-cli-reference/cli-command-reference).

### ChatGPT custom MCP plugin / developer mode
The official workflow is to enable the applicable developer/custom plugin capability in authorized account/workspace settings, create a custom connection to the public Streamable HTTP endpoint (or approved Secure MCP Tunnel to a private fixture server), install and test the connector in a new conversation. Use the no-auth public read endpoint when supported. Required settings and availability depend on the account and workspace. OAuth discovery and tool security metadata are future work for protected account tools, not currently implemented. Public app submission requires a reachable HTTPS endpoint and separate review. Do not advertise the integration in a store before that process is complete.
Sources: [Connect and test your plugin](https://developers.openai.com/plugins/deploy/connect-chatgpt), [Add a custom MCP server](https://developers.openai.com/api/docs/guides/custom-mcp-server).

## 4. Automated and real-client compatibility gates

Run the existing safe test suite with fixture dependencies; clear or ensure absence of live DATABASE_URL before DB-gated tests:
```sh
node node_modules/vitest/vitest.mjs run --no-cache src/mcp/__tests__/http.test.ts src/mcp/__tests__/mcp-tools.test.ts
```
The HTTP test uses the real official SDK Client and StreamableHTTPClientTransport with an injected fixture repository. Check actual counts from current output; DB-gated test skips must be reported, not counted as successful integration tests. The SDK test currently establishes initialize, tools/list, search tool call, invalid schema, bad origin/host, >64KiB rejection, batch rejection, and unsupported GET 405. Verify other 3 tools against synthetic fixture data as well, with no production connections. Exercise the stdio handshake using official SDK client/Inspector and disposable database. Verify stderr diagnostics do not corrupt stdout protocol.

| Gate | Required evidence |
|---|---|
| Protocol | SDK client initializes, lists exactly 4 tools, validates schemas, calls all four, correlates JSON-RPC response IDs, handles notifications and unknown tool/method. |
| Interoperability | MCP Inspector plus separately recorded versions of Claude Code, Cursor, VS Code/Copilot and ChatGPT custom developer connection that are actually available. Test remote and stdio only where respective client supports them. |
| Eligibility | Known suspended/archived/duplicate/below-threshold/expired consent/effective removal references absent in search, lookup, recommendations and patterns. Pending unverified rights request remains public until reviewed. |
| Bounds | >64KiB request, batches, too-long query/ID/résumé, limit=0/26, malformed JSON and forbidden host/origin rejected; no database work on rejected calls. |
| Quotas/operations | Current HTTP per-IP request limiter is process-local (30/minute as configured in RATE_LIMITS), not durable across deployment instances. Require trusted ingress, durable atomic per-subject and global tool budgets before broad distribution or billing; 429 Retry-After and observability must work. Test bursts across separate instances; no raw IP, prompt or token logs. |
| Security/privacy | Read-only, no external AI call, no embedded secrets, no private notes/claimant info, no user- or model-controlled upstream calls. Resume tool instructions explicitly discourage disclosing personal contacts or secrets. |
| Faults | DB unavailable/errors, malformed request, invalid credentials (future protected MCP), unavailable service, controlled timeout and useful structured error—not silent fake data. |
| Documentation | Configuration examples correspond to the real current endpoint, installed tool names and client formats. Record pass/skip/unsupported per client and version; do not claim universal support. |

Suggested smoke prompts: "Find 3 minimalist frontend portfolios; include attributed references." "Inspect the first returned portfolio without copying its layout or wording." "List patterns with evidence floors." "Using my public skills summary (React, TypeScript, test automation), find relevant portfolio examples; do not use my private résumé." Test empty, invalid and quarantined IDs too.

## 5. Free public access and future protected Pro tools
Keep the public gallery and these four read tools available without mandatory login. Apply durable quotas/abuse controls while maintaining a simple connector install. Proposed pilot quota (subject to measured use and costs): anonymous 30 tool calls/day, account Free 100/day, Pro larger finite quotas. Never say unlimited. External AI guidance uses a separate opted-in and globally capped chat route; public MCP cannot bypass it.

Protected account tools (such as reading a user's private boards, saving curated references, advanced review workflows) are a separate product step. Use a maintained OAuth authorization server with PKCE, resource/audience-bound tokens and explicit scopes; implement protected resource metadata, authorization server discovery and standards-compliant WWW-Authenticate challenges. Verify token signature, expiry, issuer, audience and permissions on each request; never accept account/plan claims provided by client arguments. Keep user work private and read-only until a write tool is deliberately built with distinct scopes and confirmation. Avoid a homegrown API key as a claim of universal MCP client OAuth compatibility. Add no paid or protected tool until authentication, subscription entitlements and quota enforcement pass staging with real providers.

Source: [MCP authorization specification](https://modelcontextprotocol.io/specification/2026-07-28/basic/authorization).

## 6. Release sequence
1. Keep existing transparent free implementation and reference SDK test green; verify deterministic catalog eligibility and no fake ratings.
2. Run staging fixture client matrix, get explicit deployment approval, verify canonical public route without exposing private data.
3. Add durable throttling and monitoring before inviting a large audience. Publish concise docs and mark exact tested clients/versions.
4. Introduce authenticated private boards and plan limits independently of billing.
5. Only after validated customer demand and merchant/provider approval, configure real payments and protected OAuth tools. Re-test interoperability and authorization including expiry/revocation, account isolation and cancellation/downgrade.

**No live MCP execution, client configuration modification, account creation, or payment action was performed for this document.**
