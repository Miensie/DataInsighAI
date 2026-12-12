"use client";

import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { api, ApiError, type User } from "@/lib/api";

export default function Home() {
  const router = useRouter();
  const [attempt, setAttempt] = useState(0);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let active = true;

    api<User>("/auth/me")
      .then(() => {
        if (active) router.replace("/dashboard");
      })
      .catch((err: unknown) => {
        if (!active) return;
        if (err instanceof ApiError && err.status === 401) {
          router.replace("/login");
          return;
        }
        setError(err instanceof Error ? err.message : "Vérification de session impossible.");
      });

    return () => {
      active = false;
    };
  }, [attempt, router]);

  return (
    <main className="grid min-h-screen place-items-center bg-surface p-6">
      {error ? (
        <div className="space-y-3 text-center">
          <p role="alert" className="text-sm text-red-600">{error}</p>
          <button className="btn btn-primary" onClick={() => { setError(null); setAttempt((n) => n + 1); }}>
            Réessayer
          </button>
        </div>
      ) : (
        <p className="text-sm text-gray-500">Vérification de la session…</p>
      )}
    </main>
  );
}
