import type { IconName } from "@/components/Icons";
import type { Locale } from "@/lib/i18n";

type Item = { t: string; d: string };
type Use = { t: string; q: string; d: string; img: string; alt: string; icon: IconName; tools: string[] };
type Faq = { q: string; a: string };

export type LandingText = {
  nav: { uses: string; demo: string; methods: string; pricing: string; guides: string; contact: string; login: string;
    signupShort: string; signup: string; open: string; switchLabel: string; switchHref: string; switchText: string };
  badge: string; h1a: string; h1b: string; lede: string; ctaStart: string; ctaDemo: string;
  heroChecks: string[]; heroAlt: string;
  stats: [number, string][];
  cards: { anova: string; anovaResult: string; anovaStats: string; distribution: string; report: string; reportSub: string; srNote: string; cpk: string; cpkValue: string; cpkNote: string };
  methodsLabel: string; methods: string[];
  usesTitle: string; usesLede: string; uses: Use[]; usesCta: string; usesAnswer: string; usesTools: string;
  demoTitle: string; demoLede: string; demoPoints: string[];
  stepsTitle: string; stepsLede: string; steps: Item[];
  capabilitiesTitle: string; capabilitiesLede: string; capabilities: Item[]; qualityCapability: Item; assistantCapability: Item;
  pricingTitle: string; pricingLede: string; pricingError: string; pricingPoints: string[]; compare: string; limit: string;
  rows: { projects: string; datasets: string; fileSize: string; mb: string; analyses: string; tokens: string; tests: string;
    multivariate: string; forecasting: string; ml: string; pareto: string; doe: string; quality: string; validation: string; export: string; members: string };
  included: string; notIncluded: string;
  ctaFree: string; ctaChoose: string; ctaCreate: string;
  faqTitle: string; faqLede: string; faq: Faq[];
  finalTitle: string; finalPoints: string[]; finalLede: string; finalCta: string;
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
    + "et vous rend des conclusions claires, puis un rapport prêt à partager dès l'offre Starter. Ventes, qualité, enquêtes, finances ou recherche : "
    + "aucune compétence en statistiques n'est nécessaire.",
  ctaStart: "Commencer gratuitement", ctaDemo: "Voir un calcul en direct",
  heroChecks: ["Offre gratuite", "Sans carte bancaire", "Résultats expliqués en français simple"],
  heroAlt: "Analyste examinant des graphiques sur deux écrans",
  stats: [[24, "méthodes statistiques"], [4, "formats de rapport"], [5, "parcours guidés par métier"], [8, "guides pratiques"]],
  cards: { anova: "ANOVA à un facteur", anovaResult: "Différence significative", anovaStats: "F = 18,27 · p < 0,001",
    distribution: "Distribution", report: "Rapport PDF prêt", reportSub: "avec votre logo",
    srNote: "Les cartes posées sur la photo sont des exemples d'écrans de DataEasy, avec des valeurs illustratives.",
    cpk: "Capabilité", cpkValue: "Cpk 1,67", cpkNote: "procédé capable" },
  methodsLabel: "Méthodes disponibles",
  methods: ["Test t de Welch", "ANOVA à deux facteurs", "Tukey HSD", "Mann-Whitney", "Kruskal-Wallis", "Khi-deux",
    "Shapiro-Wilk", "Régression multiple", "Régression logistique", "Lasso", "Elastic Net", "ACP", "k-means",
    "Classification hiérarchique", "Random Forest", "Prévisions ETS", "Cartes de contrôle", "Capabilité Cpk", "Rapport PDF"],
  usesTitle: "Une question sur vos données, quel que soit votre métier",
  usesLede: "Pour chaque métier, un parcours guidé enchaîne les bonnes analyses. Ou laissez DataEasy examiner votre fichier en un "
    + "clic : il choisit les méthodes, vérifie qu'elles s'appliquent à vos données et vous explique les résultats.",
  uses: [
    { t: "Ventes et commerce", q: "Les ventes diffèrent-elles d'une région à l'autre ? Qu'est-ce qui les fait varier ?",
      d: "Part de chaque région ou produit dans le total, effet du prix ou des remises et prévision des prochains mois.",
      img: "/images/metier-ventes.jpg", alt: "Boutique, téléphone et ordinateur affichant des courbes de ventes", icon: "cart",
      tools: ["Comparaison des régions", "Régression sur le prix et les remises", "Prévision des prochains mois"] },
    { t: "Qualité et production", q: "Les trois lots ont-ils la même teneur moyenne ?",
      d: "Capabilité (Cp, Cpk) face aux spécifications, Pareto des défauts, comparaison des lots et de leur dispersion.",
      img: "/images/metier-qualite.jpg", alt: "Technicienne au microscope devant un écran d'analyse", icon: "flask",
      tools: ["ANOVA et test de Tukey", "Capabilité Cp, Cpk", "Cartes de contrôle et Pareto"] },
    { t: "Enquêtes et satisfaction", q: "La satisfaction dépend-elle de l'âge ou du canal d'achat ?",
      d: "Tableaux croisés, khi-deux, tests non paramétriques adaptés aux notes et aux échelles.",
      img: "/images/metier-enquetes.jpg", alt: "Rapports d'étude de marché et graphiques posés sur une table", icon: "chat",
      tools: ["Tableaux croisés", "Test du khi-deux", "Mann-Whitney et Kruskal-Wallis"] },
    { t: "Finances et gestion", q: "Quels facteurs expliquent les écarts de coûts entre les sites ?",
      d: "Régression multiple avec diagnostics, pour savoir ce qui pèse vraiment.",
      img: "/images/metier-finances.jpg", alt: "Poignée de main lors d'une réunion d'affaires", icon: "coins",
      tools: ["Régression multiple", "Diagnostics VIF et Cook", "Prévisions des dépenses"] },
    { t: "Ressources humaines", q: "Les absences varient-elles selon le service ou l'ancienneté ?",
      d: "Comparaisons, corrélations et regroupement de profils (k-means, classification).",
      img: "/images/metier-rh.jpg", alt: "Équipe qui se félicite autour d'une table de réunion", icon: "people",
      tools: ["Comparaison des services", "Corrélations", "Regroupement de profils (k-means)"] },
    { t: "Études et recherche", q: "Mon mémoire demande une ACP et des tests justifiés.",
      d: "Les 24 méthodes complètes, avec leurs conditions d'application et un rapport reproductible.",
      img: "/images/metier-etudes.jpg", alt: "Étudiants travaillant sur des ordinateurs portables en salle", icon: "cap",
      tools: ["ACP et classification", "Tests avec conditions vérifiées", "Rapport Word ou PDF reproductible"] },
  ],
  usesCta: "Essayer avec mon fichier", usesAnswer: "Ce que DataEasy fait pour vous", usesTools: "Analyses utilisées",
  demoTitle: "Un calcul en direct, pas une image",
  demoLede: "Ce graphique est recalculé dans votre navigateur à chaque tirage : moindres carrés, intervalle de confiance à 95 %, "
    + "R² et p-value. Dans DataEasy, le même principe s'applique à vos fichiers, avec SciPy, statsmodels et scikit-learn côté serveur.",
  demoPoints: ["Chaque résultat indique la méthode, les hypothèses et les conditions vérifiées",
    "Le fichier d'origine n'est jamais modifié : chaque transformation peut être annulée",
    "Les analyses sont enregistrées et peuvent être relancées à l'identique"],
  stepsTitle: "Du fichier au rapport, dans le même espace",
  stepsLede: "Cinq étapes, sans installer de logiciel ni écrire de code.",
  steps: [
    { t: "Importer", d: "CSV, Excel, JSON ou Parquet. Le profil est établi aussitôt : types, valeurs manquantes, doublons, valeurs aberrantes." },
    { t: "Préparer", d: "Neuf transformations traçables et annulables. Le fichier d'origine n'est jamais modifié." },
    { t: "Analyser", d: "24 méthodes statistiques et multivariées, avec la vérification de leurs conditions d'application." },
    { t: "Modéliser", d: "Régression, classification et prévisions évaluées honnêtement, puis appliquées à vos nouvelles données." },
    { t: "Rapporter", d: "Rapport PDF, Word, Excel ou CSV à votre nom et avec votre logo." },
  ],
  capabilitiesTitle: "Tout ce qu'il faut pour analyser vos données",
  capabilitiesLede: "Des statistiques de base au Machine Learning, chaque méthode est calculée par le moteur scientifique et expliquée.",
  capabilities: [
    { t: "Statistiques", d: "Descriptives, corrélations, tests t, ANOVA à un et deux facteurs, Welch, Tukey, Mann-Whitney, Wilcoxon, Kruskal-Wallis, Friedman, khi-deux, Shapiro-Wilk, Lilliefors, Levene, Bartlett." },
    { t: "Régressions", d: "Linéaire multiple avec diagnostics (VIF, Durbin-Watson, Breusch-Pagan, Cook), logistique, polynomiale, Ridge, Lasso, Elastic Net." },
    { t: "Prévisions", d: "Lissage exponentiel (ETS) avec tendance et saisonnalité, choix du modèle par AICc, intervalle de prévision et contrôle sur le passé récent." },
    { t: "Machine Learning", d: "Modèles linéaires, arbres et forêts aléatoires, comparés sur les mêmes données. Enregistrez le meilleur et prédisez sur un nouveau fichier, export CSV." },
    { t: "Analyses multivariées", d: "Analyse en composantes principales (valeurs propres, corrélations, contributions), k-means avec coude et silhouette, classification hiérarchique avec dendrogramme, régression PLS." },
    { t: "Visualisations", d: "Histogrammes, barres, secteurs, courbes, nuages de points, boîtes à moustaches, violons, matrices de corrélation, ACP. Export SVG et PNG." },
  ],
  qualityCapability: { t: "Outils qualité", d: "Cartes de contrôle et règles de Nelson, capabilité (Cp, Cpk, Pp, Ppk), étude R&R, Pareto, plans d'expériences 2^k et validation de méthode d'analyse (profil d'exactitude)." },
  assistantCapability: { t: "Assistant IA", d: "Questions en langage naturel ; l'assistant déclenche les vraies analyses et vous les explique." },
  pricingTitle: "Des offres simples, sans engagement",
  pricingLede: "Commencez gratuitement. Quand vous avez besoin de plus, achetez un pass pour la durée choisie : aucun prélèvement automatique, aucune surprise.",
  pricingError: "Les offres n'ont pas pu être chargées.",
  pricingPoints: ["Paiement par Mobile Money ou carte bancaire", "Sans prélèvement automatique", "À l'échéance, retour à l'offre gratuite"],
  compare: "Comparer toutes les limites", limit: "Limite",
  rows: { projects: "Projets", datasets: "Jeux de données", fileSize: "Taille maximale d'un fichier", mb: "Mo",
    analyses: "Analyses par mois", tokens: "Tokens d'assistant IA par mois", tests: "Tests de comparaison et régressions",
    multivariate: "ACP, PLS, k-means et classification hiérarchique", forecasting: "Prévisions (séries temporelles)",
    ml: "Machine Learning et prédictions", pareto: "Diagramme de Pareto", doe: "Plans d'expériences (2^k)",
    quality: "Cartes de contrôle et capabilité",
    validation: "Étude R&R et validation de méthode", export: "Export de rapports", members: "Membres" },
  included: "inclus", notIncluded: "non inclus",
  ctaFree: "Commencer gratuitement", ctaChoose: "Choisir cette offre", ctaCreate: "Créer mon compte",
  faqTitle: "Questions fréquentes", faqLede: "Une autre question ? Écrivez-nous depuis la page Contact.",
  faq: [
    { q: "Faut-il savoir faire des statistiques ?", a: "Non. L'analyse en un clic choisit les méthodes adaptées à votre fichier, vérifie leurs conditions d'application et explique chaque résultat en phrases simples. Les parcours par métier vous guident pas à pas." },
    { q: "Quels fichiers puis-je importer ?", a: "CSV, Excel, JSON ou Parquet. La taille maximale d'un fichier dépend de votre offre. Votre fichier d'origine n'est jamais modifié : chaque transformation est enregistrée et peut être annulée." },
    { q: "Comment se passe le paiement ?", a: "Par Mobile Money ou carte bancaire. Vous achetez un pass pour la durée choisie, sans prélèvement automatique. À l'échéance, votre espace revient à l'offre gratuite." },
    { q: "Quels rapports puis-je obtenir ?", a: "Des rapports PDF, Word, Excel ou CSV, à votre nom et avec votre logo, qui reprennent les analyses et les graphiques de votre projet. L'export des rapports est inclus à partir de l'offre Starter ; avec l'offre gratuite, les résultats restent consultables dans votre espace." },
    { q: "Puis-je travailler en équipe ?", a: "Oui, avec l'offre Business : jusqu'à 5 membres partagent les projets, les analyses et les modèles de l'espace." },
    { q: "Les résultats sont-ils fiables ?", a: "Les calculs sont faits par des bibliothèques scientifiques reconnues (SciPy, statsmodels, scikit-learn). Chaque résultat indique la méthode, ses hypothèses et les conditions vérifiées, et peut être relancé à l'identique." },
  ],
  finalTitle: "Votre prochaine analyse prend cinq minutes.",
  finalPoints: ["Offre gratuite", "Sans carte bancaire", "Sans engagement"],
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
    + "clear conclusions, then a report ready to share from the Starter plan. Sales, quality, surveys, finance or research: no statistics background needed.",
  ctaStart: "Start for free", ctaDemo: "See a live calculation",
  heroChecks: ["Free plan", "No credit card", "Results explained in plain language"],
  heroAlt: "Analyst looking at charts on two screens",
  stats: [[24, "statistical methods"], [4, "report formats"], [5, "guided paths by field"], [8, "practical guides"]],
  cards: { anova: "One-way ANOVA", anovaResult: "Significant difference", anovaStats: "F = 18.27 · p < 0.001",
    distribution: "Distribution", report: "PDF report ready", reportSub: "with your logo",
    srNote: "The cards over the photo are examples of DataEasy screens, with illustrative values.",
    cpk: "Capability", cpkValue: "Cpk 1.67", cpkNote: "capable process" },
  methodsLabel: "Available methods",
  methods: ["Welch's t-test", "Two-way ANOVA", "Tukey HSD", "Mann-Whitney", "Kruskal-Wallis", "Chi-square",
    "Shapiro-Wilk", "Multiple regression", "Logistic regression", "Lasso", "Elastic Net", "PCA", "k-means",
    "Hierarchical clustering", "Random Forest", "ETS forecasting", "Control charts", "Cpk capability", "PDF report"],
  usesTitle: "A question about your data, whatever your field",
  usesLede: "For each field, a guided path runs the right analyses in sequence. Or let DataEasy examine your file in one click: "
    + "it chooses the methods, checks that they suit your data and explains the results.",
  uses: [
    { t: "Sales and retail", q: "Do sales differ from one region to another? What drives them?",
      d: "Share of each region or product in the total, effect of price or discounts, and a forecast of the coming months.",
      img: "/images/metier-ventes.jpg", alt: "Shop, phone and laptop showing sales charts", icon: "cart",
      tools: ["Comparing regions", "Regression on price and discounts", "Forecast of the coming months"] },
    { t: "Quality and production", q: "Do the three batches have the same average content?",
      d: "Capability (Cp, Cpk) against specifications, defect Pareto, comparison of batches and of their spread.",
      img: "/images/metier-qualite.jpg", alt: "Lab technician at a microscope next to an analysis screen", icon: "flask",
      tools: ["ANOVA and Tukey's test", "Cp, Cpk capability", "Control charts and Pareto"] },
    { t: "Surveys and satisfaction", q: "Does satisfaction depend on age or purchase channel?",
      d: "Cross-tabulations, chi-square, non-parametric tests suited to ratings and scales.",
      img: "/images/metier-enquetes.jpg", alt: "Market research reports and charts on a table", icon: "chat",
      tools: ["Cross-tabulations", "Chi-square test", "Mann-Whitney and Kruskal-Wallis"] },
    { t: "Finance and management", q: "Which factors explain cost differences between sites?",
      d: "Multiple regression with diagnostics, to see what really matters.",
      img: "/images/metier-finances.jpg", alt: "Handshake during a business meeting", icon: "coins",
      tools: ["Multiple regression", "VIF and Cook diagnostics", "Expense forecasting"] },
    { t: "Human resources", q: "Does absenteeism vary by department or seniority?",
      d: "Comparisons, correlations and grouping of profiles (k-means, clustering).",
      img: "/images/metier-rh.jpg", alt: "Team celebrating around a meeting table", icon: "people",
      tools: ["Comparing departments", "Correlations", "Profile grouping (k-means)"] },
    { t: "Studies and research", q: "My thesis requires a PCA and properly justified tests.",
      d: "All 24 methods, with their assumptions checked and a reproducible report.",
      img: "/images/metier-etudes.jpg", alt: "Students working on laptops in a classroom", icon: "cap",
      tools: ["PCA and clustering", "Tests with assumptions checked", "Reproducible Word or PDF report"] },
  ],
  usesCta: "Try it with my file", usesAnswer: "What DataEasy does for you", usesTools: "Analyses used",
  demoTitle: "A live calculation, not a picture",
  demoLede: "This chart is recomputed in your browser on every draw: least squares, 95% confidence interval, R² and p-value. "
    + "DataEasy applies the same principle to your files, with SciPy, statsmodels and scikit-learn on the server.",
  demoPoints: ["Every result states the method, the hypotheses and the assumptions checked",
    "Your original file is never modified: every transformation can be undone",
    "Analyses are saved and can be re-run exactly"],
  stepsTitle: "From file to report, in one workspace",
  stepsLede: "Five steps, with no software to install and no code to write.",
  steps: [
    { t: "Import", d: "CSV, Excel, JSON or Parquet. The profile is built at once: types, missing values, duplicates, outliers." },
    { t: "Prepare", d: "Nine traceable, reversible transformations. The original file is never modified." },
    { t: "Analyze", d: "24 statistical and multivariate methods, with their assumptions checked." },
    { t: "Model", d: "Regression, classification and forecasting, honestly evaluated, then applied to your new data." },
    { t: "Report", d: "PDF, Word, Excel or CSV report under your name and with your logo." },
  ],
  capabilitiesTitle: "Everything you need to analyze your data",
  capabilitiesLede: "From basic statistics to Machine Learning, every method is computed by the scientific engine and explained.",
  capabilities: [
    { t: "Statistics", d: "Descriptive statistics, correlations, t-tests, one- and two-way ANOVA, Welch, Tukey, Mann-Whitney, Wilcoxon, Kruskal-Wallis, Friedman, chi-square, Shapiro-Wilk, Lilliefors, Levene, Bartlett." },
    { t: "Regression", d: "Multiple linear regression with diagnostics (VIF, Durbin-Watson, Breusch-Pagan, Cook), logistic, polynomial, Ridge, Lasso, Elastic Net." },
    { t: "Forecasting", d: "Exponential smoothing (ETS) with trend and seasonality, model selection by AICc, prediction interval and a check on the recent past." },
    { t: "Machine Learning", d: "Linear models, decision trees and random forests compared on the same data. Save the best one and predict on a new file, with CSV export." },
    { t: "Multivariate analysis", d: "Principal component analysis (eigenvalues, correlations, contributions), k-means with elbow and silhouette, hierarchical clustering with dendrogram, PLS regression." },
    { t: "Visualizations", d: "Histograms, bar, pie and line charts, scatter plots, box plots, violin plots, correlation matrices, PCA. SVG and PNG export." },
  ],
  qualityCapability: { t: "Quality tools", d: "Control charts with Nelson rules, capability (Cp, Cpk, Pp, Ppk), gage R&R study, Pareto, 2^k design of experiments and analytical method validation (accuracy profile)." },
  assistantCapability: { t: "AI assistant", d: "Questions in plain language; the assistant runs the real analyses and explains them to you." },
  pricingTitle: "Simple plans, no commitment",
  pricingLede: "Start for free. When you need more, buy a pass for the period you choose: no automatic renewal, no surprises.",
  pricingError: "Plans could not be loaded.",
  pricingPoints: ["Pay by Mobile Money or card", "No automatic renewal", "When the pass ends, you return to the free plan"],
  compare: "Compare all limits", limit: "Limit",
  rows: { projects: "Projects", datasets: "Datasets", fileSize: "Maximum file size", mb: "MB",
    analyses: "Analyses per month", tokens: "AI assistant tokens per month", tests: "Comparison tests and regression",
    multivariate: "PCA, PLS, k-means and hierarchical clustering", forecasting: "Forecasting (time series)",
    ml: "Machine Learning and predictions", pareto: "Pareto chart", doe: "Design of experiments (2^k)",
    quality: "Control charts and capability", validation: "Gage R&R and method validation", export: "Report export", members: "Members" },
  included: "included", notIncluded: "not included",
  ctaFree: "Start for free", ctaChoose: "Choose this plan", ctaCreate: "Create my account",
  faqTitle: "Frequently asked questions", faqLede: "Another question? Write to us from the Contact page.",
  faq: [
    { q: "Do I need to know statistics?", a: "No. One-click analysis chooses the methods that suit your file, checks their assumptions and explains each result in plain sentences. Guided paths by field take you step by step." },
    { q: "Which files can I upload?", a: "CSV, Excel, JSON or Parquet. The maximum file size depends on your plan. Your original file is never modified: every transformation is recorded and can be undone." },
    { q: "How does payment work?", a: "By Mobile Money or card. You buy a pass for the period you choose, with no automatic renewal. When it ends, your workspace returns to the free plan." },
    { q: "Which reports can I get?", a: "PDF, Word, Excel or CSV reports under your name and with your logo, covering the analyses and charts of your project. Report export is included from the Starter plan; on the free plan, results stay available in your workspace." },
    { q: "Can I work as a team?", a: "Yes, with the Business plan: up to 5 members share the workspace's projects, analyses and models." },
    { q: "Are the results reliable?", a: "Calculations rely on established scientific libraries (SciPy, statsmodels, scikit-learn). Every result states the method, its hypotheses and the assumptions checked, and can be re-run exactly." },
  ],
  finalTitle: "Your next analysis takes five minutes.",
  finalPoints: ["Free plan", "No credit card", "No commitment"],
  finalLede: "Create your free workspace, upload a file and run your first test. No card required.",
  finalCta: "Create my free workspace",
  footer: "Data analysis, statistics and Machine Learning.", footerContact: "Contact us", footerGuides: "Guides",
  numberLocale: "en-US",
};

export const LANDING: Record<Locale, LandingText> = { fr: FR, en: EN };
