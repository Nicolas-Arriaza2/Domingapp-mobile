import { API_BASE_URL } from "./config";
import {
  clearTokens,
  getAccessToken,
  getRefreshToken,
  saveTokens,
} from "./storage";

/** Activa/desactiva logs de red */
const DEBUG_API = true; // ← ponlo en false para producción

/** Utils de logging */
function rid() {
  return Math.random().toString(36).slice(2, 7);
}
function tryJSON(str: any) {
  if (typeof str !== "string") return str;
  try {
    return JSON.parse(str);
  } catch {
    return str;
  }
}
function redact(obj: any) {
  try {
    const j = typeof obj === "string" ? tryJSON(obj) : obj;
    const clone =
      typeof j === "object" && j !== null ? JSON.parse(JSON.stringify(j)) : j;
    const hide = (o: any) => {
      if (!o || typeof o !== "object") return;
      for (const k of Object.keys(o)) {
        const lk = k.toLowerCase();
        if (["password", "newpassword"].includes(lk)) o[k] = "***";
        if (lk === "code") o[k] = String(o[k]).replace(/\d/g, "•");
        if (typeof o[k] === "object") hide(o[k]);
      }
    };
    hide(clone);
    return clone;
  } catch {
    return obj;
  }
}
function preview(val: any) {
  const v = typeof val === "string" ? val : JSON.stringify(val);
  return v.length > 500 ? v.slice(0, 500) + "…(trunc)" : v;
}

/** Colapsa refresh simultáneos */
let refreshing: Promise<string | null> | null = null;

/** Helper: construir querystring */
function buildQuery(params?: Record<string, any>) {
  if (!params) return "";
  const q = new URLSearchParams();
  Object.entries(params).forEach(([k, v]) => {
    if (v === undefined || v === null) return;
    if (Array.isArray(v)) v.forEach((vv) => q.append(k, String(vv)));
    else q.append(k, String(v));
  });
  const s = q.toString();
  return s ? `?${s}` : "";
}

/** request(): añade Authorization si withAuth=true, reintenta una vez tras 401 con refresh */
async function request(
  path: string,
  init: RequestInit = {},
  withAuth = false
): Promise<Response> {
  const url = path.startsWith("http") ? path : `${API_BASE_URL}${path}`;
  const method = (init.method || "GET").toUpperCase();
  const isFormData =
    typeof FormData !== "undefined" && init.body instanceof FormData;

  const defaultHeaders: Record<string, string> = {};
  if (!isFormData) defaultHeaders["Content-Type"] = "application/json";
  defaultHeaders["Accept"] = "application/json";

  const headers = new Headers({
    ...defaultHeaders,
    ...(init.headers as any),
  });

  if (withAuth) {
    const token = await getAccessToken();
    if (token) headers.set("Authorization", `Bearer ${token}`);
  }

  const id = rid();
  const t0 = Date.now();
  if (DEBUG_API) {
    let bodyPreview: any = init.body;
    if (!isFormData && typeof init.body === "string") {
      bodyPreview = redact(tryJSON(init.body));
    } else if (isFormData) {
      bodyPreview = "[FormData]";
    }
    console.log(`[API:${id}] → ${method} ${url}`);
    console.log(`[API:${id}] headers`, {
      "Content-Type": headers.get("Content-Type"),
      Accept: headers.get("Accept"),
    });
    if (init.body) console.log(`[API:${id}] body`, preview(bodyPreview));
  }

  const res = await fetch(url, { ...init, headers });

  if (DEBUG_API) {
    const ms = Date.now() - t0;
    console.log(`[API:${id}] ← ${res.status} ${method} ${url} (${ms}ms)`);
    try {
      const text = await res.clone().text();
      const contentType = res.headers.get("content-type") || "";
      if (contentType.includes("application/json")) {
        console.log(`[API:${id}] response`, preview(redact(tryJSON(text))));
      } else if (text) {
        console.log(`[API:${id}] response(text)`, preview(text));
      }
    } catch (e) {
      console.log(`[API:${id}] response(read error)`, String(e));
    }
  }

  if (res.status !== 401) return res;

  // 401 → intentar refresh una vez (solo si withAuth=true)
  if (!withAuth) return res;

  if (!refreshing) refreshing = refreshTokens();
  const newAccess = await refreshing.finally(() => (refreshing = null));
  if (!newAccess) return res;

  const retryHeaders = new Headers(headers);
  retryHeaders.set("Authorization", `Bearer ${newAccess}`);
  return fetch(url, { ...init, headers: retryHeaders });
}

