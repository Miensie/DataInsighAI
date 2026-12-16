import type { Locale } from "@/lib/i18n";

type Item = { t: string; d: string };
type Use = { t: string; q: string; d: string };
type Audience = { img: string; alt: string; t: string; d: string };

export type LandingText = {
  nav: { uses: string; demo: string; methods: string; pricing: string; guides: string; contact: string; login: string;
    signupShort: string; signup: string; open: string; switchLabel: string; switchHref: string; switchText: string };
  badge: string; h1a: string; h1b: string; lede: string; ctaStart: string; ctaDemo: string;
  stats: [string, string][];
  cards: { anova: string; anovaResult: string; anovaStats: string; distribution: string; report: string; reportSub: string; srNote: string };
  methodsLabel: string; methods: string[];
  usesTitle: string; usesLede: string; uses: Use[]; usesCta: string;
  demoTitle: string; demoLede: string; demoPoints: string[];
  stepsTitle: string; steps: Item[];
  audiencesTitle: string; audiences: Audience[];
  capabilitiesTitle: string; capabilities: Item[]; qualityCapability: Item; assistantCapability: Item;
  pricingTitle: string; pricingLede: string; pricingError: string; pricingPoints: string[]; compare: string; limit: string;
  rows: { projects: string; datasets: string; fileSize: string; mb: string; analyses: string; tokens: string; tests: string;
    multivariate: string; forecasting: string; ml: string; pareto: string; doe: string; quality: string; export: string; members: string };
  included: string; notIncluded: string;
  ctaFree: string; ctaChoose: string; ctaCreate: string;
  finalTitle: string; finalLede: string; finalCta: string;
  footer: string; footerContact: string; footerGuides: string;
  numberLocale: string;
};

