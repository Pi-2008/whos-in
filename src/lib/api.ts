/* eslint-disable @typescript-eslint/no-explicit-any */
export async function call<T = any>(url: string, method = "GET", body?: unknown) {
  const res = await fetch(url, {
    method, headers: body ? { "Content-Type": "application/json" } : undefined, body: body ? JSON.stringify(body) : undefined,
  });
  const data = (await res.json().catch(() => ({}))) as any;
  return { ok: res.ok, data: data as T, error: res.ok ? undefined : ((data?.error ?? "Something went wrong") as string) };
}
