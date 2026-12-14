# DataEasy (v0.6.0)

Plateforme SaaS d'analyse de données (anciennement DataInsight AI). Le nom technique du dépôt, des dossiers et du moteur (`datainsight_engine`) est conservé.

Cette livraison couvre les **8 phases du plan, avec les limites listées ci-dessous** (une version prête pour des utilisateurs pilotes, pas encore pour une mise en production : voir « Avant toute mise en production »). Tout ce qui est marqué ✅ a été exécuté et testé dans l'environnement de livraison ; rien n'est simulé : les résultats statistiques viennent de SciPy / Statsmodels.

## Statut des fonctionnalités

Légende : ✅ implémenté et testé · 🟡 implémenté, non vérifié complètement · ⛔ non implémenté

| Domaine | Statut | Détail |
|---|---|---|
| Inscription, connexion, déconnexion | ✅ | Argon2, cookies httpOnly, rotation des jetons de rafraîchissement + détection de réutilisation |
| Mot de passe oublié | 🟡 | Flux complet testé (jeton à usage unique, 1 h). **Aucun e-mail n'est envoyé** : en dev le lien est écrit dans les logs ; brancher un fournisseur dans `send_reset_email` |
| Projets (CRUD), historique d'analyses, duplication | ✅ | Duplication = relance avec mêmes paramètres (compte dans le quota) |
| Isolation entre organisations | ✅ | Testée sur toutes les routes de lecture/écriture |
| Quotas et droits par offre (FREE/STARTER/PROFESSIONAL/BUSINESS) | ✅ | Vérifiés côté serveur. Valeurs de `plans.py` à ajuster commercialement |
| Import CSV, XLSX, JSON, Parquet | ✅ | Validation d'extension, signature de fichier, taille par offre ; CSV `;` et Windows-1252 gérés |
| Import XLS (ancien format) | ⛔ | Nécessite `xlrd` |
| Profilage (types, manquants, doublons, aberrants IQR, constantes, formats incohérents) | ✅ | |
| Transformations traçables et annulables | ✅ | 9 opérations (doublons, manquants, imputation, standardisation, min-max, conversion de type, renommage, filtre par plage, **variable calculée** via liste blanche de fonctions — jamais d'évaluation de texte libre). Données d'origine jamais modifiées. Interface de préparation dans le Data Explorer (🟡 non vérifiée visuellement) |
| Statistiques descriptives, corrélations | ✅ | Pearson/Spearman/Kendall |
| Tests : t (Student/Welch), t apparié, ANOVA 1 facteur, post-hoc de Tukey, ANOVA de Welch, ANOVA à deux facteurs (avec interaction), Mann-Whitney, Wilcoxon, Kruskal-Wallis, Friedman, khi-deux, Shapiro-Wilk, Kolmogorov-Smirnov (Lilliefors), Levene, Bartlett | ✅ | Hypothèses, ddl, p-value, taille d'effet, décision, interprétation, vérification des conditions |
| ANOVA à mesures répétées (avec sphéricité), ANOVA à plus de 2 facteurs, post-hoc de Games-Howell, post-hoc non paramétriques, tests de puissance | ⛔ | |
| Régression linéaire multiple (R², R² aj., RMSE, MAE, MSE, MAPE, IC, VIF, Durbin-Watson, Breusch-Pagan, Cook) | ✅ | |
| Régression logistique (odds ratios, IC, pseudo-R²) | ✅ | Évaluation prédictive (ROC, etc.) : ⛔ |
| Intervalles de prédiction | 🟡 | Fonction `predict_linear` testée dans le moteur, non exposée par l'API |
| Régression polynomiale (degré 2 à 5, 1 variable), Ridge, Lasso, Elastic Net (hyperparamètres par validation croisée, coefficients standardisés) | ✅ | Pas de p-values pour les modèles pénalisés (inférence classique non valide). Polynomiale : l'affichage de la courbe est vérifié dans un DOM simulé, pas dans un vrai navigateur |
| Espace « Analyse statistique » (page dédiée + panneau du Data Explorer) : 24 analyses (dont 3 multivariées), résultats structurés (hypothèses, conditions, décision, taille d'effet, diagnostics, graphiques), historique, relance, suppression | 🟡 | Offres : les analyses non incluses sont grisées. Rendu visuel non vérifié dans un navigateur |
| Interface : page d'accueil commerciale (démonstration animée d'une régression calculée en direct), connexion, tableau de bord (chiffres clés, quotas, dernières activités), projets, Data Explorer, Analyse statistique, Machine Learning, Visualisations, Assistant IA, Rapports, Offre, Paramètres | 🟡 | Identité « carnet de laboratoire » (bleu nuit, bleu électrique, papier millimétré ; police IBM Plex Sans auto-hébergée). Animations sur mesure, désactivées si « réduire les animations » est demandé par le système. Pages principales vérifiées dans Chromium (bureau et iPhone 13, sans débordement horizontal) ; **pas de tests automatisés d'interface**, Safari/Firefox non essayés |
| Visualisations : histogramme, barres, secteurs, courbe (zoom par glissière), nuage de points, boîtes à moustaches, violons (densité par noyau), matrice de corrélation, ACP (scores + corrélations variables-composantes) | 🟡 | Données calculées par le moteur (ACP recoupée avec scikit-learn, densités intégrant à 1). Titre, titres d'axes et légende modifiables. Rendu vérifié dans Chromium (violons, ACP, secteurs). Export SVG/PNG codé, **non essayé** en téléchargement. Courbes ROC/calibration, graphiques de prédiction, export PDF d'un graphique, tableaux de bord personnalisés : ⛔ |
| Machine Learning supervisé | 🟡 | Régression linéaire, Random Forest et arbres ; classification logistique, Random Forest et arbres ; comparaison sans sélection automatique, split test tenu à l'écart, validation croisée (2–10 plis), imputation des variables explicatives, métriques et importance des variables. Le déploiement Docker utilise Python 3.12. |
| Analyses multivariées : ACP complète (valeurs propres, éboulis, corrélations variables–composantes, contributions, plan factoriel, critère de Kaiser), k-means (coude, silhouette, profils des groupes, projection), classification ascendante hiérarchique (Ward/moyen/complet/simple, dendrogramme, corrélation cophénétique) | ✅ | Offres Starter et au-delà. ACP recoupée avec la décomposition SVD ; rendu vérifié dans Chromium. Plans d'expériences, chimiométrie (PLS…) : ⛔ |
| Prédictions sur de nouvelles données | ✅ | Page Machine Learning : « Entraîner et enregistrer » (évaluation sur échantillon de test + validation croisée, puis modèle final ré-entraîné sur toutes les lignes), puis application à un autre jeu de données du projet : aperçu de 50 lignes et CSV complet (colonnes d'origine + prédiction + probabilités en classification). Les fichiers de modèles (joblib) sont signés HMAC avec `SECRET_KEY` et ne sont rechargés qu'après vérification : **changer `SECRET_KEY` rend les modèles existants inutilisables (il faut les ré-entraîner)**. Aucun import de modèle externe (risque d'exécution de code). Offres Professional et Business |
| Équipe (offre Business, 10 membres) | ✅ | Le propriétaire crée un lien d'invitation (7 jours, usage unique) et l'envoie lui-même : **aucun e-mail n'est envoyé par le serveur**. Les membres partagent projets, données, analyses et modèles ; seul le propriétaire gère l'équipe, l'offre et la suppression de l'espace. Un membre qui supprime son compte ne supprime que son compte. Un même e-mail ne peut appartenir qu'à un seul espace. Pas encore de rôles plus fins (lecture seule…) |
| Paiement Chariow : pass prépayés (Mobile Money, carte… selon le pays), activation/prolongation de l'offre, retour automatique en FREE à l'échéance, historique des paiements | 🟡 | Contrat d'API repris de chariow.dev ; 9 tests avec l'API Chariow simulée au niveau HTTP. **Jamais testé contre le vrai Chariow** (pas de clé ici). Pas de prélèvement automatique (non documenté par Chariow) — voir `CHARIOW_INTEGRATION.md` |
| Assistant IA (Anthropic / OpenAI / compatibles OpenAI) | 🟡 | Boucle d'outils branchée au moteur (le modèle déclenche les vraies analyses), consentement de l'organisation, quota de tokens, signalement des chiffres non retrouvés dans les résultats. Testé avec un fournisseur simulé et dans un navigateur ; **jamais testé avec un vrai fournisseur** (pas de clé ici) |
| Rapports PDF, Word, Excel, CSV | ✅ | Les 9 parties demandées (titre, données, objectif, méthodologie, résultats, tableaux et graphiques, interprétations, conclusion, limites), nom et logo de l'organisation. Interprétations = celles du moteur (aucun texte généré par une IA). Conclusion vide → synthèse des décisions, signalée comme automatique. Contenu des 4 formats vérifié par les tests contre les résultats enregistrés ; mise en page PDF contrôlée visuellement. Réservé aux offres payantes |
| Paramètres : profil, mot de passe, nom et logo de l'organisation, équipe, suppression du compte | ✅ | Changer de mot de passe déconnecte les autres appareils |
| CinetPay / Paystack, administration de la plateforme (back-office) | ⛔ | |
| Migrations Alembic | ✅ | Montée/descente vérifiées sur SQLite et PostgreSQL 16 ; suite de tests API complète passée sur PostgreSQL 16 |
| Docker Compose | 🟡 | **Jamais lancé** (Docker indisponible à la livraison) |
| Stockage S3 | 🟡 | Testé contre un S3 simulé (moto) ; jamais contre un vrai fournisseur |

## Tests réalisés

- Moteur : 41 tests (dont ACP/k-means/CAH et entraînement + prédiction). Valeurs calculées à la main (variance, ANOVA à 1 et 2 facteurs, Friedman, Lilliefors, d de Cohen), recoupements avec SciPy, Statsmodels, NumPy (`lstsq`, `polyfit`), propriétés mathématiques (ridge ne peut pas augmenter la norme des coefficients), reproductibilité.
- API : 63 tests (modèles enregistrés et prédictions, signature altérée refusée, isolation, invitations et limite de 10 membres, rapports dans les 4 formats, paramètres, logo, activité, auth, CSRF, rotation, isolation, quotas, import, transformations, graphiques, analyses statistiques, suppression effective, Chariow simulé, assistant IA avec fournisseur simulé et adaptateurs Anthropic/OpenAI sur de vrais objets des SDK).
- Assistant IA : parcours vérifié dans Chromium (consentement → question → profil → analyse → réponse avec chiffre inventé signalé).
- Interface : parcours vérifié dans Chromium (inscription → tableau de bord → visualisations → paramètres avec logo → génération et téléchargement d'un rapport PDF), en bureau et en mobile. `next build` et la construction Cloudflare (`npm run build:vinext`) réussissent ; les polices sont bien incluses dans le paquet Cloudflare.
- Démonstration de la page d'accueil : les fonctions statistiques en JavaScript (`lib/stats.ts` : p-value et quantile de Student, moindres carrés) ont été recoupées avec SciPy (écarts < 1e-12).
- Parcours de bout en bout : API + Next.js démarrés, inscription → projet → import CSV → transformation → analyse via le proxy `/api`.

## Lancer en local (sans Docker)

Prérequis : Python ≥ 3.11, Node ≥ 20.

**Windows (PowerShell)**
```powershell
python -m venv .venv
.\.venv\Scripts\Activate.ps1
python -m pip install -e .\packages\engine -e ".\apps\api[dev]"

# API : créer apps\api\.env contenant la ligne  REFRESH_COOKIE_PATH=/api/auth
cd apps\api
python -m uvicorn app.main:app --reload --port 8000

# Frontend (autre terminal)
cd apps\web
npm install
npm run dev          # http://localhost:3000
```

**Linux / macOS**
```bash
python -m venv .venv && source .venv/bin/activate
python -m pip install -e packages/engine -e "apps/api[dev]"
cd apps/api && echo "REFRESH_COOKIE_PATH=/api/auth" > .env
python -m uvicorn app.main:app --reload --port 8000
# autre terminal : cd apps/web && npm install && npm run dev
```

Tests : `python -m pytest` dans `packages/engine`, puis dans `apps/api`.

## Avec Docker (à valider de votre côté)

```bash
cp .env.example .env        # puis changer SECRET_KEY et POSTGRES_PASSWORD
docker compose up --build
```
Si ça échoue, les endroits les plus probables sont : `apps/api/Dockerfile` (chemins de copie), l'URL de connexion PostgreSQL, et la migration Alembic sur PostgreSQL (jamais exécutée).

## Avant toute mise en production

1. `ENV=production`, `SECRET_KEY` aléatoire ≥ 32 caractères, `COOKIE_SECURE=true`, HTTPS devant l'application (le démarrage refuse sinon).
2. Envoi réel des e-mails de réinitialisation.
3. **Limitation du débit** (connexion, inscription, import) : non implémentée.
4. **Limites de ressources des calculs** : les analyses s'exécutent dans le processus de l'API, sans délai maximal ni quota mémoire. Prévoir un worker isolé (file de tâches) avant d'accepter des fichiers volumineux.
5. Stockage S3 réel (ex. Cloudflare R2) et sauvegardes de la base.
6. Antivirus / analyse des fichiers importés.
7. Journal d'audit : les événements sont écrits en base, aucune interface de consultation.
8. Les modèles ML exportés (joblib/pickle) ne devront **jamais** être rechargés depuis des fichiers fournis par un utilisateur (exécution de code).

## Déploiement de l'API sur Render (https://datainsighai.onrender.com)

Service Web Render construit avec `apps/api/Dockerfile` (contexte : racine du dépôt). Au démarrage, le conteneur applique
les migrations (`alembic upgrade head`) puis écoute sur le port fourni par Render (`$PORT`).
Si le service utilise plutôt l'environnement **Python** de Render (sans Docker) : commande de build
`pip install ./packages/engine "./apps/api[s3]"`, commande de démarrage
`cd apps/api && alembic upgrade head && uvicorn app.main:app --host 0.0.0.0 --port $PORT`.

| Variable | Valeur |
|---|---|
| `ENV` | `production` |
| `SECRET_KEY` | 48 caractères aléatoires : `python -c "import secrets; print(secrets.token_urlsafe(48))"` |
| `COOKIE_SECURE` | `true` |
| `REFRESH_COOKIE_PATH` | `/api/auth` |
| `ALLOWED_ORIGINS` / `DOMAIN` | `https://datainsighai.koffimiensie.workers.dev` |
| `DATABASE_URL` | **Supabase, pooler partagé en mode transaction** : `postgres://postgres.<ref>:<mot de passe>@aws-0-<région>.pooler.supabase.com:6543/postgres` (copié depuis Supabase > Connect). La connexion directe `db.<ref>.supabase.co` est en IPv6 et Render ne sort pas en IPv6. Avec le port 6543, l'API désactive les requêtes préparées et le pool local (recommandations Render/Supabase) ; `DB_TRANSACTION_POOLER=true` force ce mode si besoin |
| `STORAGE_BACKEND`, `S3_BUCKET`, `S3_ENDPOINT_URL`, `S3_FORCE_PATH_STYLE` | Supabase Storage : `s3`, un bucket **privé** (ex. `datainsight`), `https://<ref>.storage.supabase.co/storage/v1/s3`, `true` |
| `AWS_ACCESS_KEY_ID`, `AWS_SECRET_ACCESS_KEY`, `AWS_DEFAULT_REGION` | clés S3 générées dans Supabase > Storage > S3 ; région du projet indiquée sur la même page |
| `CHARIOW_API_KEY`, `CHARIOW_PULSE_SECRET`, `CHARIOW_OFFERS` | voir `CHARIOW_INTEGRATION.md` |
| `AI_PROVIDER`, `AI_MODEL`, clé IA | facultatif (assistant IA) |

Côté Cloudflare : variable de build `API_URL=https://datainsighai.onrender.com`, puis redéployer (l'adresse est figée au build).
Le navigateur ne parle qu'à `…workers.dev/api/…`, qui relaie vers Render : les cookies restent sur le domaine du site.

**Limites de l'offre gratuite de Render** (documentation Render, décembre 2026) :
- **Disque éphémère** : tout fichier écrit localement (fichiers importés, rapports, logo) disparaît à chaque redéploiement ou
  redémarrage. La base est sur Supabase ; les fichiers doivent aller dans Supabase Storage (`STORAGE_BACKEND=s3`).
- **Supabase (offre gratuite)** : un projet sans activité suffisante pendant 7 jours est mis en pause (données conservées,
  restauration manuelle depuis le tableau de bord).
- **Mise en veille après 15 min sans trafic**, environ 1 min pour redémarrer : la première requête est lente, et la première
  tentative d'un Pulse Chariow (délai de 30 s) peut échouer ; Chariow réessaie (10 s, 100 s, ~17 min, ~2 h 47).

Vérifié ici : migrations montées/descendues et **les 53 tests de l'API passent sur PostgreSQL 16, en direct et à travers
PgBouncer en mode transaction** (comme le pooler Supabase) ; stockage S3 testé contre un S3 simulé (moto), y compris
l'adressage « path-style ». Non vérifié : Render, Supabase et Supabase Storage réels (pas d'accès réseau à ces services).

## Déploiement du frontend sur Cloudflare (Workers)

Le frontend est compatible avec la méthode « vinext » recommandée par Cloudflare (vérifiée avec `npx vinext check` : 100 % compatible ; build Cloudflare réussi). **vinext est signalé en bêta par Cloudflare** : vérifie sa documentation actuelle.

Dans Cloudflare (Workers Builds) :

| Champ | Valeur |
|---|---|
| Répertoire racine (*Root directory*) | `apps/web` |
| Commande de build | *(vide)* — la commande de déploiement construit elle-même |
| Commande de déploiement | `npm run deploy:vinext` |
| Variable de build `API_URL` | URL HTTPS publique de l'API (ex. `https://api.mondomaine.com`) |

Remarques :
- `API_URL` est **intégrée au build** : si l'adresse de l'API change, il faut redéployer.
- **Sans API hébergée et joignable, la page d'accueil s'affiche mais la connexion échoue.** L'API (FastAPI + PostgreSQL) doit être hébergée ailleurs : je n'ai pas vérifié que ses dépendances scientifiques (pandas, SciPy, Statsmodels) fonctionnent sur Cloudflare.
- Pas de build Docker du frontend : `NEXT_OUTPUT=standalone` y est défini ; sur Cloudflare cette option doit rester absente.
- À vérifier au premier essai : que les cookies de connexion traversent bien le proxy `/api`.

## Rapports

Espace **Rapports** : choisir un projet, cocher jusqu'à 30 analyses, saisir titre, objectif et conclusion, choisir le format. Les fichiers sont stockés (comme les jeux de données) et téléchargeables ; supprimer le projet ou le compte les supprime. Dépendances serveur ajoutées : `reportlab`, `python-docx`, `openpyxl`, `matplotlib`, `pillow`. Les graphiques construits à partir des données ne sont inclus que si le jeu de données n'a pas été transformé depuis l'analyse (sinon ils ne correspondraient plus au résultat).

## Assistant IA

Variables (dans `apps/api/.env` ou sur Render) : `AI_PROVIDER` (`anthropic`, `openai` ou `gemini`), `AI_MODEL` (identifiant exact du modèle chez le fournisseur ; aucune valeur par défaut, vérifiez-le dans la documentation du fournisseur), `ANTHROPIC_API_KEY`, `OPENAI_API_KEY` ou `GEMINI_API_KEY` (Google AI Studio, via la couche de compatibilité OpenAI de Google, encore en bêta), optionnellement `AI_BASE_URL` (API compatible OpenAI), `AI_MAX_OUTPUT_TOKENS`, `AI_MAX_TOOL_ROUNDS`.

- `AI_PROVIDER_MAY_TRAIN=true` affiche un avertissement sur l'écran de consentement quand l'offre du fournisseur réutilise les données (cas du quota gratuit de Gemini).
- Le propriétaire de l'espace doit donner son **consentement** (page Assistant IA) avant tout envoi ; il peut le retirer.
- Envoyé au fournisseur : la question, l'historique, le **profil agrégé** et les résultats d'analyses. **Jamais les lignes brutes.**
- Le modèle ne calcule rien : il appelle des outils (`get_dataset_profile`, `list_analysis_kinds`, `run_analysis`, `list_previous_analyses`, `get_analysis_result`). `run_analysis` passe par les mêmes contrôles que l'API (offre, quota, validation stricte) et enregistre l'analyse.
- Chaque nombre significatif de la réponse est comparé aux nombres des résultats transmis ; ceux qui ne sont pas retrouvés sont affichés en avertissement. C'est une heuristique : un nombre correctement dérivé (une différence, par exemple) sera aussi signalé.
- Les tokens consommés (toutes les étapes) sont comptés par organisation et par mois (`ai_tokens_per_month` dans `plans.py`). Le coût en monnaie n'est pas calculé.

Si l'assistant n'est pas configuré, les utilisateurs voient seulement « L'assistant IA est momentanément indisponible » ; le détail (variables manquantes) est écrit dans les journaux de l'API au démarrage.

## Identité visuelle

Logo : une droite ajustée et les écarts (résidus) de trois observations, sur une tuile bleu électrique (`#2f6bff`, droite bleu nuit `#0b1f4b`). Fichiers : `apps/web/public/icon.svg` (favicon), `favicon.ico`, `apple-touch-icon.png`, `icon-192.png`, `icon-512.png` ; composant `components/Logo.tsx`.

## Page d'accueil : vidéo et photos

- Vidéo de fond du haut de page : `apps/web/public/videos/hero.mp4` (verticale, sans son ; jouée seulement sur écran large, jamais si l'utilisateur demande moins d'animations ou active l'économie de données). Sans vidéo, `public/images/hero-poster.jpg` s'affiche.
- Photos des sections : `public/images/qualite.jpg`, `entreprise.jpg`, `etudes.jpg`, `equipe.jpg`. Une photo manquante est remplacée par un aplat aux couleurs de la marque. Vérifiez que vous avez le droit d'utiliser chaque image ou vidéo.

## Paiement

Stripe a été abandonné (pays non éligible). Le paiement passe par **Chariow**, sous forme de pass prépayés : voir `CHARIOW_INTEGRATION.md`. Sans clés Chariow, le paiement est désactivé et toutes les organisations restent sur leur offre.

## Structure

```
apps/api         FastAPI, SQLAlchemy, Alembic, tests ; app/ai (assistant), app/reports (rapports)
apps/web         Next.js (App Router), Tailwind ; design dans app/globals.css (jetons, animations)
packages/engine  Moteur scientifique indépendant et testé
docs/            Architecture
```

## Prochaines étapes proposées

1. Tester le paiement Chariow avec un vrai produit (et vérifier le rachat d'un même pass) ; rappel par e-mail avant l'échéance d'un pass.
2. Avant production : PostgreSQL + Docker validés, envoi réel des e-mails, limitation de débit, worker de calcul isolé avec limites de ressources, politique de conservation des fichiers.
3. Courbes ROC et de calibration ; intervalles de prédiction pour la régression linéaire.
4. ANOVA à mesures répétées, Games-Howell, analyse de puissance ; plans d'expériences et chimiométrie (PLS).
5. Back-office d'administration ; envoi automatique des invitations par e-mail ; rôles « lecture seule ».

## Réinitialisation du mot de passe

Pages : `/forgot-password` (demande) et `/reset-password?token=…` (nouveau mot de passe), lien « Mot de passe oublié ? » sur la page de connexion.
**Aucun e-mail n'est encore envoyé** : en développement, le lien apparaît dans le terminal de l'API (ligne `[DEV] Lien de réinitialisation…`). Avant la mise en ligne, brancher un fournisseur d'e-mail dans `send_reset_email` (`apps/api/app/routers/auth.py`).