/** refreshTokens(): obtiene nuevos tokens y los persiste */
async function refreshTokens(): Promise<string | null> {
  try {
    const rt = await getRefreshToken();
    if (!rt) return null;

    const res = await fetch(`${API_BASE_URL}/auth/refresh`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Accept: "application/json",
      },
      body: JSON.stringify({ refreshToken: rt }),
    });
    if (!res.ok) return null;

    const data = await res.json();
    const access = data?.accessToken || data?.token;
    const refresh = data?.refreshToken || rt;

    if (!access) return null;
    await saveTokens(access, refresh);
    return access;
  } catch {
    await clearTokens();
    return null;
  }
}

/** parseError(): uniforma errores del backend */
async function parseError(res: Response) {
  try {
    const j = await res.json();
    const msg =
      j?.message ||
      j?.error ||
      (Array.isArray(j?.errors) ? j.errors.join(", ") : undefined) ||
      `HTTP ${res.status}`;
    return new Error(msg);
  } catch {
    return new Error(`HTTP ${res.status}`);
  }
}

/** Algunos endpoints devuelven 204 o cuerpo vacío; devuelve JSON, texto o null */
async function readJsonSafe(res: Response) {
  if (res.status === 204) return null;
  const len = res.headers.get("content-length");
  if (len && Number(len) === 0) return null;

  const text = await res.text();
  if (!text) return null;
  try {
    return JSON.parse(text);
  } catch {
    return text;
  }
}

/* ================================
 *            AUTH
 * ================================ */

/** Login */
export async function apiLogin(email: string, password: string) {
  const res = await request("/auth/login", {
    method: "POST",
    body: JSON.stringify({ email, password }),
  });
  if (!res.ok) throw await parseError(res);
  return res.json(); // { accessToken, refreshToken, user }
}

/** Perfil básico (intenta /me y cae a /auth/me) */
export async function apiMe() {
  let res = await request("/me", { method: "GET" }, true);
  if (res.status === 404) {
    res = await request("/auth/me", { method: "GET" }, true);
  }
  if (!res.ok) throw await parseError(res);
  return res.json();
}

/** Logout (envía refreshToken; si falla igual limpia local) */
export async function apiLogout() {
  try {
    const rt = await getRefreshToken();
    await request(
      "/auth/logout",
      {
        method: "POST",
        body: JSON.stringify(rt ? { refreshToken: rt } : {}),
      },
      true
    );
  } finally {
    await clearTokens();
  }
}

/** Registro genérico email/password (si lo usas) */
export async function apiRegister(input: {
  name: string;
  email: string;
  password: string;
  acceptedTerms?: boolean;
}) {
  const { name, email, password } = input;
  const res = await request("/auth/register", {
    method: "POST",
    body: JSON.stringify({ name, email, password }),
  });
  if (!res.ok) throw await parseError(res);
  return res.json();
}

/* ================================
 *     OTP / Register variantes
 * ================================ */

/** Registro por EMAIL (ruta con guion) */
export async function apiRegisterEmail(payload: {
  name: string;
  email: string;
  password: string;
}) {
  const res = await request("/auth/register-email", {
    method: "POST",
    body: JSON.stringify(payload),
  });
  if (!res.ok) throw await parseError(res);
  return res.json(); // { accessToken, refreshToken, user, verify? }
}

/** Registro por PHONE (ruta con guion) */
export async function apiRegisterPhone(payload: {
  name: string;
  phone: string; // E.164, ej: +56912345678
  password: string;
}) {
  const res = await request("/auth/register-phone", {
    method: "POST",
    body: JSON.stringify(payload),
  });
  if (!res.ok) throw await parseError(res);
  return res.json();
}

/* ================================
 *     Forgot / Reset password
 * ================================ */

export async function apiForgotPassword(email: string) {
  const res = await request("/auth/password/forgot", {
    method: "POST",
    body: JSON.stringify({ email }),
  });
  if (!res.ok) throw await parseError(res);
  return res.json(); // { ok: true }
}

export async function apiResendPassword(email: string) {
  const res = await request("/auth/password/resend", {
    method: "POST",
    body: JSON.stringify({ email }),
  });
  if (!res.ok) throw await parseError(res);
  return res.json(); // { ok: true }
}

