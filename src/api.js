// Central place for every backend call. Uses whatever host the browser
// is currently on (localhost when you open it on the PC, the PC's LAN IP
// when a phone opens it over WiFi) — no more manually updating this every
// time the PC's IP changes after a WiFi reconnect. Backend port is fixed
// at 5000 (matches server/.env PORT) unless you change that too.
export const API_BASE = import.meta.env.VITE_API_URL
  ? `${import.meta.env.VITE_API_URL}/api`
  : `http://${window.location.hostname}:5000/api`;
// Same host, no /api suffix — used to build full URLs for uploaded images
// (imageUrls from the backend look like "/uploads/xyz.jpg").
export const SERVER_ORIGIN = API_BASE.replace(/\/api$/, "");

async function handleResponse(res) {
  if (!res.ok) {
    const body = await res.json().catch(() => ({}));
    throw new Error(body.message || `Request failed (${res.status})`);
  }
  return res.json();
}

// GET /api/temples  — supports { ids: "1,2,3", category, search }
export async function fetchTemples(params = {}) {
  const qs = new URLSearchParams(params).toString();
  const res = await fetch(`${API_BASE}/temples${qs ? `?${qs}` : ""}`);
  return handleResponse(res);
}

// GET /api/temples/:id
export async function fetchTempleById(id) {
  const res = await fetch(`${API_BASE}/temples/${id}`);
  return handleResponse(res);
}

// PATCH /api/temples/:id/facilities  (admin only — needs a JWT)
export async function updateTempleFacilities(id, facilities, token) {
  const res = await fetch(`${API_BASE}/temples/${id}/facilities`, {
    method: "PATCH",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${token}`,
    },
    body: JSON.stringify({ facilities }),
  });
  return handleResponse(res);
}

// PATCH /api/temples/:id/contact  (admin only — needs a JWT)
// contact: { phone, eoName, eoEmail } — only the keys you send get updated
export async function updateTempleContact(id, contact, token) {
  const res = await fetch(`${API_BASE}/temples/${id}/contact`, {
    method: "PATCH",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${token}`,
    },
    body: JSON.stringify({ contact }),
  });
  return handleResponse(res);
}

// PATCH /api/temples/:id/pooja  (admin only — needs a JWT)
// dailyPooja: full array [{ name, timing, remarks }, ...] — replaces the whole list
export async function updateTempleDailyPooja(id, dailyPooja, token) {
  const res = await fetch(`${API_BASE}/temples/${id}/pooja`, {
    method: "PATCH",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${token}`,
    },
    body: JSON.stringify({ dailyPooja }),
  });
  return handleResponse(res);
}

// PATCH /api/temples/:id/service-fees  (admin only — needs a JWT)
// serviceFees: full array [{ item, remarks, amount }, ...] — replaces the whole list
export async function updateTempleServiceFees(id, serviceFees, token) {
  const res = await fetch(`${API_BASE}/temples/${id}/service-fees`, {
    method: "PATCH",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${token}`,
    },
    body: JSON.stringify({ serviceFees }),
  });
  return handleResponse(res);
}

// PATCH /api/temples/:id/events  (admin only — needs a JWT)
// events: full array of strings — replaces the whole list
export async function updateTempleEvents(id, events, token) {
  const res = await fetch(`${API_BASE}/temples/${id}/events`, {
    method: "PATCH",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${token}`,
    },
    body: JSON.stringify({ events }),
  });
  return handleResponse(res);
}

// PATCH /api/temples/:id/hospitality  (admin only — needs a JWT)
// hospitality: { restaurant: [ {name, distance, contact, address, notes, mapsLink}, ... ], ... }
// Only the categories you send get overwritten — send that category's
// full place list (including any new place) to add/update within it.
export async function updateTempleHospitality(id, hospitality, token) {
  const res = await fetch(`${API_BASE}/temples/${id}/hospitality`, {
    method: "PATCH",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${token}`,
    },
    body: JSON.stringify({ hospitality }),
  });
  return handleResponse(res);
}

// GET /api/festivals — supports { days, templeId }
export async function fetchFestivals(params = {}) {
  const qs = new URLSearchParams(params).toString();
  const res = await fetch(`${API_BASE}/festivals${qs ? `?${qs}` : ""}`);
  return handleResponse(res);
}

// POST /api/festivals  (admin only — needs a JWT)
// { name, dates: ["2028-03-01"], templeIds: [1,2], description, icon }
export async function createFestival(data, token) {
  const res = await fetch(`${API_BASE}/festivals`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${token}`,
    },
    body: JSON.stringify(data),
  });
  return handleResponse(res);
}

// PATCH /api/festivals/:name/dates  (admin only — needs a JWT)
// dates: ["2028-03-01", "2029-02-18"] — appended to the festival's existing dates
export async function addFestivalDates(name, dates, token) {
  const res = await fetch(`${API_BASE}/festivals/${encodeURIComponent(name)}/dates`, {
    method: "PATCH",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${token}`,
    },
    body: JSON.stringify({ dates }),
  });
  return handleResponse(res);
}

// POST /api/auth/login  → { token, email, role, templeIds }
export async function loginAdmin(email, password) {
  const res = await fetch(`${API_BASE}/auth/login`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ email, password }),
  });
  return handleResponse(res);
}

// POST /api/feedback
export async function submitFeedback(data) {
  const res = await fetch(`${API_BASE}/feedback`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(data),
  });
  return handleResponse(res);
}

// POST /api/requests  (multipart/form-data — public, up to 5 photos)
// Pass a FormData instance built by the caller (see App.jsx handleSubmit).
// Do NOT set a Content-Type header yourself — the browser sets the
// multipart boundary automatically when you pass a FormData body.
export async function submitTempleRequest(formData) {
  const res = await fetch(`${API_BASE}/requests`, {
    method: "POST",
    body: formData,
  });
  return handleResponse(res);
}

// GET /api/requests/:templeId  (admin only — needs a JWT)
export async function fetchTempleRequests(templeId, token) {
  const res = await fetch(`${API_BASE}/requests/${templeId}`, {
    headers: { Authorization: `Bearer ${token}` },
  });
  return handleResponse(res);
}

// PATCH /api/requests/:templeId/:requestId/status  (admin only — needs a JWT)
// status: "Accepted" | "Denied". When denying, reasonKey (an official reason
// such as "budget" or "technical") is required; adminNote is optional detail.
// The backend sends the visitor an SMS + email in their submission language.
export async function updateRequestStatus(templeId, requestId, status, adminNote, token, reasonKey) {
  const res = await fetch(
    `${API_BASE}/requests/${templeId}/${requestId}/status`,
    {
      method: "PATCH",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${token}`,
      },
      body: JSON.stringify({ status, adminNote, reasonKey }),
    }
  );
  return handleResponse(res);
}

// DELETE /api/requests/:templeId/:requestId  (admin only — needs a JWT)
// Hard delete — removes the request (and any uploaded photos) permanently.
// Used from the admin dashboard to clear test/spam/old requests.
export async function deleteTempleRequest(templeId, requestId, token) {
  const res = await fetch(`${API_BASE}/requests/${templeId}/${requestId}`, {
    method: "DELETE",
    headers: { Authorization: `Bearer ${token}` },
  });
  return handleResponse(res);
}