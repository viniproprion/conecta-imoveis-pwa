const BASE = "/api";

// ---------------------------------------------------------------------------
// CSRF token — set once after login (returned directly in the login response)
// and also refreshed on every GET /auth/me call.
// Sent via x-csrf-token header on every mutating request.
//
// Recovery: if a mutation returns 403 with code csrf_missing_header or
// csrf_token_mismatch, the client automatically re-fetches /auth/me to get
// a fresh token and retries the request once. This covers the case where the
// in-memory token was lost (e.g. JS module reload, stale SPA state).
// ---------------------------------------------------------------------------
let _csrfToken = "";

export function setCsrfToken(token: string): void {
  _csrfToken = token;
}

export function clearCsrfToken(): void {
  _csrfToken = "";
}

const MUTATING = new Set(["POST", "PUT", "PATCH", "DELETE"]);

// CSRF error codes that indicate the token is stale or missing client-side
// (not a genuine attack) — safe to auto-recover from.
const CSRF_RECOVERABLE = new Set(["csrf_missing_header", "csrf_token_mismatch"]);

async function request(method: string, path: string, body?: unknown): Promise<unknown> {
  const result = await _request(method, path, body);
  return result;
}

async function _request(
  method: string,
  path: string,
  body: unknown,
  isRetry = false,
): Promise<unknown> {
  const headers: Record<string, string> = { "Content-Type": "application/json" };

  if (MUTATING.has(method) && _csrfToken) {
    headers["x-csrf-token"] = _csrfToken;
  }

  const res = await fetch(`${BASE}${path}`, {
    method,
    headers,
    credentials: "include",
    body: body !== undefined ? JSON.stringify(body) : undefined,
  });

  const data = await res.json().catch(() => ({})) as Record<string, unknown>;

  // ── CSRF auto-recovery ────────────────────────────────────────────────────
  // If the server rejects with a CSRF error on a mutating request (not a retry),
  // refresh the token from /auth/me and retry once. This handles the case where
  // the client-side token is stale (e.g. page reload lost the in-memory token,
  // or a cross-worker session read returned a different token).
  if (
    !isRetry &&
    res.status === 403 &&
    MUTATING.has(method) &&
    CSRF_RECOVERABLE.has((data as { code?: string }).code ?? "")
  ) {
    try {
      const me = await fetch(`${BASE}/auth/me`, { credentials: "include" });
      const meData = await me.json().catch(() => ({})) as { data?: { csrfToken?: string } };
      const freshToken = meData?.data?.csrfToken;
      if (freshToken) {
        setCsrfToken(freshToken);
        return _request(method, path, body, true);
      }
    } catch {
      // If /auth/me fails, fall through to the original error below.
    }
  }

  if (!res.ok) {
    const err = Object.assign(
      new Error((data as { error?: string }).error || "Request failed"),
      {
        code:    (data as { code?: string }).code,
        pending: (data as { pending?: boolean }).pending,
      },
    );
    throw err;
  }

  // Transparently unwrap standardized { success: true, data } responses
  if ((data as { success?: boolean }).success === true && "data" in data) {
    return (data as { data: unknown }).data;
  }
  return data;
}

