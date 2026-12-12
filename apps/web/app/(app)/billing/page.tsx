"use client";
import { useEffect, useState } from "react";
import { api, type Usage } from "@/lib/api";

export default function Billing() {
  const [u, setU] = useState<Usage | null>(null);
  useEffect(() => { api<Usage>("/usage").then(setU).catch(() => {}); }, []);
  return (
    <div className="space-y-4">
      <h1 className="text-2xl font-semibold text-night">Offre et quotas</h1>
      {u && (
        <div className="card text-sm">
          <p>Offre actuelle : <strong>{u.plan}</strong></p>
          <p className="mt-1">Taille maximale d&apos;un fichier : {u.max_file_mb} Mo</p>
        </div>
      )}
      <p className="text-sm text-gray-500">Le paiement en ligne n&apos;est pas encore activé (clés et compte marchand requis).</p>
    </div>
  );
}
