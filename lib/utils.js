/**
 * @file utils.js
 * @description Shared helpers. Currently a single generalized HTTP request
 * wrapper used for calling out to other services (JSON in, JSON out),
 * modeled after the fetch-based request pattern in nereus-sentry-server
 * (server/services/pontusAnalysis.js, server/services/safeFetch.js).
 */

/**
 * Makes an HTTP request and returns its parsed response.
 *
 * @param {string} type - The HTTP method/request type (e.g. "GET", "POST", "PUT", "DELETE").
 * @param {object|null} [payload] - A JSON-serializable request body. Omitted/null for requests with no body.
 * @param {string} url - The absolute URL to request.
 * @returns {Promise<{status: number, ok: boolean, body: any}>} The response status and parsed
 *   body (JSON when the response declares it, otherwise the raw text).
 * @throws {Error} When the request can't be completed (network/DNS failure) or the response
 *   status isn't ok; the error carries `status` and `detail` when available.
 */
async function request(type, payload, url) {
  const options = {
    method: String(type || 'GET').toUpperCase(),
    headers: { Accept: 'application/json' },
  };

  if (payload !== undefined && payload !== null) {
    options.headers['Content-Type'] = 'application/json';
    options.body = JSON.stringify(payload);
  }

  let response;
  try {
    response = await fetch(url, options);
  } catch (cause) {
    const err = new Error(`Request to ${url} failed: ${cause && cause.message ? cause.message : 'no response'}`);
    err.cause = cause;
    throw err;
  }

  const contentType = response.headers.get('content-type') || '';
  const text = await response.text();
  let body = text;
  if (contentType.includes('application/json') && text) {
    try {
      body = JSON.parse(text);
    } catch (_) {
      // Leave body as raw text when it can't be parsed as JSON.
    }
  }

  if (!response.ok) {
    const err = new Error(`Request to ${url} failed: ${response.status} ${response.statusText}`);
    err.status = response.status;
    err.detail = body;
    throw err;
  }

  return { status: response.status, ok: response.ok, body };
}

module.exports = { request };
