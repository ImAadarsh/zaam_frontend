/** User-facing API error message — never show raw HTTP codes alone. */
export function getApiErrorMessage(error: unknown, fallback = 'Something went wrong. Please try again.'): string {
  const e = error as any;
  const data = e?.response?.data;
  const err = data?.error;
  if (typeof err === 'string' && err.trim()) return err;
  if (err?.message && typeof err.message === 'string') {
    const msg = err.message;
    if (/invalid payload/i.test(msg) && Array.isArray(err.details)) {
      const fields = err.details
        .map((d: any) => {
          const path = Array.isArray(d.path) ? d.path.join('.') : d.path;
          return path ? `${path}: ${d.message}` : d.message;
        })
        .filter(Boolean)
        .slice(0, 4);
      if (fields.length) return `Please check these fields — ${fields.join('; ')}`;
    }
    if (/invalid payload/i.test(msg)) {
      return 'Some fields are invalid. Please review the form and try again.';
    }
    return msg;
  }
  if (typeof data?.message === 'string' && data.message.trim()) return data.message;
  if (e?.message && e?._friendly) return e.message;
  if (e?.message && !/^(Request failed with status code \d+|Network Error|timeout of \d+ms exceeded|Error: .*)$/i.test(e.message) && e?.response) return e.message;
  const status = e?.response?.status;
  if (!e?.response && (e?.code === 'ERR_NETWORK' || /network error/i.test(e?.message || ''))) {
    return 'We could not reach the server. Check your internet connection and try again.';
  }
  if (e?.code === 'ECONNABORTED' || /timeout/i.test(e?.message || '')) return 'The request took too long. Please try again.';
  if (status === 400 || status === 422) return 'Some details are missing or invalid. Please review the form and try again.';
  if (status === 413) return 'The file or request is too large. Please use a smaller file.';
  if (status === 429) return 'Too many requests. Please wait a moment and try again.';
  if (status === 401) return 'Your session expired. Please sign in again.';
  if (status === 403) return 'You do not have permission to do that.';
  if (status === 404) return 'The requested record was not found.';
  if (status === 409) return 'This conflicts with an existing record. Refresh and try again.';
  if (status >= 500) return 'A server error occurred. Please try again in a moment.';
  return fallback;
}

export function getApiFieldErrors(error: unknown): Record<string, string> {
  const details = (error as any)?.response?.data?.error?.details;
  if (!Array.isArray(details)) return {};
  const out: Record<string, string> = {};
  for (const d of details) {
    const path = Array.isArray(d.path) ? d.path.join('.') : String(d.path || '');
    if (path) out[path] = d.message || 'Invalid';
  }
  return out;
}
