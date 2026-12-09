// Stream CSV requests without the body clone used by external Next rewrites.
export const runtime = "nodejs";

export async function POST(request: Request) {
  const base = process.env.BACKEND_URL || "http://127.0.0.1:8000";
  const target = new URL("/api/datasets/csv", base);
  target.search = new URL(request.url).search;

  const headers = new Headers();
  for (const name of ["content-type", "content-length", "cookie", "origin", "x-csv-mapping"]) {
    const value = request.headers.get(name);
    if (value !== null) headers.set(name, value);
  }
  const options: RequestInit & { duplex: "half" } = {
    method: "POST",
    headers,
    body: request.body,
    duplex: "half",
    signal: request.signal,
  };
  try {
    const upstream = await fetch(target, options);
    return new Response(upstream.body, { status: upstream.status, headers: upstream.headers });
  } catch {
    return Response.json({ detail: "O envio foi interrompido. Tente importar o arquivo novamente." }, { status: 502 });
  }
}
