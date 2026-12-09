import { buildOpenApi } from "@/lib/openapi/build";

// Rendered per request, not at build time: a prerendered page cannot carry the per-request nonce that the
// Content-Security-Policy requires on Next.js's own scripts, and without them the page never leaves its loading state.
export const dynamic = "force-dynamic";
export const metadata = { title: "TaskHub API" };

type Op = { tags: string[]; summary: string; description?: string; parameters?: Array<{ name: string; in: string; description?: string }>; requestBody?: { content: Record<string, { schema: unknown }> }; security: unknown[] };
const COLORS: Record<string, string> = { get: "#1d6b4a", post: "#1f4fa0", put: "#9a6a00", patch: "#7a3fa0", delete: "#a02020" };

/** The API reference, rendered on the server from the same document served at /api/openapi. No scripts, so it works under the strict content security policy. */
export default function ApiDocs() {
  const doc = buildOpenApi() as { info: { title: string; version: string; description: string }; tags: Array<{ name: string }>; paths: Record<string, Record<string, Op>> };
  const rows = Object.entries(doc.paths).flatMap(([path, methods]) => Object.entries(methods).map(([method, op]) => ({ path, method, op })));
  return (
    <main style={{ maxWidth: 900, margin: "0 auto", padding: "32px 16px", fontFamily: "system-ui, sans-serif", lineHeight: 1.5 }}>
      <h1>
        {doc.info.title} <small style={{ fontWeight: 400, fontSize: "0.5em" }}>v{doc.info.version}</small>
      </h1>
      <p>{doc.info.description}</p>
      <p>
        The machine-readable document is at <a href="/api/openapi">/api/openapi</a> (OpenAPI 3.1).
      </p>
      {doc.tags.map((t) => (
        <section key={t.name}>
          <h2 style={{ marginTop: 32 }}>{t.name}</h2>
          {rows
            .filter((r) => r.op.tags.includes(t.name))
            .map(({ path, method, op }) => (
              <details key={`${method} ${path}`} style={{ border: "1px solid #ddd", borderRadius: 8, margin: "8px 0", padding: "8px 12px" }}>
                <summary style={{ cursor: "pointer" }}>
                  <b style={{ color: COLORS[method], textTransform: "uppercase", display: "inline-block", width: 64 }}>{method}</b>
                  <code>{path}</code> <span style={{ color: "#555" }}>{op.summary}</span>
                </summary>
                {op.description && <p>{op.description}</p>}
                {op.parameters && op.parameters.length > 0 && (
                  <ul>
                    {op.parameters.map((p) => (
                      <li key={`${p.in}-${p.name}`}>
                        <code>{p.name}</code> ({p.in}){p.description ? `: ${p.description}` : ""}
                      </li>
                    ))}
                  </ul>
                )}
                {op.requestBody && (
                  <pre style={{ background: "#f6f6f6", padding: 12, overflow: "auto", fontSize: 12 }}>{JSON.stringify(Object.values(op.requestBody.content)[0].schema, null, 2)}</pre>
                )}
              </details>
            ))}
        </section>
      ))}
    </main>
  );
}
