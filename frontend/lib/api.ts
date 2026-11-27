export class ApiError extends Error {
  constructor(
    public status: number,
    message: string,
  ) {
    super(message);
  }
}
export async function api<T = any>(
  path: string,
  options: RequestInit = {},
): Promise<T> {
  const res = await fetch("/api" + path, {
    credentials: "include",
    ...options,
    headers: { "Content-Type": "application/json", ...options.headers },
  });
  const data = await res
    .json()
    .catch(() => ({
      detail: "Serviço indisponível. Verifique a conexão com o backend.",
    }));
  if (!res.ok)
    throw new ApiError(
      res.status,
      typeof data.detail === "string"
        ? data.detail
        : "Confira os campos informados e tente novamente.",
    );
  return data;
}
export const post = (path: string, body: unknown = {}) =>
  api(path, { method: "POST", body: JSON.stringify(body) });
export const list = (v: any): any[] =>
  Array.isArray(v) ? v : v?.items || v?.results || [];
