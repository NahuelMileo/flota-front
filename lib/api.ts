export function apiUrl(path: string): string {
  return `${process.env.NEXT_PUBLIC_API_URL ?? ''}${path}`;
}

function clearSessionAndRedirect(path: string) {
  localStorage.removeItem("isAuthenticated");
  localStorage.removeItem("username");
  localStorage.removeItem("email");
  localStorage.removeItem("userId");
  localStorage.removeItem("tenantId");
  localStorage.removeItem("tenantName");
  localStorage.removeItem("displayCurrency");
  localStorage.removeItem("role");
  window.location.href = path;
}

async function refreshSession(): Promise<void> {
  const res = await fetch(apiUrl("/api/auth/refresh"), {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    credentials: "include",
  });

  if (!res.ok) {
    if (res.status === 429) {
      clearSessionAndRedirect("/login");
      throw new Error("Demasiados intentos de refresh. Por favor, intenta más tarde.");
    }
    clearSessionAndRedirect("/login");
    throw new Error("Sesión expirada");
  }
}

/*
  Un solo refresh a la vez, compartido por todos los pedidos que se encuentren con un 401.

  El backend rota el refresh token y revoca el anterior en cada uso
  (AuthService.RefreshTokenAsync), que es lo correcto por seguridad. Pero cualquier pantalla
  del dashboard dispara media docena de pedidos al montar: cuando el access token vence, los
  seis reciben 401 y cada uno pedía su propio refresh con la misma cookie vieja. El primero
  ganaba y revocaba el token; los otros cinco llegaban con un token ya revocado, fallaban, y
  cerraban de prepo una sesión que estaba perfectamente bien — el usuario terminaba en el
  login sin motivo. Peor en desarrollo, donde StrictMode duplica los pedidos.

  Compartiendo la promesa, se refresca una vez y todos reintentan con la cookie nueva.
*/
let refreshInFlight: Promise<void> | null = null;

function refreshSessionOnce(): Promise<void> {
  refreshInFlight ??= refreshSession().finally(() => {
    refreshInFlight = null;
  });
  return refreshInFlight;
}

/*
  Con FormData (fotos del portal del chofer) NO se pone Content-Type: el navegador lo arma con el
  boundary del multipart. Forzar "application/json" rompe la subida.
*/
function jsonHeaders(options: RequestInit): HeadersInit {
  if (options.body instanceof FormData) return { ...options.headers }
  return { "Content-Type": "application/json", ...options.headers }
}

export async function fetchWithAuth(url: string, options: RequestInit = {}): Promise<Response> {
  // Acepta rutas relativas ("/api/trucks") y las resuelve contra la API
  if (url.startsWith('/')) url = apiUrl(url);

  let res = await fetch(url, {
    ...options,
    credentials: "include",
    headers: jsonHeaders(options),
  });

  if (res.status === 401) {
    await refreshSessionOnce();

    res = await fetch(url, {
      ...options,
      credentials: "include",
      headers: jsonHeaders(options),
    });
  }

  return res;
}

/*
  Como fetchWithAuth, pero si la sesión no se puede renovar NO manda al login: devuelve el 401
  para que la pantalla decida. La autorización de asistentes de IA lo necesita, porque después
  del login tiene que volver a sí misma con todos sus parámetros (fetchWithAuth iría a /login
  a secas y el pedido de ChatGPT/Claude se perdería).
*/
export async function fetchWithSession(url: string, options: RequestInit = {}): Promise<Response> {
  if (url.startsWith('/')) url = apiUrl(url);

  const send = () =>
    fetch(url, {
      ...options,
      credentials: "include",
      headers: {
        "Content-Type": "application/json",
        ...options.headers,
      },
    });

  let res = await send();
  if (res.status === 401) {
    const refreshed = await fetch(apiUrl("/api/auth/refresh"), {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      credentials: "include",
    });
    if (refreshed.ok) {
      res = await send();
    }
  }
  return res;
}

/*
  El back responde los errores en dos formatos:
  - `{ message }`: ExceptionMiddleware (NotFound, reglas del service, conflictos).
  - ValidationProblemDetails: `{ title, errors: { Campo: ["mensaje", ...] } }`. Lo arma
    [ApiController] cuando falla un DataAnnotation del DTO, antes de llegar al controller.
    El `title` es siempre "One or more validation errors occurred.": lo que sirve está en
    `errors`, así que se usan esos mensajes y nunca el título.
*/
function messageFromBody(body: unknown): string {
  if (!body || typeof body !== "object") return ""
  const { message, errors } = body as { message?: unknown; errors?: unknown }

  if (typeof message === "string" && message.trim()) return message

  if (errors && typeof errors === "object") {
    const messages = Object.values(errors as Record<string, unknown>)
      .flatMap((value) => (Array.isArray(value) ? value : [value]))
      .filter((m): m is string => typeof m === "string" && m.trim() !== "")
    return [...new Set(messages)].join(" · ")
  }

  return ""
}

/** Error de una respuesta no-ok del back, con el mensaje que mandó (o vacío si no mandó nada legible). */
export class ApiError extends Error {
  constructor(message: string, readonly status: number) {
    super(message)
    this.name = "ApiError"
  }
}

/** Mensaje de error de una respuesta del back. Si no trae nada legible, usa el fallback. */
export async function errorMessage(res: Response, fallback: string): Promise<string> {
  const body = await res.json().catch(() => null)
  return messageFromBody(body) || fallback
}

/** Devuelve la respuesta si es ok; si no, lanza un ApiError con el mensaje del back. */
export async function ensureOk(res: Response): Promise<Response> {
  if (!res.ok) throw new ApiError(await errorMessage(res, ""), res.status)
  return res
}

/**
 * Texto para mostrarle al usuario en un catch: el mensaje del back si vino uno, si no el
 * fallback. Un error de red ("Failed to fetch") u otro error inesperado usa el fallback.
 */
export function messageOf(error: unknown, fallback: string): string {
  return error instanceof ApiError && error.message ? error.message : fallback
}