export async function apiResetPassword(payload: {
  email: string;
  code: string;
  newPassword: string;
}) {
  const body = {
    email: payload.email,
    code: payload.code,
    newPassword: payload.newPassword, // ✅ único campo aceptado por el backend
  };
  const res = await request("/auth/password/reset", {
    method: "POST",
    body: JSON.stringify(body),
  });
  if (!res.ok) throw await parseError(res);
  return res.json(); // { ok: true }
}

/* ================================
 *           PROFILE
 * ================================ */

/** GET perfil completo (para editar) — shape compacto del backend /me  */
export async function apiMeFull() {
  let res = await request("/me", { method: "GET" }, true);
  if (res.status === 404) {
    res = await request("/auth/me", { method: "GET" }, true);
  }
  if (!res.ok) throw await parseError(res);
  return res.json();
}

export async function apiUpdateProfile(patch: Record<string, any>) {
  const res = await request(
    "/me/profile",
    { method: "PUT", body: JSON.stringify(patch) },
    true
  );
  if (!res.ok) throw await parseError(res);
  return res.json();
}

export async function apiUploadPhoto(
  file: { uri: string; name?: string; type?: string },
  fieldName: string = "file"
) {
  const fd = new FormData();
  const filename =
    file.name ||
    `photo_${Date.now()}.${
      (file.type || "image/jpeg").split("/")[1] || "jpg"
    }`;
  // @ts-ignore - RN FormData file
  fd.append(fieldName, {
    uri: file.uri,
    name: filename,
    type: file.type || "image/jpeg",
  } as any);

  // 1º intento: /users/me/photos
  let res = await request("/users/me/photos", { method: "POST", body: fd }, true);

  // fallback si no existe
  if (res.status === 404) {
    res = await request("/me/photos", { method: "POST", body: fd }, true);
  }
  if (!res.ok) throw await parseError(res);
  return res.json();
}

export async function apiDeletePhoto(photoId: string) {
  // 1º intento: /users/me/photos/:id
  let res = await request(
    `/users/me/photos/${encodeURIComponent(photoId)}`,
    { method: "DELETE" },
    true
  );
  if (res.status === 404) {
    res = await request(`/me/photos/${encodeURIComponent(photoId)}`, { method: "DELETE" }, true);
  }
  if (!res.ok) throw await parseError(res);
  return res.json();
}

export async function apiReorderPhotos(photoIds: string[]) {
  // si no hay al menos 2, no hay nada que persistir
  if (!Array.isArray(photoIds) || photoIds.length < 2) {
    return { ok: true, skipped: true };
  }
  // 1º intento: /users/me/photos/order
  let res = await request(
    "/users/me/photos/order",
    { method: "PUT", body: JSON.stringify({ order: photoIds }) },
    true
  );
  if (res.status === 404) {
    res = await request(
      "/me/photos/order",
      { method: "PUT", body: JSON.stringify({ order: photoIds }) },
      true
    );
  }
  if (!res.ok) throw await parseError(res);
  return res.json();
}

/* ================================
 *       DISCOVER & SWIPES
 * ================================ */

type SwipeKind = "LIKE" | "DISLIKE";
type SwipeValueDto = "like" | "dislike";

/** Postea un swipe intentando ambas variantes de backend:
 *  A) POST /people/like  { toUserId, value: "like" | "dislike" }
 *  B) POST /people/like/:id  ó  /people/dislike/:id
 */
async function postSwipe(kind: SwipeKind, toUserId: string) {
  const value: SwipeValueDto = kind === "LIKE" ? "like" : "dislike";

  // A) backend moderno: un solo endpoint /people/like con body
  let res = await request(
    "/people/like",
    {
      method: "POST",
      body: JSON.stringify({ toUserId, value }),
    },
    true // <-- con auth
  );

  // Si no existe esa ruta, probamos la variante por path
  if (res.status === 404) {
    const path =
      kind === "LIKE"
        ? `/people/like/${encodeURIComponent(toUserId)}`
        : `/people/dislike/${encodeURIComponent(toUserId)}`;
    res = await request(path, { method: "POST" }, true);
  }

  if (!res.ok) throw await parseError(res);
  return readJsonSafe(res);
}

export function apiLikeUser(toUserId: string) {
  return postSwipe("LIKE", toUserId);
}

export function apiDislikeUser(toUserId: string) {
  return postSwipe("DISLIKE", toUserId);
}

