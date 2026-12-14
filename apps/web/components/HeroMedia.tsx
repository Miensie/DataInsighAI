"use client";
import { useEffect, useRef, useState } from "react";

/* Fond du haut de la page d'accueil.
   - Écrans larges : vidéo verticale (public/videos/hero.mp4) calée à droite, fondue dans le bleu nuit vers la gauche.
   - Mobile, économie de données ou « réduire les animations » : image fixe (public/images/hero-poster.jpg), pas de vidéo.
   Sans fichier vidéo, l'image fixe s'affiche (attribut poster). */
export default function HeroMedia() {
  const [video, setVideo] = useState(false);
  const ref = useRef<HTMLVideoElement>(null);

  useEffect(() => {
    const wide = window.matchMedia("(min-width: 768px)").matches;
    const calm = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const saveData = (navigator as Navigator & { connection?: { saveData?: boolean } }).connection?.saveData === true;
    setVideo(wide && !calm && !saveData);
  }, []);

  useEffect(() => { ref.current?.play().catch(() => {}); }, [video]);

  return (
    <div aria-hidden="true" className="pointer-events-none absolute inset-0 overflow-hidden">
      <div className="absolute inset-y-0 right-0 w-full md:w-[60%] md:[mask-image:linear-gradient(to_right,transparent,black_30%)]">
        {video ? (
          <video ref={ref} className="anim-photo h-full w-full object-cover object-[center_45%]" poster="/images/hero-poster.jpg"
                 autoPlay muted loop playsInline preload="metadata">
            <source src="/videos/hero.mp4" type="video/mp4" />
          </video>
        ) : (
          // eslint-disable-next-line @next/next/no-img-element
          <img src="/images/hero-poster.jpg" alt="" className="anim-photo h-full w-full object-cover object-[center_45%]" />
        )}
      </div>
      {/* fondu vers le bleu nuit : texte lisible à gauche (et sur toute la largeur en mobile) */}
      <div className="absolute inset-0 bg-night/80 md:bg-transparent md:bg-gradient-to-r md:from-night md:from-40% md:via-night/80 md:via-55% md:to-night/10" />
      <div className="absolute inset-x-0 bottom-0 h-32 bg-gradient-to-t from-night to-transparent" />
    </div>
  );
}
