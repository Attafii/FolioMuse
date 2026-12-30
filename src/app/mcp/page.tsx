import type { Metadata } from "next";

import Link from "next/link";
import { mcpProductionReady } from "@/lib/public-mcp-quota";
import { SITE_URL } from "@/lib/public-site";

export const metadata: Metadata = {
  title: "Portfolio MCP Server and Connection Guide",
  alternates: { canonical: "/mcp" },
  openGraph: { title: "Portfolio MCP Server | FolioMuse", siteName: "FolioMuse", description: "Connect a compatible AI client to read-only portfolio search and attributed references.", url: "/mcp", images: [{ url: "/api/og", width: 1200, height: 630, alt: "FolioMuse portfolio inspiration gallery" }] },
  twitter: { card: "summary_large_image", title: "Portfolio MCP Server | FolioMuse", description: "Connect compatible AI clients to read-only portfolio discovery tools.", images: ["/api/og"] },
  description:
    "Read-only portfolio discovery through Model Context Protocol, with setup instructions for supported AI clients.",
};

export const dynamic="force-dynamic";
export default function McpPage() {
  return (
    <main className="mx-auto flex w-full max-w-4xl flex-col gap-8 px-4 py-12 sm:px-6 lg:px-8">
      <header className="space-y-3">
        <p className="font-mono text-xs uppercase tracking-[0.18em] text-muted-foreground">MCP Server</p>
        <h1 id="mcp-heading" className="font-display text-3xl font-semibold tracking-tight sm:text-4xl">FolioMuse MCP: connect your AI tools</h1>
        <p className="max-w-[65ch] leading-relaxed text-muted-foreground">The Model Context Protocol (MCP) lets compatible AI clients search FolioMuse&apos;s eligible portfolio references, read attribution, request aggregated patterns and match roles. The endpoint is read-only and cannot edit, export or publish a portfolio.</p>
        <Link href="/browse" className="inline-block text-sm font-medium text-primary underline">Browse curated portfolios</Link>
      </header>

      {!mcpProductionReady()&&<p role="status" className="rounded-lg border border-border bg-muted p-4 text-sm">Public MCP access is staged for launch. The connection guide is available now; the endpoint requires deployed abuse protection before it accepts public requests.</p>}
      <div className="grid grid-cols-1 gap-6 md:grid-cols-2">
        {/* Endpoint info */}
        <div className="rounded-xl border border-border bg-card p-6">
          <h3 className="font-display text-lg font-semibold">Endpoint</h3>
          <div className="mt-4 space-y-3">
            <div>
              <p className="text-xs font-medium uppercase tracking-wide text-muted-foreground">
                URL
              </p>
              <code className="mt-1 block select-all break-all rounded bg-muted px-3 py-2 text-sm">
                {SITE_URL}/api/mcp
              </code>
            </div>
            <div>
              <p className="text-xs font-medium uppercase tracking-wide text-muted-foreground">
                Protocol
              </p>
              <p className="mt-1 text-sm">MCP streamable HTTP (SDK-negotiated)</p>
            </div>
            <div>
              <p className="text-xs font-medium uppercase tracking-wide text-muted-foreground">
                Method
              </p>
              <p className="mt-1 text-sm">Stateless POST (JSON-RPC)</p>
            </div>
          </div>
        </div>

        {/* Available tools */}
        <div className="rounded-xl border border-border bg-card p-6">
          <h3 className="font-display text-lg font-semibold">Available Tools</h3>
          <div className="mt-4 space-y-4">
            <div className="rounded-lg bg-muted/50 p-3">
              <p className="font-mono text-sm font-medium">search_portfolios</p>
              <p className="mt-1 text-xs text-muted-foreground">
                Search the gallery by q, role, or tag
              </p>
            </div>
            <div className="rounded-lg bg-muted/50 p-3">
              <p className="font-mono text-sm font-medium">get_portfolio_reference</p>
              <p className="mt-1 text-xs text-muted-foreground">
                Get an attributed, safe portfolio reference
              </p>
            </div>
            <div className="rounded-lg bg-muted/50 p-3">
              <p className="font-mono text-sm font-medium">list_section_patterns</p>
              <p className="mt-1 text-xs text-muted-foreground">
                List eligible aggregated section patterns and R2 floor
              </p>
            </div><div className="rounded-lg bg-muted/50 p-3"><p className="font-mono text-sm font-medium">recommend_portfolios_for_resume</p><p className="mt-1 text-xs text-muted-foreground">Rank up to 500 recent eligible references using your résumé text. Omit private contact information and secrets; no external AI provider is used.</p></div>
          </div>
        </div>
      </div>

      <section aria-labelledby="connect-client" className="space-y-4">
        <div>
          <h2 id="connect-client" className="font-display text-2xl font-semibold">Connect your AI client</h2>
          <p className="mt-2 text-sm leading-relaxed text-muted-foreground">
            Use the canonical HTTPS endpoint when public access is enabled. These instructions follow each client’s published MCP setup; compatibility depends on your client version, account and workspace policies. The reference SDK has passed fixture tests and bounded live calls; not every client has been independently tested.
          </p>
        </div>
        {[
          {
            title: "Claude Code",
            description: "Run this command in a terminal. Review the connection and tool permissions before using it.",
            code: `claude mcp add --transport http foliomuse ${SITE_URL}/api/mcp`,
            href: "https://code.claude.com/docs/es/agent-sdk/mcp",
          },
          {
            title: "Cursor",
            description: "Add a server in the MCP settings or merge this entry into your supported mcp.json configuration. Keep existing servers.",
            code: JSON.stringify({ mcpServers: { foliomuse: { url: `${SITE_URL}/api/mcp` } } }, null, 2),
            href: "https://cursor.com/guides/coding-agent-mcp",
          },
          {
            title: "VS Code / GitHub Copilot",
            description: "In Agent Customizations, add an HTTP MCP server. Merge this entry into the supported VS Code mcp.json configuration, then activate the server.",
            code: JSON.stringify({ servers: { foliomuse: { type: "http", url: `${SITE_URL}/api/mcp` } } }, null, 2),
            href: "https://code.visualstudio.com/docs/agent-customization/mcp-servers",
          },
          {
            title: "GitHub Copilot CLI",
            description: "Where your installed CLI supports remote MCP configuration, add the HTTP server. Your organization may restrict connectors.",
            code: `copilot mcp add --transport http foliomuse ${SITE_URL}/api/mcp`,
            href: "https://docs.github.com/en/copilot/reference/copilot-cli-reference/cli-command-reference",
          },
          {
            title: "ChatGPT custom app",
            description: "If your account and workspace allow developer/custom MCP apps, create a custom connection to this HTTPS endpoint, choose the no-auth public connection where supported, and check its tools in a new chat. A public app listing requires a separate review; this is not a published ChatGPT app.",
            code: `${SITE_URL}/api/mcp`,
            href: "https://developers.openai.com/plugins/deploy/connect-chatgpt",
          },
          {
            title: "Local developer stdio",
            description: "From the checked-out FolioMuse repository with dependencies installed and an authorized isolated fixture database, launch the local transport. Do not share database credentials or configure a public client with them.",
            code: "npm run mcp",
            href: "https://modelcontextprotocol.io/docs/develop/connect-local-servers",
          },
        ].map(({ title, description, code, href }) => (
          <article key={title} className="min-w-0 rounded-xl border border-border bg-card p-5 sm:p-6">
            <h3 className="font-display text-lg font-semibold">{title}</h3>
            <p className="mt-2 text-sm leading-relaxed text-muted-foreground">{description}</p>
            <pre className="mt-3 select-all overflow-x-auto rounded-lg bg-muted p-4 text-sm"><code>{code}</code></pre>
            <a href={href} className="mt-3 inline-block text-sm font-medium text-primary underline underline-offset-4">Official setup guide</a>
          </article>
        ))}
        <div className="rounded-xl border border-border bg-muted/30 p-5 text-sm leading-relaxed">
          <h3 className="font-display text-base font-semibold">Check the connection</h3>
          <p className="mt-2 text-muted-foreground">Confirm the four listed tools appear and try “Find three minimalist frontend portfolios with attributed references.” If your client needs a continuous SSE GET stream, it may not support this stateless HTTP endpoint; the server accepts JSON-RPC POST requests and does not provide a GET event stream.</p>
          <p className="mt-2 text-muted-foreground">These tools are public and read-only. They do not invoke an external AI provider. Use a role and skills summary instead of private résumé details, and treat portfolio references as inspiration rather than permission to copy.</p>
        </div>
      </section>

      {/* Usage example */}
      <div className="rounded-xl border border-border bg-card p-6">
        <h3 className="font-display text-lg font-semibold">Usage Example</h3>
        <pre className="mt-4 overflow-x-auto rounded-lg bg-muted p-4 text-sm">
{`import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { StreamableHTTPClientTransport } from "@modelcontextprotocol/sdk/client/streamableHttp.js";

const client = new Client({ name: "portfolio-client", version: "1" });
await client.connect(new StreamableHTTPClientTransport(new URL("${SITE_URL}/api/mcp")));
const tools = await client.listTools();
const result = await client.callTool({
  name: "search_portfolios",
  arguments: { q: "Frontend", limit: 5 }
});
await client.close();`}
        </pre>
      </div>

      {/* Safe projection rules */}
      <div className="rounded-xl border border-border bg-card p-6">
        <h3 className="font-display text-lg font-semibold">Safe Projection Rules</h3>
        <ul className="mt-4 space-y-2 text-sm text-muted-foreground">
          <li className="flex items-start gap-2">
            <span className="mt-1 h-1.5 w-1.5 rounded-full bg-primary" />
            No full-content fetch (ADR-0001 D9)
          </li>
          <li className="flex items-start gap-2">
            <span className="mt-1 h-1.5 w-1.5 rounded-full bg-primary" />
            Aggregated patterns need at least three eligible items and two creators (R2 evidence floor)
          </li>
          <li className="flex items-start gap-2">
            <span className="mt-1 h-1.5 w-1.5 rounded-full bg-primary" />
            No automated edits or publication; use your own content in your editor (R5)
          </li>
        </ul>
      </div>
    </main>
  );
}