/** Feed (sin filtros de activities por ahora) */
export async function apiPeopleFeed(params?: {
  cursor?: string;
  limit?: number;
}) {
  const res = await request(
    `/people/feed${buildQuery(params)}`,
    { method: "GET" },
    true
  );
  if (!res.ok) throw await parseError(res);
  return res.json(); // { items, nextCursor? } o array
}

export async function apiUndoSwipe() {
  const res = await request("/people/undo", { method: "POST" }, true);
  if (!res.ok) throw await parseError(res);
  return res.json();
}

/* ================================
 *           ACTIVITIES
 * ================================ */

export type ActivityType = "WORKSHOP" | "PARTY" | string;

export type Activity = {
  id: string;
  title: string;
  type: ActivityType;
  startsAt: string;                // ISO normalizado (startAt/startsAt)
  endsAt?: string | null;          // ISO normalizado
  location?: string | null;
  priceType?: string | null;
  priceAmount?: number | null;
  capacity?: number | null;
  coverUrl?: string | null;        // opcional
  shortDescription?: string | null;// opcional
};

export type ActivityDetail = Activity & {
  description?: string | null;
  // el backend puede incluir stats/props extra; se mezclarán al devolver
};

function normalizeActivity(raw: any): Activity {
  const startsAt = raw.startsAt || raw.startAt || raw.starts_at || raw.start_at || null;
  const endsAt   = raw.endsAt   || raw.endAt   || raw.ends_at   || raw.end_at   || null;
  return {
    id: String(raw.id),
    title: String(raw.title ?? ""),
    type: String(raw.type ?? ""),
    startsAt,
    endsAt,
    location: raw.location ?? null,
    priceType: raw.priceType ?? raw.price_type ?? null,
    priceAmount: raw.priceAmount ?? raw.price_amount ?? null,
    capacity: raw.capacity ?? null,
    coverUrl: raw.coverUrl ?? raw.cover_url ?? null,
    shortDescription: raw.shortDescription ?? raw.short_description ?? null,
  };
}

async function getWithFallback(pathA: string, pathB: string, init: RequestInit = {}, withAuth = true) {
  let res = await request(pathA, init, withAuth);
  if (res.status === 404) res = await request(pathB, init, withAuth);
  return res;
}

/** Lista de actividades — backend oficial: take/skip (+ filtros) */
export async function apiActivitiesList(params?: {
  from?: string; // ISO
  to?: string;   // ISO
  type?: "WORKSHOP" | "PARTY";
  take?: number; // preferido por tu backend actual
  skip?: number; // preferido por tu backend actual
  // tolerancia a implementaciones alternativas:
  limit?: number;
  cursor?: string;
}) {
  // Priorizar take/skip; mapear limit→take si viene
  const query: Record<string, any> = {};
  if (params?.from) query.from = params.from;
  if (params?.to)   query.to   = params.to;
  if (params?.type) query.type = params.type;

  if (params?.take !== undefined) query.take = params.take;
  else if (params?.limit !== undefined) query.take = params.limit;

  if (params?.skip !== undefined) query.skip = params.skip;
  if (params?.cursor !== undefined) query.cursor = params.cursor; // tolerado si existe en otro env

  const q = buildQuery(query);
  const res = await getWithFallback(`/activities${q}`, `/activity${q}`, { method: "GET" }, true);
  if (!res.ok) throw await parseError(res);
  const data = await res.json();

  // Soportar array directo o { items, nextCursor, total }
  if (Array.isArray(data)) {
    return data.map(normalizeActivity);
  } else {
    const items = Array.isArray(data.items) ? data.items.map(normalizeActivity) : [];
    return {
      items,
      nextCursor: data.nextCursor ?? null,
      total: data.total ?? undefined,
    };
  }
}

export async function apiActivityDetail(id: string) {
  const pathA = `/activities/${encodeURIComponent(id)}`;
  const pathB = `/activity/${encodeURIComponent(id)}`;
  const res = await getWithFallback(pathA, pathB, { method: "GET" }, true);
  if (!res.ok) throw await parseError(res);
  const raw = await res.json();
  const activityRaw = raw?.activity ?? raw;
  const core = normalizeActivity(activityRaw);
  return {
    ...raw,
    ...core,
    ...activityRaw,
  } as ActivityDetail;
}

export async function apiActivityCompat(id: string) {
  const pathA = `/activities/${encodeURIComponent(id)}/compat`;
  const pathB = `/activity/${encodeURIComponent(id)}/compat`;
  const res = await getWithFallback(pathA, pathB, { method: "GET" }, true);
  if (!res.ok) throw await parseError(res);
  return res.json(); // { ...counts/score... }
}

