"use client";
import { useEffect } from "react";

/** Suivi des erreurs du navigateur (Sentry), dans l'application connectée (pas sur le site public, pour ne pas
 *  réveiller l'API à chaque visite).  Le DSN public est lu auprès de l'API (/public/config) : sans DSN, rien
 *  n'est chargé. La bibliothèque est importée à la demande, après l'affichage, pour ne pas ralentir le site.
 *  Rien de ce que l'utilisateur saisit ou importe n'est transmis : ni cookies, ni adresse IP, ni données de requête. */
const ID = /[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/gi;
const TOKEN = /\/(s|shares|verify-email|reset-password)\/[^/?#]+/g;
const EMAIL = /[\w.+-]+@[\w-]+\.[\w.-]+/g;
const cleanUrl = (u: string) => u.split("?")[0].replace(TOKEN, "/$1/{jeton}").replace(ID, "{id}");

let started = false;

export default function ErrorMonitoring() {
  useEffect(() => {
    if (started) return;
    started = true;
    fetch("/api/public/config").then((r) => (r.ok ? r.json() : null)).then(async (cfg: { sentry_dsn?: string | null; environment?: string } | null) => {
      if (!cfg?.sentry_dsn) return;
      const Sentry = await import("@sentry/browser");
      Sentry.init({
        dsn: cfg.sentry_dsn,
        environment: cfg.environment,
        // Seules les erreurs venant du site lui-même (pas des extensions du navigateur, qui consommeraient le quota)
        allowUrls: [location.origin],
        sampleRate: 1,
        beforeBreadcrumb: (b) => (b.category === "console" || b.category === "ui.input" ? null : { ...b, data: undefined, message: b.message?.replace(EMAIL, "{e-mail}") }),
        beforeSend: (event) => {
          if (event.request) event.request = { url: event.request.url ? cleanUrl(event.request.url) : undefined };
          delete event.user;
          for (const ex of event.exception?.values ?? []) if (ex.value) ex.value = ex.value.replace(EMAIL, "{e-mail}");
          return event;
        },
      });
    }).catch(() => { /* suivi indisponible : sans effet pour l'utilisateur */ });
  }, []);
  return null;
}
