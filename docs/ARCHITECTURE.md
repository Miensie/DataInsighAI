# Architecture technique

```
Navigateur ──► Next.js (3000) ──/api/*──► FastAPI (8000) ──► PostgreSQL
                                              │
                                              ├─► datainsight_engine (NumPy/SciPy/Statsmodels/Pandas)
                                              └─► Stockage fichiers (local | S3)
```

## Principes
- **Moteur indépendant** (`packages/engine`) : aucune dépendance web, testé seul. L'API ne fait qu'orchestrer.
- **Aucun code utilisateur exécuté.** Les analyses passent par un registre whitelisté (`analysis_registry.py`) avec des paramètres validés par Pydantic (`extra="forbid"`).
- **Données d'origine immuables.** Le fichier importé n'est jamais modifié ; les transformations sont un journal JSON rejouable (`transform_steps`), annulable pas à pas. Chaque analyse stocke un instantané du journal et la version du moteur (reproductibilité).
- **Isolation multi-organisation.** Toute ressource porte `organization_id` ; `get_owned()` filtre systématiquement et renvoie 404 (pas 403) pour ne pas révéler l'existence d'une ressource.
- **Quotas côté serveur** (`plans.py`, `quotas.py`) : projets, jeux de données, taille de fichier, analyses mensuelles, analyses autorisées par offre.
- **Authentification** : cookies httpOnly (accès 15 min) + jeton de rafraîchissement opaque, haché en base, avec rotation et détection de réutilisation. Mots de passe Argon2. Défense CSRF par en-tête personnalisé `X-Requested-With: DataInsight` exigé sur les méthodes modifiantes en mode cookie.
- **Proxy `/api`** dans Next.js : une seule origine, donc pas de CORS pour le navigateur. Les rewrites sont figés à la construction (`API_URL`).

## Ajouter une analyse
1. Fonction pure dans `packages/engine` + test contre une valeur de référence.
2. Modèle de paramètres + entrée dans `REGISTRY` (`analysis_registry.py`).
3. Ajouter son identifiant aux `kinds` de l'offre concernée (`plans.py`).

## Modèles IA (phase 5, non implémentée)
Interface `LLMProvider` prévue (Anthropic, OpenAI, …). Le LLM ne reçoit que des résultats déjà calculés et des métadonnées, jamais les données brutes sans consentement explicite journalisé.