export const api = {
  // ── Auth ──────────────────────────────────────────────────────────────────
  register: (email: string, password: string, name: string, role: "owner" | "agent", phone: string) =>
    request("POST", "/auth/register", { email, password, name, role, phone }),
  login: (email: string, password: string) =>
    request("POST", "/auth/login", { email, password }),
  logout: () => request("POST", "/auth/logout"),
  me: () => request("GET", "/auth/me"),

  verifyEmail: (token: string) =>
    request("POST", "/auth/verify-email", { token }),
  resendVerification: (email: string) =>
    request("POST", "/auth/resend-verification", { email }),
  forgotPassword: (email: string) =>
    request("POST", "/auth/forgot-password", { email }),
  resetPassword: (token: string, password: string) =>
    request("POST", "/auth/reset-password", { token, password }),

  // ── Properties ────────────────────────────────────────────────────────────
  getProperty: (id: string) => request("GET", `/properties/${id}`),
  createProperty: (data: {
    title: string; price?: number; city: string; phone: string; owner_name?: string;
    sector?: string; rooms?: number; property_type?: string;
    condition?: string; status?: string; sale_status?: string;
    has_balcony?: boolean; notes?: string;
  }) => request("POST", "/properties", data),
  updateProperty: (id: string, data: {
    title: string; price?: number; city: string; phone: string;
    sector?: string; rooms?: number; property_type?: string;
    condition?: string; status?: string; sale_status?: string | null;
    has_balcony?: boolean; notes?: string;
  }) => request("PUT", `/properties/${id}`, data),
  deleteProperty: (id: string, password: string) =>
    request("DELETE", `/properties/${id}`, { password }),
  getUnits: (propertyId: string) =>
    request("GET", `/properties/${propertyId}/units`),
  deleteAllUnits: (propertyId: string) =>
    request("DELETE", `/properties/${propertyId}/units`),
  createUnit: (propertyId: string, data: { label: string; status: string; rooms?: number }) =>
    request("POST", `/properties/${propertyId}/units`, data),
  updateUnit: (unitId: string, data: { label?: string; status?: string; rooms?: number }) =>
    request("PUT", `/units/${unitId}`, data),
  deleteUnit: (unitId: string) =>
    request("DELETE", `/units/${unitId}`),

  // ── Ágios ─────────────────────────────────────────────────────────────────
  listAgios: () => request("GET", "/agios"),
  getAgio: (id: string) => request("GET", `/agios/${id}`),
  createAgio: (data: {
    title: string; price: number; sector?: string;
    bedrooms?: number; has_balcony?: boolean;
    property_type?: string; description?: string; image_url?: string;
  }) => request("POST", "/agios", data),
  updateAgio: (id: string, data: {
    title?: string; price?: number; sector?: string | null;
    bedrooms?: number | null; has_balcony?: boolean;
    property_type?: string | null; description?: string | null; image_url?: string | null;
  }) => request("PATCH", `/agios/${id}`, data),
  deleteAgio: (id: string) =>
    request("DELETE", `/agios/${id}`),

  // ── Admin ─────────────────────────────────────────────────────────────────
  adminListUsers: () => request("GET", "/admin/users"),
  adminListSectors: () => request("GET", "/admin/sectors"),
  adminAddSector: (name: string) => request("POST", "/admin/sectors", { name }),
  adminDeleteSector: (id: string) => request("DELETE", `/admin/sectors/${id}`),
  adminSaveName: (id: string, name: string) => request("PATCH", `/admin/users/${id}/name`, { name }),
  adminSavePhone: (id: string, phone: string) => request("PATCH", `/admin/users/${id}/phone`, { phone }),
  adminSetStatus: (id: string, status: string) => request("PATCH", `/admin/users/${id}/status`, { status }),
  adminResetPassword: (id: string) => request("PATCH", `/admin/users/${id}/reset-password`),
  adminDeleteUser: (id: string) => request("DELETE", `/admin/users/${id}`),
  authChangeEmail: (newEmail: string) => request("PATCH", "/auth/change-email", { newEmail }),
  authChangePassword: (currentPassword: string, newPassword: string) =>
    request("POST", "/auth/change-password", { currentPassword, newPassword }),
  forceChangePassword: (newPassword: string) =>
    request("POST", "/auth/force-change-password", { newPassword }),

  // ── Site Settings ─────────────────────────────────────────────────────────
  getSettings: () => request("GET", "/settings"),
  adminGetSettings: () => request("GET", "/admin/settings"),
  adminSaveSettings: (data: {
    hero_title?: string;
    hero_subtitle?: string;
    cta_text?: string;
    about_text?: string;
  }) => request("PUT", "/admin/settings", data),

  // ── CRM ───────────────────────────────────────────────────────────────────
  listCrmItems: (params?: { page?: number; limit?: number }) => {
    const qs = params
      ? `?${new URLSearchParams(Object.fromEntries(Object.entries(params).map(([k, v]) => [k, String(v)]))).toString()}`
      : "?limit=200";
    return request("GET", `/crm/items${qs}`);
  },
  createCrmItem: (data: {
    title: string; status?: string; correspondent?: string;
    next_action_date?: string; notes?: string; property_id?: string;
  }) => request("POST", "/crm/items", data),
  listPropertiesForSelect: () =>
    request("GET", "/properties?limit=200&city=Águas Lindas"),
  updateCrmItem: (id: string, data: {
    title?: string; status?: string; correspondent?: string;
    next_action_date?: string | null; visit_time?: string | null; notes?: string;
    property_id?: string | null; imovel_tipo?: string | null; imovel_condicao?: string | null;
    reason_flags?: string | null;
    approved_value?: number | null; negotiated_value?: number | null; commission?: number | null;
  }) => request("PATCH", `/crm/items/${id}`, data),
  deleteCrmItem: (id: string) =>
    request("DELETE", `/crm/items/${id}`),
};
