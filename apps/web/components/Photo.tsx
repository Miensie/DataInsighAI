"use client";
import { useEffect, useRef, useState } from "react";
import { Mark } from "@/components/Logo";

/** Photo de la page d'accueil (public/images). Si le fichier manque, un aplat aux couleurs de la marque le remplace. */
export default function Photo({ src, alt, className = "", imgClassName = "", priority = false }:
  { src: string; alt: string; className?: string; imgClassName?: string; priority?: boolean }) {
  const [failed, setFailed] = useState(false);
  const ref = useRef<HTMLImageElement>(null);
  // L'erreur de chargement peut survenir avant l'hydratation (page pré-rendue) : on la détecte aussi au montage.
  useEffect(() => { const i = ref.current; if (i && i.complete && i.naturalWidth === 0) setFailed(true); }, []);
  return (
    <div className={`relative overflow-hidden bg-night ${className}`}>
      {failed ? (
        <div className="graph-paper-night grid h-full w-full place-items-center" role="img" aria-label={alt}>
          <Mark className="h-16 w-16 opacity-80" />
        </div>
      ) : (
        // eslint-disable-next-line @next/next/no-img-element
        <img ref={ref} src={src} alt={alt} loading={priority ? "eager" : "lazy"} decoding="async" onError={() => setFailed(true)}
             className={`h-full w-full object-cover ${imgClassName}`} />
      )}
    </div>
  );
}