const FR: LandingText = {
  nav: { uses: "Usages", demo: "Démonstration", methods: "Méthodes", pricing: "Offres", guides: "Guides", contact: "Contact",
    login: "Se connecter", signupShort: "S'inscrire", signup: "Créer un compte", open: "Ouvrir mon espace",
    switchLabel: "Read in English", switchHref: "/en", switchText: "EN" },
  badge: "L'analyse de données pour tous",
  h1a: "Vos données parlent.", h1b: "DataEasy les fait comprendre.",
  lede: "Importez un fichier Excel ou CSV : DataEasy choisit les analyses adaptées, les calcule avec un vrai moteur scientifique "
    + "et vous rend des conclusions claires et un rapport prêt à partager. Ventes, qualité, enquêtes, finances ou recherche : "
    + "aucune compétence en statistiques n'est nécessaire.",
  ctaStart: "Commencer gratuitement", ctaDemo: "Voir un calcul en direct",
  stats: [["24", "méthodes statistiques"], ["4", "formats de rapport"], ["5", "parcours guidés par métier"]],
  cards: { anova: "ANOVA à un facteur", anovaResult: "Différence significative", anovaStats: "F = 18,27 · p < 0,001",
    distribution: "Distribution", report: "Rapport PDF prêt", reportSub: "avec votre logo",
    srNote: "Les cartes posées sur la photo sont des exemples d'écrans de DataEasy." },
  methodsLabel: "Méthodes disponibles",
  methods: ["Test t de Welch", "ANOVA à deux facteurs", "Tukey HSD", "Mann-Whitney", "Kruskal-Wallis", "Khi-deux",
    "Shapiro-Wilk", "Régression multiple", "Régression logistique", "Lasso", "Elastic Net", "ACP", "k-means",
    "Classification hiérarchique", "Random Forest", "Prévisions ETS", "Cartes de contrôle", "Capabilité Cpk", "Rapport PDF"],
  usesTitle: "Une question sur vos données, quel que soit votre métier",
  usesLede: "Pour chaque métier, un parcours guidé enchaîne les bonnes analyses. Ou laissez DataEasy examiner votre fichier en un "
    + "clic : il choisit les méthodes, vérifie qu'elles s'appliquent à vos données et vous explique les résultats.",
  uses: [
    { t: "Ventes et commerce", q: "Les ventes diffèrent-elles d'une région à l'autre ? Qu'est-ce qui les fait varier ?",
      d: "Part de chaque région ou produit dans le total, effet du prix ou des remises et prévision des prochains mois." },
    { t: "Qualité et production", q: "Les trois lots ont-ils la même teneur moyenne ?",
      d: "Capabilité (Cp, Cpk) face aux spécifications, Pareto des défauts, comparaison des lots et de leur dispersion." },
    { t: "Enquêtes et satisfaction", q: "La satisfaction dépend-elle de l'âge ou du canal d'achat ?",
      d: "Tableaux croisés, khi-deux, tests non paramétriques adaptés aux notes et aux échelles." },
    { t: "Finances et gestion", q: "Quels facteurs expliquent les écarts de coûts entre les sites ?",
      d: "Régression multiple avec diagnostics, pour savoir ce qui pèse vraiment." },
    { t: "Ressources humaines", q: "Les absences varient-elles selon le service ou l'ancienneté ?",
      d: "Comparaisons, corrélations et regroupement de profils (k-means, classification)." },
    { t: "Études et recherche", q: "Mon mémoire demande une ACP et des tests justifiés.",
      d: "Les 24 méthodes complètes, avec leurs conditions d'application et un rapport reproductible." },
  ],
  usesCta: "Essayer avec mon fichier",
  demoTitle: "Un calcul en direct, pas une image",
  demoLede: "Ce graphique est recalculé dans votre navigateur à chaque tirage : moindres carrés, intervalle de confiance à 95 %, "
    + "R² et p-value. Dans DataEasy, le même principe s'applique à vos fichiers, avec SciPy, statsmodels et scikit-learn côté serveur.",
  demoPoints: ["Chaque résultat indique la méthode, les hypothèses et les conditions vérifiées",
    "Le fichier d'origine n'est jamais modifié : chaque transformation peut être annulée",
    "Les analyses sont enregistrées et peuvent être relancées à l'identique"],
  stepsTitle: "Du fichier au rapport, dans le même espace",
  steps: [
    { t: "Importer", d: "CSV, Excel, JSON ou Parquet. Le profil est établi aussitôt : types, valeurs manquantes, doublons, valeurs aberrantes." },
    { t: "Préparer", d: "Neuf transformations traçables et annulables. Le fichier d'origine n'est jamais modifié." },
    { t: "Analyser", d: "24 méthodes statistiques et multivariées, avec la vérification de leurs conditions d'application." },
    { t: "Modéliser", d: "Régression, classification et prévisions évaluées honnêtement, puis appliquées à vos nouvelles données." },
    { t: "Rapporter", d: "Rapport PDF, Word, Excel ou CSV à votre nom et avec votre logo." },
  ],
  audiencesTitle: "Pensé pour ceux qui décident avec des chiffres",
  audiences: [
    { img: "/images/qualite.jpg", alt: "Technicienne de laboratoire analysant des échantillons", t: "Laboratoires et contrôle qualité",
      d: "Comparez des lots, vérifiez une méthode, suivez la dérive d'un procédé. Chaque test affiche ses conditions d'application." },
    { img: "/images/entreprise.jpg", alt: "Équipe discutant de graphiques de résultats", t: "Entreprises et équipes",
      d: "Ventes, production, satisfaction : passez du tableur à des conclusions chiffrées et partagez-les en rapport à votre logo." },
    { img: "/images/etudes.jpg", alt: "Étudiant travaillant sur des données avec un ordinateur portable", t: "Étudiants et chercheurs",
      d: "Mémoire, thèse ou article : les bonnes méthodes, des résultats reproductibles et une interprétation claire." },
  ],
  capabilitiesTitle: "Les méthodes disponibles",
  capabilities: [
    { t: "Statistiques", d: "Descriptives, corrélations, tests t, ANOVA à un et deux facteurs, Welch, Tukey, Mann-Whitney, Wilcoxon, Kruskal-Wallis, Friedman, khi-deux, Shapiro-Wilk, Lilliefors, Levene, Bartlett." },
    { t: "Régressions", d: "Linéaire multiple avec diagnostics (VIF, Durbin-Watson, Breusch-Pagan, Cook), logistique, polynomiale, Ridge, Lasso, Elastic Net." },
    { t: "Prévisions", d: "Lissage exponentiel (ETS) avec tendance et saisonnalité, choix du modèle par AICc, intervalle de prévision et contrôle sur le passé récent." },
    { t: "Machine Learning", d: "Modèles linéaires, arbres et forêts aléatoires, comparés sur les mêmes données. Enregistrez le meilleur et prédisez sur un nouveau fichier, export CSV." },
    { t: "Analyses multivariées", d: "Analyse en composantes principales (valeurs propres, corrélations, contributions), k-means avec coude et silhouette, classification hiérarchique avec dendrogramme." },
    { t: "Visualisations", d: "Histogrammes, barres, secteurs, courbes, nuages de points, boîtes à moustaches, violons, matrices de corrélation, ACP. Export SVG et PNG." },
  ],
  qualityCapability: { t: "Outils qualité", d: "Cartes de contrôle et règles de Nelson, capabilité (Cp, Cpk, Pp, Ppk), étude R&R, Pareto et plans d'expériences 2^k." },
  assistantCapability: { t: "Assistant IA", d: "Questions en langage naturel ; l'assistant déclenche les vraies analyses et vous les explique." },
  pricingTitle: "Des offres simples, sans engagement",
  pricingLede: "Commencez gratuitement. Quand vous avez besoin de plus, achetez un pass pour la durée choisie : aucun prélèvement automatique, aucune surprise.",
  pricingError: "Les offres n'ont pas pu être chargées.",
  pricingPoints: ["Paiement par Mobile Money ou carte bancaire", "Sans prélèvement automatique", "À l'échéance, retour à l'offre gratuite"],
  compare: "Comparer toutes les limites", limit: "Limite",
  rows: { projects: "Projets", datasets: "Jeux de données", fileSize: "Taille maximale d'un fichier", mb: "Mo",
    analyses: "Analyses par mois", tokens: "Tokens d'assistant IA par mois", tests: "Tests de comparaison et régressions",
    multivariate: "ACP, k-means et classification hiérarchique", forecasting: "Prévisions (séries temporelles)",
    ml: "Machine Learning et prédictions", pareto: "Diagramme de Pareto", doe: "Plans d'expériences (2^k)",
    quality: "Cartes de contrôle, capabilité, étude R&R", export: "Export de rapports", members: "Membres" },
  included: "inclus", notIncluded: "non inclus",
  ctaFree: "Commencer gratuitement", ctaChoose: "Choisir cette offre", ctaCreate: "Créer mon compte",
  finalTitle: "Votre prochaine analyse prend cinq minutes.",
  finalLede: "Créez votre espace gratuitement, importez un fichier et lancez votre premier test. Sans carte bancaire.",
  finalCta: "Créer mon espace gratuit",
  footer: "Analyse de données, statistiques et Machine Learning.", footerContact: "Nous contacter", footerGuides: "Guides",
  numberLocale: "fr-FR",
};

