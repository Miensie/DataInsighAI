export class ApiError extends Error {
  constructor(public status: number, public detail: unknown) {
    super(
      typeof detail === "string" ? detail
      : Array.isArray(detail) ? detail.map((e: { loc?: unknown[]; msg?: string }) => `${(e.loc ?? []).slice(1).join(".")} : ${e.msg}`).join(" ; ")
      : (detail as { message?: string })?.message ?? `${currentLocale() === "en" ? "Error" : "Erreur"} ${status}`);
  }
}

import { currentLocale } from "@/lib/i18n";

const HEADERS = { "X-Requested-With": "DataInsight" }; // défense CSRF côté serveur

async function send(path: string, init: RequestInit) {
  const isForm = init.body instanceof FormData;
  return fetch(`/api${path}`, {
    ...init,
    credentials: "same-origin",
    headers: { ...HEADERS, "X-Lang": currentLocale(), ...(isForm || !init.body ? {} : { "Content-Type": "application/json" }), ...init.headers },
  });
}

// Le serveur gratuit (Render) s'endort après 15 min sans visite et met environ une minute à redémarrer :
// pendant ce temps la passerelle répond 502/503/504 (ou une page HTML d'attente). On attend son réveil.
const asleep = (res: Response) => [502, 503, 504].includes(res.status) || (res.ok && (res.headers.get("content-type") ?? "").includes("text/html"));
let waking: Promise<boolean> | null = null;

/** Interroge /health jusqu'à ce que l'API réponde (environ 2 min au plus). Un seul réveil partagé par tous les appels. */
export function wakeServer(): Promise<boolean> {
  if (!waking) {
    waking = (async () => {
      for (let i = 0; i < 24; i++) {
        try {
          const r = await fetch("/api/health", { cache: "no-store" });
          if (r.ok && (r.headers.get("content-type") ?? "").includes("json")) return true;
        } catch { /* réseau ou passerelle : on réessaie */ }
        await new Promise((ok) => setTimeout(ok, 5000));
      }
      return false;
    })().finally(() => { waking = null; });
  }
  return waking;
}

async function raw(path: string, init: RequestInit = {}) {
  // Seules les lectures sont relancées : une écriture a pu être exécutée malgré l'erreur de la passerelle.
  const safe = !init.method || init.method === "GET";
  let res: Response;
  try {
    res = await send(path, init);
  } catch (e) {
    if (!safe || !(await wakeServer())) throw e;
    return send(path, init);
  }
  if (!asleep(res)) return res;
  const awake = await wakeServer();
  if (safe && awake) return send(path, init);
  const en = currentLocale() === "en";
  if (!awake) throw new ApiError(503, en ? "The service is temporarily unavailable. Please try again in a few minutes." : "Le service est momentanément indisponible. Réessayez dans quelques minutes.");
  throw new ApiError(503, en ? "The action could not be completed. Please try again." : "L'action n'a pas abouti. Veuillez réessayer.");
}

export async function api<T = unknown>(path: string, init: RequestInit = {}): Promise<T> {
  let res = await raw(path, init);
  if (res.status === 401 && (path === "/auth/me" || !path.startsWith("/auth/"))) {
    const r = await raw("/auth/refresh", { method: "POST" });
    if (r.ok) res = await raw(path, init);
  }
  if (res.status === 204) return undefined as T;
  const data = await res.json().catch(() => null);
  if (!res.ok) throw new ApiError(res.status, data?.detail ?? (currentLocale() === "en" ? "Unknown error" : "Erreur inconnue"));
  return data as T;
}

export const post = <T,>(path: string, body?: unknown) =>
  api<T>(path, { method: "POST", body: body === undefined ? undefined : JSON.stringify(body) });

export type User = { id: string; email: string; full_name: string; role: string; is_admin?: boolean; email_verified?: boolean; locale?: "fr" | "en"; totp_enabled?: boolean; recovery_codes_left?: number | null };
export type Project = { id: string; name: string; description: string; created_at: string };
export type Dataset = { id: string; project_id: string; name: string; original_filename: string; n_rows: number; n_cols: number; size_bytes: number; transform_steps: unknown[] };
export type ColumnProfile = {
  name: string; dtype: string; kind: string; n_missing: number; pct_missing: number; n_unique: number;
  is_constant: boolean; outliers?: { count: number }; format_warning?: string;
};
export type Usage = {
  plan: string;
  projects: { used: number; limit: number };
  datasets: { used: number; limit: number };
  analyses_this_month: { used: number; limit: number };
  max_file_mb: number;
  ai_tokens_per_month?: { used: number; limit: number };
  analyses_total?: number;
  can_export_reports?: boolean;
  models_trained?: number;
};

export type ChartKind = "histogram" | "bar" | "pie" | "line" | "boxplot" | "violin" | "scatter" | "heatmap" | "pca";
export type Step = { op: string; params: Record<string, unknown> };

export type AnalysisRecord = {
  id: string; project_id: string; dataset_id: string; kind: string;
  params: Record<string, unknown>; result: Record<string, any>; created_at: string; // eslint-disable-line @typescript-eslint/no-explicit-any
};
