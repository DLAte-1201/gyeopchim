// GenRank.com API v2 client. The key lives only in the server environment.
import { sampleGet } from './sample.js';

const BASE = 'https://www.genrank.com/api/v2';

export class ApiError extends Error {
  constructor(status, code, retryAfter) {
    super(`GenRank ${status} ${code}`);
    this.status = status;
    this.code = code;
    this.retryAfter = retryAfter;
  }
}

// The one switch: with GENRANK_API_KEY the site is live, without it the labelled sample is used.
export const isLive = (env) => Boolean(env.GENRANK_API_KEY);

export async function get(env, path, params = {}) {
  const query = new URLSearchParams({ language: 'ko', ...params });
  if (!isLive(env)) return sampleGet(path, query);
  let res;
  try {
    res = await fetch(`${env.GENRANK_BASE || BASE}${path}?${query}`, {
      headers: { Authorization: `Bearer ${env.GENRANK_API_KEY}` },
      signal: AbortSignal.timeout(9000),
    });
  } catch {
    throw new ApiError(504, 'NO_ANSWER', 30);
  }
  if (!res.ok) {
    const body = await res.json().catch(() => ({}));
    throw new ApiError(res.status, body.code || 'ERROR', Number(res.headers.get('Retry-After')) || 60);
  }
  return res.json();
}

const site = 'https://www.genrank.com/ko-kr';
export const link = {
  question: (slug) => `${site}/q/${encodeURIComponent(slug)}`,
  entity: (slug) => `${site}/e/${encodeURIComponent(slug)}`,
  category: (key) => `${site}/c/${encodeURIComponent(key)}`,
};
