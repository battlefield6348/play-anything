// Source text for the Inspect panel, from serve's /api/source (same origin, the page's token).
// Without a token (an exported copy) there is no source to show.

export async function loadSource(file: string): Promise<string[] | undefined> {
  const token = new URLSearchParams(globalThis.location?.search ?? '').get('token');
  if (!token) return undefined;
  try {
    const response = await fetch(`api/source?${new URLSearchParams({ file, token }).toString()}`);
    if (!response.ok) return undefined;
    return (await response.text()).split('\n');
  } catch {
    return undefined;
  }
}
