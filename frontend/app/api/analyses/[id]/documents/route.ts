// Preserved corpora can legitimately exceed the generic rewrite's 30 second limit.
export async function GET(request: Request, context: {params: Promise<{id:string}>}) {
  const {id} = await context.params;
  const backend = process.env.BACKEND_URL || "http://127.0.0.1:8000";
  const url = new URL("/api/analyses/" + encodeURIComponent(id) + "/documents", backend);
  url.search = new URL(request.url).search;
  const timeout = AbortSignal.timeout(120_000);
  try {
    const upstream = await fetch(url, {
      cache: "no-store",
      headers: {cookie: request.headers.get("cookie") || ""},
      signal: AbortSignal.any([request.signal, timeout]),
    });
    return new Response(upstream.body, {status: upstream.status, headers: {
      "content-type": upstream.headers.get("content-type") || "application/json",
      "cache-control": "no-store",
    }});
  } catch {
    return Response.json({
      detail: timeout.aborted
        ? "A consulta ao corpus excedeu o tempo de espera. Tente novamente."
        : "Não foi possível consultar os textos do corpus. Tente novamente.",
    }, {status: timeout.aborted ? 504 : 502});
  }
}
