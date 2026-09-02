/**
 * Minimal fetch wrapper for the /api/auth endpoints.
 * Cookies (the HTTP-only session cookie) are sent automatically via
 * `credentials: 'same-origin'` since the frontend and API share an origin.
 */
const AuthClient = (() => {
  async function request(method, path, body) {
    const res = await fetch(`/api${path}`, {
      method,
      credentials: 'same-origin',
      headers: body ? { 'Content-Type': 'application/json' } : undefined,
      body: body ? JSON.stringify(body) : undefined,
    });

    let data = null;
    try {
      data = await res.json();
    } catch (e) {
      data = null;
    }

    if (!res.ok) {
      const message = (data && data.message) || `Request failed (${res.status})`;
      const err = new Error(message);
      err.status = res.status;
      throw err;
    }

    return data;
  }

  // Exposed globally so other page scripts (Phase 3: employee/admin
  // management) can call any /api/* endpoint without duplicating this
  // fetch-wrapper boilerplate.
  window.apiRequest = request;

  return {
    checkMobile: (mobile, purpose) => request('POST', '/auth/check-mobile', { mobile, purpose }),
    setPassword: (mobile, password) => request('POST', '/auth/set-password', { mobile, password }),
    login: (mobile, password, portal) => request('POST', '/auth/login', { mobile, password, portal }),
    logout: () => request('POST', '/auth/logout'),
    resetPassword: (mobile, password) => request('POST', '/auth/reset-password', { mobile, password }),
    me: () => request('GET', '/auth/me'),
  };
})();
