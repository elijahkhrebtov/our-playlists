export async function api<T>(url: string): Promise<T> {
  const r = await fetch(url);
  if (!r.ok)
    throw Error((await r.json().catch(() => null))?.error || r.statusText);
  return r.json();
}
