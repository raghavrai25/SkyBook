const BASE_URL = import.meta.env.VITE_API_BASE_URL || "http://localhost:8080/api/v1";

async function parseBody(res) {
  const text = await res.text();
  if (!text) return null;
  try {
    return JSON.parse(text);
  } catch {
    return text;
  }
}

export async function apiWithMeta(path, { method = "GET", body, token } = {}) {
  const headers = {};
  if (body !== undefined) {
    headers["Content-Type"] = "application/json";
  }
  if (token) {
    headers["Authorization"] = `Bearer ${token}`;
  }

  const res = await fetch(`${BASE_URL}${path}`, {
    method,
    headers,
    body: body !== undefined ? JSON.stringify(body) : undefined,
  });

  const data = await parseBody(res);
  const meta = {
    ok: res.ok,
    status: res.status,
    cacheStatus: res.headers.get("X-Cache-Status") || null,
    rateLimitLimit: res.headers.get("X-RateLimit-Limit"),
    rateLimitRemaining: res.headers.get("X-RateLimit-Remaining"),
    rateLimitReset: res.headers.get("X-RateLimit-Reset"),
  };

  if (!res.ok) {
    const message =
      typeof data === "object" && data?.message
        ? data.message
        : typeof data === "string" && data.trim()
        ? data
        : `Request failed (${res.status})`;
    const err = new Error(message);
    err.status = res.status;
    err.meta = meta;
    err.data = data;
    throw err;
  }

  return { data, meta };
}

export async function api(path, options = {}) {
  const { data } = await apiWithMeta(path, options);
  return data;
}

export function getSeatStreamUrl(instanceId) {
  return `${BASE_URL}/flight-instances/${instanceId}/seats/stream`;
}