const EN: LandingText = {
  nav: { uses: "Use cases", demo: "Demo", methods: "Methods", pricing: "Pricing", guides: "Guides", contact: "Contact",
    login: "Log in", signupShort: "Sign up", signup: "Create an account", open: "Open my workspace",
    switchLabel: "Lire en français", switchHref: "/", switchText: "FR" },
  badge: "Data analysis for everyone",
  h1a: "Your data has answers.", h1b: "DataEasy makes them clear.",
  lede: "Upload an Excel or CSV file: DataEasy picks the right analyses, runs them on a real scientific engine and gives you "
    + "clear conclusions and a report ready to share. Sales, quality, surveys, finance or research: no statistics background needed.",
  ctaStart: "Start for free", ctaDemo: "See a live calculation",
  stats: [["24", "statistical methods"], ["4", "report formats"], ["5", "guided paths by field"]],
  cards: { anova: "One-way ANOVA", anovaResult: "Significant difference", anovaStats: "F = 18.27 · p < 0.001",
    distribution: "Distribution", report: "PDF report ready", reportSub: "with your logo",
    srNote: "The cards over the photo are examples of DataEasy screens." },
  methodsLabel: "Available methods",
  methods: ["Welch's t-test", "Two-way ANOVA", "Tukey HSD", "Mann-Whitney", "Kruskal-Wallis", "Chi-square",
    "Shapiro-Wilk", "Multiple regression", "Logistic regression", "Lasso", "Elastic Net", "PCA", "k-means",
    "Hierarchical clustering", "Random Forest", "ETS forecasting", "Control charts", "Cpk capability", "PDF report"],
  usesTitle: "A question about your data, whatever your field",
  usesLede: "For each field, a guided path runs the right analyses in sequence. Or let DataEasy examine your file in one click: "
    + "it chooses the methods, checks that they suit your data and explains the results.",
  uses: [
    { t: "Sales and retail", q: "Do sales differ from one region to another? What drives them?",
      d: "Share of each region or product in the total, effect of price or discounts, and a forecast of the coming months." },
    { t: "Quality and production", q: "Do the three batches have the same average content?",
      d: "Capability (Cp, Cpk) against specifications, defect Pareto, comparison of batches and of their spread." },
    { t: "Surveys and satisfaction", q: "Does satisfaction depend on age or purchase channel?",
      d: "Cross-tabulations, chi-square, non-parametric tests suited to ratings and scales." },
    { t: "Finance and management", q: "Which factors explain cost differences between sites?",
      d: "Multiple regression with diagnostics, to see what really matters." },
    { t: "Human resources", q: "Does absenteeism vary by department or seniority?",
      d: "Comparisons, correlations and grouping of profiles (k-means, clustering)." },
    { t: "Studies and research", q: "My thesis requires a PCA and properly justified tests.",
      d: "All 24 methods, with their assumptions checked and a reproducible report." },
  ],
  usesCta: "Try it with my file",
  demoTitle: "A live calculation, not a picture",
  demoLede: "This chart is recomputed in your browser on every draw: least squares, 95% confidence interval, R² and p-value. "
    + "DataEasy applies the same principle to your files, with SciPy, statsmodels and scikit-learn on the server.",
  demoPoints: ["Every result states the method, the hypotheses and the assumptions checked",
    "Your original file is never modified: every transformation can be undone",
    "Analyses are saved and can be re-run exactly"],
  stepsTitle: "From file to report, in one workspace",
  steps: [
    { t: "Import", d: "CSV, Excel, JSON or Parquet. The profile is built at once: types, missing values, duplicates, outliers." },
    { t: "Prepare", d: "Nine traceable, reversible transformations. The original file is never modified." },
    { t: "Analyze", d: "24 statistical and multivariate methods, with their assumptions checked." },
    { t: "Model", d: "Regression, classification and forecasting, honestly evaluated, then applied to your new data." },
    { t: "Report", d: "PDF, Word, Excel or CSV report under your name and with your logo." },
  ],
  audiencesTitle: "Built for people who decide with numbers",
  audiences: [
    { img: "/images/qualite.jpg", alt: "Lab technician analysing samples", t: "Laboratories and quality control",
      d: "Compare batches, validate a method, track process drift. Every test shows its assumptions." },
    { img: "/images/entreprise.jpg", alt: "Team discussing result charts", t: "Companies and teams",
      d: "Sales, production, satisfaction: go from spreadsheet to quantified conclusions and share them in a branded report." },
    { img: "/images/etudes.jpg", alt: "Student working on data with a laptop", t: "Students and researchers",
      d: "Dissertation, thesis or paper: the right methods, reproducible results and a clear interpretation." },
  ],
  capabilitiesTitle: "Available methods",
  capabilities: [
    { t: "Statistics", d: "Descriptive statistics, correlations, t-tests, one- and two-way ANOVA, Welch, Tukey, Mann-Whitney, Wilcoxon, Kruskal-Wallis, Friedman, chi-square, Shapiro-Wilk, Lilliefors, Levene, Bartlett." },
    { t: "Regression", d: "Multiple linear regression with diagnostics (VIF, Durbin-Watson, Breusch-Pagan, Cook), logistic, polynomial, Ridge, Lasso, Elastic Net." },
    { t: "Forecasting", d: "Exponential smoothing (ETS) with trend and seasonality, model selection by AICc, prediction interval and a check on the recent past." },
    { t: "Machine Learning", d: "Linear models, decision trees and random forests compared on the same data. Save the best one and predict on a new file, with CSV export." },
    { t: "Multivariate analysis", d: "Principal component analysis (eigenvalues, correlations, contributions), k-means with elbow and silhouette, hierarchical clustering with dendrogram." },
    { t: "Visualizations", d: "Histograms, bar, pie and line charts, scatter plots, box plots, violin plots, correlation matrices, PCA. SVG and PNG export." },
  ],
  qualityCapability: { t: "Quality tools", d: "Control charts with Nelson rules, capability (Cp, Cpk, Pp, Ppk), gage R&R study, Pareto and 2^k design of experiments." },
  assistantCapability: { t: "AI assistant", d: "Questions in plain language; the assistant runs the real analyses and explains them to you." },
  pricingTitle: "Simple plans, no commitment",
  pricingLede: "Start for free. When you need more, buy a pass for the period you choose: no automatic renewal, no surprises.",
  pricingError: "Plans could not be loaded.",
  pricingPoints: ["Pay by Mobile Money or card", "No automatic renewal", "When the pass ends, you return to the free plan"],
  compare: "Compare all limits", limit: "Limit",
  rows: { projects: "Projects", datasets: "Datasets", fileSize: "Maximum file size", mb: "MB",
    analyses: "Analyses per month", tokens: "AI assistant tokens per month", tests: "Comparison tests and regression",
    multivariate: "PCA, k-means and hierarchical clustering", forecasting: "Forecasting (time series)",
    ml: "Machine Learning and predictions", pareto: "Pareto chart", doe: "Design of experiments (2^k)",
    quality: "Control charts, capability, gage R&R", export: "Report export", members: "Members" },
  included: "included", notIncluded: "not included",
  ctaFree: "Start for free", ctaChoose: "Choose this plan", ctaCreate: "Create my account",
  finalTitle: "Your next analysis takes five minutes.",
  finalLede: "Create your free workspace, upload a file and run your first test. No card required.",
  finalCta: "Create my free workspace",
  footer: "Data analysis, statistics and Machine Learning.", footerContact: "Contact us", footerGuides: "Guides",
  numberLocale: "en-US",
};

export const LANDING: Record<Locale, LandingText> = { fr: FR, en: EN };
