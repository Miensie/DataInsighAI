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

async function raw(path: string, init: RequestInit = {}) {
  const isForm = init.body instanceof FormData;
  return fetch(`/api${path}`, {
    ...init,
    credentials: "same-origin",
    headers: { ...HEADERS, "X-Lang": currentLocale(), ...(isForm || !init.body ? {} : { "Content-Type": "application/json" }), ...init.headers },
  });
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

export type User = { id: string; email: string; full_name: string; role: string; is_admin?: boolean; email_verified?: boolean; locale?: "fr" | "en" };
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
