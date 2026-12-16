import type { Locale } from "@/lib/i18n";

/** Guides pratiques (référencement naturel) : une même fiche existe en français et en anglais, avec son propre slug.
 *  Contenu de méthode générale, sans chiffre inventé : les exemples numériques sont présentés comme illustratifs. */
export type Section = { h: string; p: string[]; list?: string[] };
export type Guide = { id: string; slug: Record<Locale, string>; title: Record<Locale, string>;
  description: Record<Locale, string>; body: Record<Locale, Section[]>; tool: Record<Locale, string> };

export const GUIDES: Guide[] = [
  {
    id: "choose-test",
    slug: { fr: "quel-test-statistique-choisir", en: "which-statistical-test-to-use" },
    title: { fr: "Quel test statistique choisir ?", en: "Which statistical test should I use?" },
    description: {
      fr: "Comparer des moyennes, des proportions ou chercher une relation : le bon test selon vos données, avec un tableau de décision simple.",
      en: "Comparing means or proportions, or looking for a relationship: the right test for your data, with a simple decision table.",
    },
    tool: { fr: "Analyser mon fichier en un clic", en: "Analyze my file in one click" },
    body: {
      fr: [
        { h: "Commencez par la question", p: ["Le choix d'un test dépend d'abord de ce que vous voulez savoir, puis du type de vos variables : numérique (un poids, un montant, une teneur) ou catégorielle (un lot, une région, oui/non)."] },
        { h: "Comparer une valeur numérique entre des groupes", p: ["C'est le cas le plus fréquent : les ventes diffèrent-elles selon la région, les lots ont-ils la même teneur ?"], list: [
          "2 groupes indépendants : test t de Welch si les données sont à peu près normales ou si chaque groupe compte au moins 30 valeurs, sinon test de Mann-Whitney.",
          "3 groupes ou plus : ANOVA à un facteur (puis le test de Tukey pour savoir quels groupes diffèrent), sinon test de Kruskal-Wallis.",
          "Mêmes individus mesurés deux fois (avant/après) : test t apparié, sinon test de Wilcoxon.",
        ] },
        { h: "Chercher un lien entre deux variables", p: [], list: [
          "Deux variables numériques : corrélation de Pearson (relation linéaire) ou de Spearman (relation monotone, données non normales).",
          "Deux variables catégorielles : test du khi-deux d'indépendance.",
          "Expliquer une variable numérique par plusieurs autres : régression linéaire multiple.",
          "Expliquer un résultat oui/non : régression logistique.",
        ] },
        { h: "Vérifier les conditions", p: ["Les tests paramétriques (t, ANOVA) supposent des données à peu près normales et, pour l'ANOVA classique, des variances comparables. Le test de Shapiro-Wilk vérifie la normalité, celui de Levene l'égalité des variances. Quand ces conditions ne sont pas remplies, utilisez la version non paramétrique ou robuste (Welch)."] },
        { h: "Lire le résultat", p: ["La p-value indique à quel point vos données seraient surprenantes s'il n'y avait aucune différence. En dessous du seuil choisi (souvent 0,05), on conclut à une différence significative. Regardez aussi la taille de l'effet : une différence peut être significative mais trop petite pour compter en pratique."] },
        { h: "Dans DataEasy", p: ["L'analyse en un clic applique exactement ces règles : elle vérifie la normalité de chaque groupe, choisit le test adapté et explique le résultat en français simple. Chaque analyse indique la méthode utilisée et ses conditions."] },
      ],
      en: [
        { h: "Start with the question", p: ["Choosing a test depends first on what you want to know, then on the type of your variables: numeric (a weight, an amount, a content) or categorical (a batch, a region, yes/no)."] },
        { h: "Comparing a numeric value between groups", p: ["This is the most common case: do sales differ by region, do batches have the same content?"], list: [
          "2 independent groups: Welch's t-test if the data are roughly normal or each group has at least 30 values, otherwise the Mann-Whitney test.",
          "3 or more groups: one-way ANOVA (then Tukey's test to see which groups differ), otherwise the Kruskal-Wallis test.",
          "Same subjects measured twice (before/after): paired t-test, otherwise the Wilcoxon test.",
        ] },
        { h: "Looking for a relationship between two variables", p: [], list: [
          "Two numeric variables: Pearson correlation (linear relationship) or Spearman (monotonic relationship, non-normal data).",
          "Two categorical variables: chi-square test of independence.",
          "Explaining a numeric variable with several others: multiple linear regression.",
          "Explaining a yes/no outcome: logistic regression.",
        ] },
        { h: "Check the assumptions", p: ["Parametric tests (t, ANOVA) assume roughly normal data and, for classic ANOVA, similar variances. The Shapiro-Wilk test checks normality and Levene's test checks equality of variances. When these assumptions do not hold, use the non-parametric or robust version (Welch)."] },
        { h: "Reading the result", p: ["The p-value tells you how surprising your data would be if there were no difference at all. Below the chosen threshold (often 0.05), the difference is called significant. Also look at the effect size: a difference can be significant yet too small to matter in practice."] },
        { h: "In DataEasy", p: ["One-click analysis applies exactly these rules: it checks normality in each group, picks the appropriate test and explains the result in plain language. Every analysis states the method used and its assumptions."] },
      ],
    },
  },
  {
    id: "anova",
    slug: { fr: "anova-comparer-plusieurs-groupes", en: "one-way-anova-compare-groups" },
    title: { fr: "ANOVA : comparer la moyenne de plusieurs groupes", en: "One-way ANOVA: comparing the means of several groups" },
    description: {
      fr: "À quoi sert l'ANOVA à un facteur, ses conditions, la lecture du F et de la p-value, et que faire après une ANOVA significative.",
      en: "What one-way ANOVA is for, its assumptions, how to read F and the p-value, and what to do after a significant ANOVA.",
    },
    tool: { fr: "Lancer une ANOVA sur mon fichier", en: "Run an ANOVA on my file" },
    body: {
      fr: [
        { h: "À quoi sert l'ANOVA", p: ["L'analyse de la variance à un facteur teste si plusieurs groupes (trois lots, quatre machines, cinq régions) ont la même moyenne. Faire des tests t deux à deux augmenterait le risque de trouver une différence par hasard : l'ANOVA fait un seul test global."] },
        { h: "Le principe", p: ["L'ANOVA compare la variation entre les groupes à la variation à l'intérieur des groupes. Le rapport des deux est la statistique F. Si les moyennes sont égales, F reste proche de 1 ; une valeur élevée, avec une p-value faible, indique qu'au moins une moyenne diffère."] },
        { h: "Les conditions", p: [], list: [
          "Observations indépendantes.",
          "Valeurs à peu près normales dans chaque groupe (test de Shapiro-Wilk), surtout pour de petits effectifs.",
          "Variances comparables (test de Levene). Sinon, utilisez l'ANOVA de Welch.",
          "Si la normalité n'est pas tenable, le test de Kruskal-Wallis est l'alternative non paramétrique.",
        ] },
        { h: "Après une ANOVA significative", p: ["L'ANOVA dit qu'il existe une différence, pas où elle se trouve. Le test de Tukey (HSD) compare ensuite les groupes deux à deux en contrôlant le risque d'erreur. La taille d'effet η² indique la part de la variation expliquée par les groupes."] },
        { h: "Dans DataEasy", p: ["Choisissez la valeur et la colonne des groupes : DataEasy vérifie la normalité et l'égalité des variances, calcule F, la p-value et η², et vous propose le test de Tukey. Le résultat s'ajoute à votre rapport en un clic."] },
      ],
      en: [
        { h: "What ANOVA is for", p: ["One-way analysis of variance tests whether several groups (three batches, four machines, five regions) share the same mean. Running pairwise t-tests would increase the risk of finding a difference by chance: ANOVA performs a single overall test."] },
        { h: "The principle", p: ["ANOVA compares the variation between groups with the variation within groups. Their ratio is the F statistic. If the means are equal, F stays close to 1; a large value with a small p-value indicates that at least one mean differs."] },
        { h: "Assumptions", p: [], list: [
          "Independent observations.",
          "Roughly normal values in each group (Shapiro-Wilk test), especially for small samples.",
          "Similar variances (Levene's test). Otherwise, use Welch's ANOVA.",
          "If normality does not hold, the Kruskal-Wallis test is the non-parametric alternative.",
        ] },
        { h: "After a significant ANOVA", p: ["ANOVA tells you that a difference exists, not where it is. Tukey's test (HSD) then compares groups pairwise while controlling the error rate. The effect size η² gives the share of variation explained by the groups."] },
        { h: "In DataEasy", p: ["Choose the value and the group column: DataEasy checks normality and equal variances, computes F, the p-value and η², and offers Tukey's test. The result goes into your report in one click."] },
      ],
    },
  },
  {
    id: "chi2",
    slug: { fr: "test-du-khi-deux", en: "chi-square-test-of-independence" },
    title: { fr: "Le test du khi-deux d'indépendance", en: "The chi-square test of independence" },
    description: {
      fr: "Savoir si deux variables catégorielles sont liées (canal et satisfaction, lot et type de défaut) : principe, conditions et lecture.",
      en: "Finding out whether two categorical variables are related (channel and satisfaction, batch and defect type): principle, assumptions and reading.",
    },
    tool: { fr: "Croiser deux colonnes de mon fichier", en: "Cross two columns of my file" },
    body: {
      fr: [
        { h: "La question", p: ["Le test du khi-deux répond à des questions comme : la satisfaction dépend-elle du canal d'achat ? Le type de défaut dépend-il de la machine ? Les deux variables sont catégorielles."] },
        { h: "Le principe", p: ["On construit le tableau croisé des effectifs observés, puis on calcule les effectifs qu'on attendrait si les deux variables étaient indépendantes. Le khi-deux mesure l'écart entre les deux tableaux. Une p-value faible signifie que l'écart est trop grand pour être dû au hasard : les variables sont liées."] },
        { h: "Les conditions", p: [], list: [
          "Chaque observation n'apparaît qu'une fois dans le tableau.",
          "Effectifs attendus suffisants : la règle usuelle demande au moins 5 dans 80 % des cases et aucune case attendue sous 1. Sinon, regroupez des catégories.",
        ] },
        { h: "Ce que le test ne dit pas", p: ["Un khi-deux significatif montre un lien, pas sa force ni son sens de causalité. Regardez le tableau croisé et les pourcentages par ligne pour comprendre quelles combinaisons sont plus fréquentes que prévu."] },
        { h: "Dans DataEasy", p: ["Choisissez deux colonnes : DataEasy construit le tableau, vérifie la règle des effectifs attendus et signale quand elle n'est pas respectée."] },
      ],
      en: [
        { h: "The question", p: ["The chi-square test answers questions such as: does satisfaction depend on the purchase channel? Does the defect type depend on the machine? Both variables are categorical."] },
        { h: "The principle", p: ["You build the contingency table of observed counts, then compute the counts you would expect if the two variables were independent. Chi-square measures the gap between the two tables. A small p-value means the gap is too large to be due to chance: the variables are related."] },
        { h: "Assumptions", p: [], list: [
          "Each observation appears only once in the table.",
          "Enough expected counts: the usual rule asks for at least 5 in 80% of cells and no expected count below 1. Otherwise, merge categories.",
        ] },
        { h: "What the test does not tell you", p: ["A significant chi-square shows a relationship, not its strength or direction of causality. Look at the contingency table and row percentages to see which combinations occur more often than expected."] },
        { h: "In DataEasy", p: ["Choose two columns: DataEasy builds the table, checks the expected-count rule and flags when it is not met."] },
      ],
    },
  },
  {
    id: "forecast",
    slug: { fr: "prevision-des-ventes", en: "sales-forecasting" },
    title: { fr: "Prévoir ses ventes à partir de l'historique", en: "Forecasting sales from historical data" },
    description: {
      fr: "Tendance, saisonnalité, intervalle de prévision : comment fonctionne une prévision par lissage exponentiel et comment juger sa fiabilité.",
      en: "Trend, seasonality, prediction interval: how exponential smoothing forecasts work and how to judge their reliability.",
    },
    tool: { fr: "Faire une prévision", en: "Make a forecast" },
    body: {
      fr: [
        { h: "Ce qu'il faut au départ", p: ["Une colonne de dates et une valeur à prévoir (ventes, commandes, production). Les lignes sont regroupées par période (jour, semaine, mois) en somme ou en moyenne. Plus l'historique est long, plus la prévision est solide : pour repérer une saison annuelle, il faut au moins deux années complètes."] },
        { h: "Tendance et saisonnalité", p: ["Une série se décompose en un niveau, une tendance (hausse ou baisse durable) et une saisonnalité (un motif qui se répète, par exemple chaque fin d'année). Le lissage exponentiel (modèles ETS) estime ces composantes en donnant plus de poids aux observations récentes."] },
        { h: "Choisir le modèle", p: ["Plusieurs variantes sont comparées : sans tendance, avec tendance, tendance amortie, avec ou sans saisonnalité. Le critère AICc retient celle qui explique le mieux les données sans complexité inutile."] },
        { h: "L'intervalle de prévision", p: ["Une prévision n'est jamais un chiffre unique : l'intervalle (par exemple à 95 %) donne la zone où la valeur réelle devrait tomber si le passé se répète. Plus on prévoit loin, plus il s'élargit."] },
        { h: "Juger la fiabilité", p: ["Le meilleur contrôle consiste à cacher les dernières périodes connues, à les prévoir, puis à comparer avec la réalité. Si le modèle ne fait pas mieux qu'une prévision naïve (répéter la dernière valeur ou la même période de l'an passé), il faut être prudent."] },
        { h: "Les limites", p: ["Une prévision prolonge les tendances et les saisons observées : elle ne connaît ni les promotions à venir, ni une rupture de stock, ni un nouveau client."] },
        { h: "Dans DataEasy", p: ["La page Prévisions applique cette démarche : lecture des dates, regroupement, comparaison des modèles, intervalle et contrôle sur le passé récent, avec un graphique et une phrase de synthèse."] },
      ],
      en: [
        { h: "What you need", p: ["A date column and a value to forecast (sales, orders, production). Rows are grouped by period (day, week, month) as a sum or an average. The longer the history, the sturdier the forecast: to detect an annual season you need at least two full years."] },
        { h: "Trend and seasonality", p: ["A series breaks down into a level, a trend (a lasting rise or fall) and seasonality (a repeating pattern, such as every year-end). Exponential smoothing (ETS models) estimates these components while giving more weight to recent observations."] },
        { h: "Choosing the model", p: ["Several variants are compared: no trend, trend, damped trend, with or without seasonality. The AICc criterion keeps the one that explains the data best without unnecessary complexity."] },
        { h: "The prediction interval", p: ["A forecast is never a single number: the interval (for example 95%) gives the range where the actual value should fall if the past repeats itself. The further ahead you forecast, the wider it gets."] },
        { h: "Judging reliability", p: ["The best check is to hide the last known periods, forecast them and compare with reality. If the model does no better than a naive forecast (repeating the last value or the same period last year), be cautious."] },
        { h: "Limits", p: ["A forecast extends observed trends and seasons: it knows nothing about upcoming promotions, stock-outs or a new customer."] },
        { h: "In DataEasy", p: ["The Forecasting page follows this approach: reading dates, grouping, comparing models, interval and a check on the recent past, with a chart and a one-sentence summary."] },
      ],
    },
  },
  {
    id: "control-chart",
    slug: { fr: "carte-de-controle", en: "control-charts-spc" },
    title: { fr: "Cartes de contrôle : surveiller un procédé", en: "Control charts: monitoring a process" },
    description: {
      fr: "I-MR, X-barre / R, p, c : quelle carte de contrôle choisir, comment sont calculées les limites et comment lire les règles de Nelson.",
      en: "I-MR, X-bar / R, p, c: which control chart to use, how the limits are calculated and how to read Nelson rules.",
    },
    tool: { fr: "Tracer une carte de contrôle", en: "Draw a control chart" },
    body: {
      fr: [
        { h: "À quoi sert une carte de contrôle", p: ["Elle distingue la variation normale d'un procédé (causes communes) des événements anormaux (causes spéciales) : un réglage qui dérive, une matière différente, un opérateur nouveau. Les points sont tracés dans l'ordre chronologique avec une ligne centrale et des limites à plus ou moins trois écarts-types."] },
        { h: "Choisir la carte", p: [], list: [
          "Mesures individuelles (une valeur à la fois) : carte I-MR.",
          "Mesures par sous-groupes (par exemple 5 pièces par heure) : carte X-barre / R jusqu'à 10 valeurs par sous-groupe, X-barre / S au-delà.",
          "Proportion de pièces défectueuses : carte p (taille d'échantillon variable) ou np (taille fixe).",
          "Nombre de défauts : carte c (même zone contrôlée) ou u (défauts par unité).",
        ] },
        { h: "Les règles de Nelson", p: ["Un point hors limites n'est pas le seul signal. Les règles de Nelson repèrent aussi, par exemple, 9 points consécutifs du même côté de la ligne centrale (un décalage), 6 points en hausse continue (une dérive) ou 14 points qui alternent (un sur-réglage)."] },
        { h: "Limites de contrôle et spécifications", p: ["Les limites de contrôle viennent des données et décrivent ce que le procédé fait. Les limites de spécification viennent du client et décrivent ce qu'il doit faire. Un procédé peut être sous contrôle et pourtant produire hors tolérance : c'est l'objet de l'étude de capabilité."] },
        { h: "Dans DataEasy", p: ["L'onglet Carte de contrôle des Outils qualité calcule les limites, applique les 8 règles de Nelson, met les points en rouge et liste les signaux. L'ordre des lignes du fichier est pris comme ordre chronologique."] },
      ],
      en: [
        { h: "What a control chart is for", p: ["It separates the normal variation of a process (common causes) from abnormal events (special causes): a drifting setting, a different material, a new operator. Points are plotted in time order with a center line and limits at plus or minus three standard deviations."] },
        { h: "Choosing the chart", p: [], list: [
          "Individual measurements (one value at a time): I-MR chart.",
          "Measurements in subgroups (for example 5 parts per hour): X-bar / R chart up to 10 values per subgroup, X-bar / S above.",
          "Proportion of defective parts: p chart (variable sample size) or np chart (fixed size).",
          "Number of defects: c chart (same inspected area) or u chart (defects per unit).",
        ] },
        { h: "Nelson rules", p: ["A point outside the limits is not the only signal. Nelson rules also detect, for example, 9 consecutive points on the same side of the center line (a shift), 6 points steadily increasing (a drift) or 14 alternating points (over-adjustment)."] },
        { h: "Control limits versus specifications", p: ["Control limits come from the data and describe what the process does. Specification limits come from the customer and describe what it must do. A process can be in control and still produce out of tolerance: that is what a capability study is for."] },
        { h: "In DataEasy", p: ["The Control chart tab of Quality tools computes the limits, applies the 8 Nelson rules, highlights points in red and lists the signals. The row order of the file is taken as the time order."] },
      ],
    },
  },
  {
    id: "capability",
    slug: { fr: "capabilite-cp-cpk", en: "process-capability-cp-cpk" },
    title: { fr: "Capabilité : calculer et lire Cp, Cpk, Pp, Ppk", en: "Process capability: calculating and reading Cp, Cpk, Pp, Ppk" },
    description: {
      fr: "Ce que mesurent Cp et Cpk, la différence avec Pp et Ppk, les seuils usuels (1,33) et les conditions pour que les indices aient un sens.",
      en: "What Cp and Cpk measure, how they differ from Pp and Ppk, the usual thresholds (1.33) and the conditions for the indices to be meaningful.",
    },
    tool: { fr: "Calculer la capabilité", en: "Calculate capability" },
    body: {
      fr: [
        { h: "La question", p: ["Mon procédé est-il capable de respecter les spécifications du client, la limite inférieure (LSL) et la limite supérieure (USL) ?"] },
        { h: "Cp et Cpk", p: ["Cp compare la largeur de la tolérance à la dispersion du procédé : Cp = (USL − LSL) / 6σ. Il ne tient pas compte du centrage. Cpk le fait : c'est la distance entre la moyenne et la limite la plus proche, divisée par 3σ. Un procédé décentré a un Cpk plus faible que son Cp."] },
        { h: "Cp/Cpk ou Pp/Ppk ?", p: ["Cp et Cpk utilisent la dispersion à court terme (à l'intérieur des sous-groupes, ou par l'étendue mobile). Pp et Ppk utilisent la dispersion globale de toutes les mesures. Un Ppk nettement inférieur au Cpk indique que le procédé bouge d'un moment à l'autre."] },
        { h: "Les seuils usuels", p: [], list: [
          "Cpk ≥ 1,33 : procédé généralement jugé capable.",
          "Entre 1 et 1,33 : tout juste capable, à surveiller.",
          "Cpk < 1 : une part notable de la production risque de sortir des limites.",
          "Ces seuils sont des conventions courantes ; votre client ou votre secteur peut en fixer d'autres.",
        ] },
        { h: "Les conditions", p: ["Les indices supposent un procédé stable (vérifiez d'abord avec une carte de contrôle) et des mesures à peu près normales. Sinon, les indices et les PPM attendus sont approximatifs."] },
        { h: "Dans DataEasy", p: ["L'onglet Capabilité calcule Cp, Cpk, Pp, Ppk, Cpm si vous donnez une cible, le niveau sigma, les PPM observés et attendus, et trace l'histogramme avec vos limites."] },
      ],
      en: [
        { h: "The question", p: ["Is my process capable of meeting the customer's specifications, the lower limit (LSL) and the upper limit (USL)?"] },
        { h: "Cp and Cpk", p: ["Cp compares the width of the tolerance with the spread of the process: Cp = (USL − LSL) / 6σ. It ignores centering. Cpk takes it into account: it is the distance from the mean to the nearest limit, divided by 3σ. An off-center process has a lower Cpk than Cp."] },
        { h: "Cp/Cpk or Pp/Ppk?", p: ["Cp and Cpk use short-term variation (within subgroups, or from the moving range). Pp and Ppk use the overall variation of all measurements. A Ppk clearly below Cpk shows that the process shifts over time."] },
        { h: "Usual thresholds", p: [], list: [
          "Cpk ≥ 1.33: process generally considered capable.",
          "Between 1 and 1.33: barely capable, to be monitored.",
          "Cpk < 1: a noticeable share of output may fall outside the limits.",
          "These thresholds are common conventions; your customer or industry may set others.",
        ] },
        { h: "Conditions", p: ["The indices assume a stable process (check with a control chart first) and roughly normal measurements. Otherwise, the indices and expected PPM are approximate."] },
        { h: "In DataEasy", p: ["The Capability tab computes Cp, Cpk, Pp, Ppk, Cpm when you give a target, the sigma level, observed and expected PPM, and draws the histogram with your limits."] },
      ],
    },
  },
  {
    id: "pareto",
    slug: { fr: "diagramme-de-pareto", en: "pareto-chart" },
    title: { fr: "Le diagramme de Pareto pour prioriser", en: "Using a Pareto chart to set priorities" },
    description: {
      fr: "Classer les défauts, les causes ou les réclamations pour concentrer l'effort sur les quelques catégories qui pèsent le plus.",
      en: "Ranking defects, causes or complaints to focus effort on the few categories that matter most.",
    },
    tool: { fr: "Faire un Pareto", en: "Build a Pareto chart" },
    body: {
      fr: [
        { h: "Le principe", p: ["Dans beaucoup de situations, une petite partie des causes produit l'essentiel des effets : c'est le principe de Pareto, souvent résumé par « 80/20 ». Ce n'est pas une loi exacte, mais une tendance fréquente qui aide à choisir ses priorités."] },
        { h: "Construire le diagramme", p: [], list: [
          "Comptez les cas par catégorie (type de défaut, cause, motif de réclamation).",
          "Classez les catégories de la plus fréquente à la moins fréquente.",
          "Ajoutez la courbe du pourcentage cumulé.",
          "Repérez les catégories qui atteignent environ 80 % du total : ce sont les priorités.",
        ] },
        { h: "Compter ou pondérer ?", p: ["Le nombre de cas n'est pas toujours le bon critère : un défaut rare peut coûter très cher. Pondérez alors par le coût, la durée d'arrêt ou la quantité rebutée."] },
        { h: "Et ensuite", p: ["Le Pareto dit où agir, pas pourquoi le problème survient. Pour les premières catégories, cherchez les causes (méthode des 5 pourquoi, diagramme d'Ishikawa), agissez, puis refaites le Pareto pour mesurer l'effet."] },
        { h: "Dans DataEasy", p: ["L'onglet Pareto des Outils qualité classe vos catégories, en nombre ou pondérées par une colonne, trace barres et courbe cumulée et met en évidence les priorités."] },
      ],
      en: [
        { h: "The principle", p: ["In many situations, a small share of causes produces most of the effects: this is the Pareto principle, often summed up as \"80/20\". It is not an exact law but a frequent tendency that helps set priorities."] },
        { h: "Building the chart", p: [], list: [
          "Count cases by category (defect type, cause, complaint reason).",
          "Sort categories from most to least frequent.",
          "Add the cumulative percentage curve.",
          "Spot the categories that reach about 80% of the total: those are the priorities.",
        ] },
        { h: "Count or weight?", p: ["The number of cases is not always the right criterion: a rare defect can be very costly. Weight by cost, downtime or scrapped quantity instead."] },
        { h: "What next", p: ["Pareto tells you where to act, not why the problem happens. For the top categories, look for causes (5 whys, Ishikawa diagram), act, then redo the Pareto to measure the effect."] },
        { h: "In DataEasy", p: ["The Pareto tab of Quality tools ranks your categories, by count or weighted by a column, draws the bars and cumulative curve and highlights the priorities."] },
      ],
    },
  },
  {
    id: "gage-rr",
    slug: { fr: "etude-rr-systeme-de-mesure", en: "gage-rr-measurement-system" },
    title: { fr: "Étude R&R : votre système de mesure est-il fiable ?", en: "Gage R&R: is your measurement system reliable?" },
    description: {
      fr: "Répétabilité, reproductibilité, %R&R et nombre de catégories distinctes : comment se déroule une étude R&R et comment la juger.",
      en: "Repeatability, reproducibility, %R&R and number of distinct categories: how a gage R&R study works and how to judge it.",
    },
    tool: { fr: "Lancer une étude R&R", en: "Run a gage R&R study" },
    body: {
      fr: [
        { h: "Pourquoi", p: ["Avant d'analyser un procédé, il faut s'assurer que la mesure elle-même ne crée pas trop de variation. Sinon, on peut rejeter de bonnes pièces, accepter de mauvaises, ou voir des dérives qui n'existent pas."] },
        { h: "Le déroulement", p: ["Plusieurs opérateurs (souvent 2 ou 3) mesurent plusieurs pièces (souvent 10), chacun plusieurs fois (2 ou 3), dans un ordre aléatoire et sans connaître les résultats précédents. Chaque opérateur doit mesurer chaque pièce le même nombre de fois."] },
        { h: "Ce qu'on mesure", p: [], list: [
          "Répétabilité : la variation quand le même opérateur mesure la même pièce plusieurs fois (l'instrument).",
          "Reproductibilité : la variation entre opérateurs (la méthode, la formation).",
          "%R&R : la part de la variation totale (ou de la tolérance) due au système de mesure.",
          "Nombre de catégories distinctes (ndc) : combien de classes de pièces le système sait distinguer.",
        ] },
        { h: "Les critères usuels", p: ["Selon les recommandations courantes (AIAG) : %R&R inférieur à 10 % acceptable, entre 10 et 30 % à discuter selon l'importance de la mesure, au-delà de 30 % inacceptable ; ndc d'au moins 5."] },
        { h: "Dans DataEasy", p: ["L'onglet Étude R&R utilise la méthode ANOVA, calcule toutes les composantes, le %R&R par rapport à la variation et à la tolérance, le ndc, et indique s'il faut agir d'abord sur l'instrument ou sur les opérateurs."] },
      ],
      en: [
        { h: "Why", p: ["Before analyzing a process, make sure the measurement itself does not add too much variation. Otherwise you may reject good parts, accept bad ones, or see drifts that do not exist."] },
        { h: "How it works", p: ["Several operators (often 2 or 3) measure several parts (often 10), each several times (2 or 3), in random order and without knowing earlier results. Each operator must measure each part the same number of times."] },
        { h: "What is measured", p: [], list: [
          "Repeatability: variation when the same operator measures the same part several times (the gage).",
          "Reproducibility: variation between operators (method, training).",
          "%R&R: the share of total variation (or of the tolerance) due to the measurement system.",
          "Number of distinct categories (ndc): how many classes of parts the system can tell apart.",
        ] },
        { h: "Usual criteria", p: ["According to common guidelines (AIAG): %R&R below 10% acceptable, 10 to 30% depending on how important the measurement is, above 30% unacceptable; ndc of at least 5."] },
        { h: "In DataEasy", p: ["The Gage R&R tab uses the ANOVA method, computes all components, %R&R against total variation and tolerance, the ndc, and tells you whether to act first on the gage or on the operators."] },
      ],
    },
  },
];

export const findGuide = (locale: Locale, slug: string) => GUIDES.find((g) => g.slug[locale] === slug);