/* ================================
 *          PAYMENTS
 * ================================ */

export async function apiTicketsCheckout(payload: {
  activityId: string;
  quantity?: number;
}) {
  const res = await request(
    "/tickets/checkout",
    { method: "POST", body: JSON.stringify(payload) },
    true
  );
  if (!res.ok) throw await parseError(res);
  return res.json(); // { init_point, ... }
}

export async function apiSubscriptionsCheckout(payload: {
  planId: string;
}) {
  const res = await request(
    "/subscriptions/checkout",
    { method: "POST", body: JSON.stringify(payload) },
    true
  );
  if (!res.ok) throw await parseError(res);
  return res.json(); // { init_point, ... }
}

export async function apiMyTickets() {
  const res = await request("/tickets/me", { method: "GET" }, true);
  if (!res.ok) throw await parseError(res);
  return res.json();
}

export async function apiTicketConfirm(ticketId: string) {
  const res = await request(
    `/tickets/${encodeURIComponent(ticketId)}/confirm`,
    { method: "POST" },
    true
  );
  if (!res.ok) throw await parseError(res);
  return res.json();
}

export async function apiMySubscriptions() {
  const res = await request("/subscriptions/me", { method: "GET" }, true);
  if (!res.ok) throw await parseError(res);
  return res.json();
}

/* ================================
 *             STATS
 * ================================ */

export async function apiStatsCompatibility() {
  const res = await request("/stats/compatibility", { method: "GET" }, true);
  if (!res.ok) throw await parseError(res);
  return res.json(); // { byActivity: {...}, top3: [...], recommendedActivity?: ... }
}

/* ================================
 *     OTP (SEND / VERIFY)
 * ================================ */

export type OtpType = "EMAIL" | "PHONE";

/** Enviar OTP (email o phone) */
export async function apiOtpSend(payload: {
  type: OtpType;
  email?: string;
  phone?: string;
}) {
  const res = await request("/auth/otp/send", {
    method: "POST",
    body: JSON.stringify(payload),
  });
  if (!res.ok) throw await parseError(res);
  return res.json(); // { ok: true }
}

/** Verificar OTP (email o phone) */
export async function apiOtpVerify(payload: {
  type: OtpType;
  email?: string;
  phone?: string;
  code: string;
}) {
  const res = await request("/auth/otp/verify", {
    method: "POST",
    body: JSON.stringify(payload),
  });
  if (!res.ok) throw await parseError(res);
  return res.json(); // { ok: true }
}

/** Azúcares sintácticos */
export const apiOtpSendEmail = (email: string) =>
  apiOtpSend({ type: "EMAIL", email: email.toLowerCase() });

export const apiOtpSendPhone = (phone: string) =>
  apiOtpSend({ type: "PHONE", phone });

export const apiOtpVerifyEmail = (email: string, code: string) =>
  apiOtpVerify({ type: "EMAIL", email: email.toLowerCase(), code });

export const apiOtpVerifyPhone = (phone: string, code: string) =>
  apiOtpVerify({ type: "PHONE", phone, code });

/* ================================
 *  Helpers de perfil (payload limpio)
 * ================================ */

export async function apiSaveMyProfile(patch: {
  name?: string;
  bio?: string;
  birthdate?: string | null; // "YYYY-MM-DD"
  gender?: string | null;
  activities?: string[]; // si más adelante agregas en el schema
}) {
  const body: Record<string, any> = {};
  if (patch.name !== undefined) body.name = patch.name;
  if (patch.bio !== undefined) body.bio = patch.bio;
  if (patch.birthdate !== undefined) body.birthdate = patch.birthdate;
  if (patch.gender !== undefined) body.gender = patch.gender;
  if (patch.activities !== undefined) body.activities = patch.activities;

  const res = await request(
    "/me/profile",
    { method: "PUT", body: JSON.stringify(body) },
    true
  );
  if (!res.ok) throw await parseError(res);
  return res.json();
}

export async function apiGetActivityPreferences() {
  const res = await request(
    "/users/me/activity-preferences",
    { method: "GET" },
    true
  );
  if (!res.ok) throw await parseError(res);
  return res.json();
}

export async function apiSetActivityPreferences(activityIds: string[]) {
  const res = await request(
    "/users/me/activity-preferences",
    {
      method: "PUT",
      body: JSON.stringify({ activityIds }),
    },
    true
  );
  if (!res.ok) throw await parseError(res);
  return res.json();
}
/* ================================
 *   STATS POR ACTIVIDAD (likes)
 * ================================ */

export type ActivityLikeStats = {
  activityId: string;
  /** Total de personas suscritas (con ticket/subscription vigente) a esta actividad */
  subscribedCount: number;
  /** De esas suscritas: cuántas te dieron LIKE a ti (inbound) */
  likedMeCount: number;
  /** De esas suscritas: a cuántas les diste LIKE tú (outbound) */
  likedByMeCount: number;
  /** Opción útil: likes mutuos dentro de las suscritas */
  mutualCount: number;
  /** Muestras opcionales para UI (si el backend las envía) */
  samples?: {
    likedMe?: Array<{ id: string; name?: string; photoUrl?: string }>;
    likedByMe?: Array<{ id: string; name?: string; photoUrl?: string }>;
    mutual?: Array<{ id: string; name?: string; photoUrl?: string }>;
  };
};

/** Normaliza la respuesta del backend a ActivityLikeStats */
function normalizeActivityLikeStats(activityId: string, raw: any): ActivityLikeStats {
  // nombres posibles que podríamos recibir
  const subscribed =
    raw?.subscribedCount ?? raw?.totalSubscribed ?? raw?.participants ?? raw?.total ?? 0;

  const likedMe =
    raw?.likedMeCount ?? raw?.likesToMe ?? raw?.toMe ?? raw?.inboundLikes ?? raw?.liked_me ?? 0;

  const likedByMe =
    raw?.likedByMeCount ?? raw?.likesFromMe ?? raw?.fromMe ?? raw?.outboundLikes ?? raw?.liked_by_me ?? 0;

  const mutual =
    raw?.mutualCount ?? raw?.mutualLikes ?? raw?.matches ?? raw?.mutual ?? Math.min(likedMe, likedByMe);

  const samples = raw?.samples ?? {
    likedMe: raw?.likedMeSamples ?? raw?.toMeSamples ?? raw?.inboundSamples ?? [],
    likedByMe: raw?.likedByMeSamples ?? raw?.fromMeSamples ?? raw?.outboundSamples ?? [],
    mutual: raw?.mutualSamples ?? raw?.matchSamples ?? [],
  };

  return {
    activityId,
    subscribedCount: Number(subscribed) || 0,
    likedMeCount: Number(likedMe) || 0,
    likedByMeCount: Number(likedByMe) || 0,
    mutualCount: Number(mutual) || 0,
    samples,
  };
}

/**
 * Stats por actividad sobre suscritos:
 * - likedMeCount: # suscritos que te dieron LIKE
 * - likedByMeCount: # suscritos a los que diste LIKE
 * - mutualCount: # likes mutuos entre suscritos
 * Intenta varias rutas para máxima compatibilidad.
 */
export async function apiActivityLikeStats(
  activityId: string,
  opts?: { includeSamples?: boolean }
): Promise<ActivityLikeStats> {
  const qsCommon = buildQuery({ activityId, samples: opts?.includeSamples ? 1 : undefined });

  // Candidatos de rutas (probamos en orden hasta que una exista != 404)
  const candidates: Array<{ path: string; useQuery?: boolean }> = [
    { path: `/activities/${encodeURIComponent(activityId)}/stats/likes` },
    { path: `/activity/${encodeURIComponent(activityId)}/stats/likes` },
    { path: `/stats/activity/${encodeURIComponent(activityId)}/likes` },
    { path: `/stats/likes`, useQuery: true }, // /stats/likes?activityId=...
  ];

  let lastError: Error | null = null;

  for (const c of candidates) {
    try {
      const fullPath = c.useQuery ? `${c.path}${qsCommon}` : c.path + (opts?.includeSamples ? "?samples=1" : "");
      const res = await request(fullPath, { method: "GET" }, true);

      if (res.status === 404) {
        // ruta no existe -> probamos la siguiente
        continue;
      }
      if (!res.ok) {
        throw await parseError(res);
      }

      const raw = await res.json();
      return normalizeActivityLikeStats(activityId, raw);
    } catch (e: any) {
      lastError = e instanceof Error ? e : new Error(String(e));
      // seguimos intentando el siguiente candidato
    }
  }

  // Si ninguna ruta funcionó, reportamos el último error (o uno genérico)
  throw (lastError ?? new Error("No fue posible obtener estadísticas de la actividad"));
}
