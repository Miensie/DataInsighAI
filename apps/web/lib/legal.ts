import type { Locale } from "@/lib/i18n";
import { CONTACT } from "@/lib/contact";

/** Identité de l'éditeur. Les champs vides ne sont pas affichés : complétez-les dès que vous avez l'information. */
export const EDITOR = {
  name: "Koffi Miensie Ezéchiel Amani",
  status: { fr: "Ingénieur en chimie et génie des procédés, éditeur indépendant (freelance)", en: "Chemical and process engineer, independent publisher (freelancer)" },
  city: "Abidjan, Côte d'Ivoire",
  address: "",            // adresse postale complète, si vous souhaitez l'afficher
  registration: "",       // numéro d'immatriculation (RCCM, déclaration d'entreprenant…), si vous en avez un
  artciDeclaration: "",   // numéro ou date du récépissé de déclaration auprès de l'ARTCI
  email: CONTACT.email,
  phone: CONTACT.whatsappDisplay,
  updated: "2026-12-16",
};

/** Prestataires techniques (sous-traitants) : nom, rôle et site. */
export const PROVIDERS: { name: string; role: Record<Locale, string>; url: string }[] = [
  { name: "Cloudflare, Inc.", role: { fr: "Affichage du site et réseau de diffusion", en: "Website delivery and network" }, url: "https://www.cloudflare.com" },
  { name: "Render Services, Inc.", role: { fr: "Serveur de calcul (API)", en: "Computing server (API)" }, url: "https://render.com" },
  { name: "Supabase, Inc.", role: { fr: "Base de données et stockage des fichiers", en: "Database and file storage" }, url: "https://supabase.com" },
  { name: "Resend", role: { fr: "Envoi des e-mails (confirmation d'adresse, mot de passe, rappels)", en: "E-mail delivery (address confirmation, password, reminders)" }, url: "https://resend.com" },
  { name: "Sentry", role: { fr: "Suivi des erreurs techniques (sans le contenu de vos fichiers ni de vos résultats)", en: "Technical error monitoring (without the content of your files or results)" }, url: "https://sentry.io" },
  { name: "Chariow", role: { fr: "Paiement en ligne (Mobile Money, carte bancaire)", en: "Online payment (Mobile Money, card)" }, url: "https://chariow.com" },
];

export type LegalSection = { h: string; p?: string[]; list?: string[] };
export type LegalDoc = { slug: Record<Locale, string>; title: Record<Locale, string>; description: Record<Locale, string>; body: Record<Locale, LegalSection[]> };

const E = EDITOR;
const editorLines = (l: Locale) => [
  `${E.name}, ${E.status[l]}`,
  E.address || E.city,
  ...(E.registration ? [l === "fr" ? `Immatriculation : ${E.registration}` : `Registration: ${E.registration}`] : []),
  `${l === "fr" ? "E-mail" : "E-mail"} : ${E.email}`,
  `WhatsApp : ${E.phone}`,
];

export const LEGAL: Record<"notice" | "privacy" | "terms", LegalDoc> = {
  notice: {
    slug: { fr: "mentions-legales", en: "legal-notice" },
    title: { fr: "Mentions légales", en: "Legal notice" },
    description: { fr: "Éditeur, hébergement et contact du site DataEasy.", en: "Publisher, hosting and contact details for DataEasy." },
    body: {
      fr: [
        { h: "Éditeur du site", list: editorLines("fr") },
        { h: "Directeur de la publication", p: [E.name] },
        { h: "Hébergement et prestataires techniques", p: ["Le site et le service sont hébergés par les prestataires suivants :"],
          list: PROVIDERS.map((x) => `${x.name} : ${x.role.fr} (${x.url})`) },
        { h: "Propriété intellectuelle", p: ["Le nom DataEasy, le logo, les textes, le code et la mise en page du site sont protégés. Toute reproduction sans autorisation écrite est interdite. Les données importées par les utilisateurs et les résultats qu'ils obtiennent leur appartiennent."] },
        { h: "Contact", p: [`Pour toute question : ${E.email}.`] },
      ],
      en: [
        { h: "Publisher", list: editorLines("en") },
        { h: "Publication director", p: [E.name] },
        { h: "Hosting and technical providers", p: ["The website and the service are hosted by the following providers:"],
          list: PROVIDERS.map((x) => `${x.name}: ${x.role.en} (${x.url})`) },
        { h: "Intellectual property", p: ["The DataEasy name, logo, texts, code and layout are protected. Any reproduction without written permission is prohibited. Data uploaded by users and the results they obtain belong to them."] },
        { h: "Contact", p: [`For any question: ${E.email}.`] },
      ],
    },
  },

  privacy: {
    slug: { fr: "confidentialite", en: "privacy" },
    title: { fr: "Politique de confidentialité", en: "Privacy policy" },
    description: { fr: "Quelles données DataEasy collecte, pourquoi, combien de temps et quels sont vos droits.", en: "What data DataEasy collects, why, for how long, and your rights." },
    body: {
      fr: [
        { h: "Responsable du traitement", p: [`${E.name}, ${E.status.fr.toLowerCase()}, ${E.city}, joignable à ${E.email}. Les traitements sont soumis à la loi ivoirienne n° 2013-450 du 19 juin 2013 relative à la protection des données à caractère personnel.${E.artciDeclaration ? ` Déclaration auprès de l'ARTCI : ${E.artciDeclaration}.` : ""}`] },
        { h: "Les données que nous traitons", list: [
          "Votre compte : nom, adresse e-mail, mot de passe (enregistré uniquement sous forme chiffrée avec Argon2, jamais en clair), rôle dans l'espace.",
          "Votre espace : nom, logo éventuel, offre en cours, membres invités.",
          "Vos fichiers et vos résultats : les fichiers que vous importez, la préparation appliquée, les analyses, modèles et rapports produits.",
          "Paiements : lors d'un achat, votre prénom, nom, e-mail et numéro de téléphone sont transmis à Chariow, qui encaisse le paiement. Nous conservons seulement la référence de la vente, l'offre, la durée, le montant et la date ; aucune donnée de carte bancaire ne passe par DataEasy.",
          "Journaux de sécurité : connexions, tentatives échouées (avec l'adresse e-mail saisie), actions importantes dans l'espace.",
          "Liens de partage : nombre de vues et date de la dernière consultation.",
        ] },
        { h: "Pourquoi", list: [
          "Fournir le service : calculs, rapports, partage, travail en équipe (exécution du contrat).",
          "Sécuriser les comptes : confirmation de l'adresse, limitation des essais de mot de passe, journaux (intérêt légitime).",
          "Gérer les paiements et les rappels de fin de pass (exécution du contrat, obligations comptables).",
          "Répondre à vos messages.",
        ] },
        { h: "Ce que nous ne faisons pas", list: [
          "Nous ne vendons ni ne louons vos données.",
          "Nous n'utilisons pas le contenu de vos fichiers à d'autres fins que vos propres calculs, et nous ne l'envoyons à aucun service d'intelligence artificielle.",
          "Le site n'utilise ni cookies publicitaires, ni outils de mesure d'audience tiers.",
        ] },
        { h: "Les données contenues dans vos fichiers", p: ["Si vos fichiers contiennent des données personnelles (clients, salariés, patients…), vous en restez responsable : vous devez avoir le droit de les traiter et en avoir informé les personnes concernées. DataEasy les traite uniquement pour exécuter les calculs que vous demandez, pour votre compte."] },
        { h: "Durées de conservation", list: [
          "Compte, fichiers, analyses, modèles, rapports et liens de partage : tant que votre compte existe. La suppression du compte (Paramètres) les efface définitivement et immédiatement.",
          "Journaux de sécurité : 12 mois, puis effacement automatique.",
          "Références de paiement : conservées pour la comptabilité, sans nom ni e-mail une fois le compte supprimé.",
          "Liens de confirmation et de réinitialisation : effacés quelques jours après leur expiration.",
        ] },
        { h: "Prestataires et transferts hors de Côte d'Ivoire", p: ["Le service s'appuie sur les prestataires ci-dessous. Leurs serveurs peuvent être situés hors de Côte d'Ivoire (notamment aux États-Unis ou en Europe). Ils n'accèdent aux données que pour fournir leur prestation."],
          list: PROVIDERS.map((x) => `${x.name} : ${x.role.fr}`) },
        { h: "Cookies et stockage local", list: [
          "Cookies de session (access_token, refresh_token) : indispensables pour rester connecté, inaccessibles aux scripts.",
          "Langue choisie (cookie lang et stockage local dataeasy.lang).",
          "Aucun autre cookie n'est déposé.",
        ] },
        { h: "Sécurité", p: ["Connexions chiffrées (HTTPS), mots de passe chiffrés avec Argon2, confirmation de l'adresse e-mail, blocage temporaire après plusieurs mots de passe faux, protection contre les requêtes intersites, cloisonnement strict entre les espaces. Aucun système n'étant infaillible, signalez-nous tout problème à " + E.email + "."] },
        { h: "Vos droits", p: [`Vous pouvez accéder à vos données, les rectifier, vous opposer à leur traitement ou demander leur suppression. La plupart de ces actions se font directement dans Paramètres (modification du compte, suppression définitive). Pour toute autre demande : ${E.email}. Vous pouvez aussi saisir l'ARTCI (Autorité de Régulation des Télécommunications/TIC de Côte d'Ivoire), autorité de protection des données personnelles.`] },
        { h: "Modifications", p: [`Cette politique peut évoluer, par exemple si une nouvelle fonction utilise de nouveaux prestataires. La date de mise à jour figure en haut de la page ; en cas de changement important, vous serez prévenu par e-mail.`] },
      ],
      en: [
        { h: "Data controller", p: [`${E.name}, ${E.status.en.toLowerCase()}, ${E.city}, reachable at ${E.email}. Processing is governed by Ivorian Law No. 2013-450 of 19 June 2013 on the protection of personal data.${E.artciDeclaration ? ` ARTCI declaration: ${E.artciDeclaration}.` : ""}`] },
        { h: "Data we process", list: [
          "Your account: name, e-mail address, password (stored only as an Argon2 hash, never in clear text), role in the workspace.",
          "Your workspace: name, optional logo, current plan, invited members.",
          "Your files and results: uploaded files, data preparation, analyses, models and reports.",
          "Payments: when you buy, your first name, last name, e-mail and phone number are sent to Chariow, which collects the payment. We only keep the sale reference, plan, duration, amount and date; no card data goes through DataEasy.",
          "Security logs: logins, failed attempts (with the e-mail entered), important actions in the workspace.",
          "Share links: number of views and date of last view.",
        ] },
        { h: "Why", list: [
          "To provide the service: calculations, reports, sharing, teamwork (performance of the contract).",
          "To secure accounts: address confirmation, password attempt limits, logs (legitimate interest).",
          "To handle payments and end-of-pass reminders (contract, accounting obligations).",
          "To answer your messages.",
        ] },
        { h: "What we do not do", list: [
          "We do not sell or rent your data.",
          "We do not use the content of your files for anything other than your own calculations, and we do not send it to any artificial intelligence service.",
          "The site uses no advertising cookies and no third-party audience measurement.",
        ] },
        { h: "Data contained in your files", p: ["If your files contain personal data (customers, employees, patients…), you remain responsible for it: you must be entitled to process it and have informed the people concerned. DataEasy processes it only to run the calculations you request, on your behalf."] },
        { h: "Retention", list: [
          "Account, files, analyses, models, reports and share links: as long as your account exists. Deleting the account (Settings) erases them permanently and immediately.",
          "Security logs: 12 months, then automatic deletion.",
          "Payment references: kept for accounting, without name or e-mail once the account is deleted.",
          "Confirmation and reset links: deleted a few days after they expire.",
        ] },
        { h: "Providers and transfers outside Côte d'Ivoire", p: ["The service relies on the providers below. Their servers may be located outside Côte d'Ivoire (notably in the United States or Europe). They access data only to provide their service."],
          list: PROVIDERS.map((x) => `${x.name}: ${x.role.en}`) },
        { h: "Cookies and local storage", list: [
          "Session cookies (access_token, refresh_token): required to stay logged in, not readable by scripts.",
          "Chosen language (lang cookie and dataeasy.lang local storage).",
          "No other cookie is set.",
        ] },
        { h: "Security", p: ["Encrypted connections (HTTPS), Argon2 password hashing, e-mail confirmation, temporary lock after repeated wrong passwords, cross-site request protection, strict separation between workspaces. No system is flawless: report any issue to " + E.email + "."] },
        { h: "Your rights", p: [`You can access, correct, object to the processing of, or request deletion of your data. Most of this can be done directly in Settings (account changes, permanent deletion). For any other request: ${E.email}. You may also contact ARTCI (Autorité de Régulation des Télécommunications/TIC de Côte d'Ivoire), the personal data protection authority.`] },
        { h: "Changes", p: ["This policy may change, for example if a new feature uses new providers. The update date is shown at the top of the page; for significant changes you will be notified by e-mail."] },
      ],
    },
  },

  terms: {
    slug: { fr: "conditions", en: "terms" },
    title: { fr: "Conditions générales d'utilisation et de vente", en: "Terms of use and sale" },
    description: { fr: "Règles d'utilisation de DataEasy, offres, paiement, responsabilités.", en: "Rules for using DataEasy, plans, payment, responsibilities." },
    body: {
      fr: [
        { h: "1. Objet", p: [`Les présentes conditions encadrent l'utilisation du service en ligne DataEasy (dataeasy.inovgen.app), édité par ${E.name}. Créer un compte ou acheter un pass vaut acceptation de ces conditions.`] },
        { h: "2. Compte", list: [
          "Le compte est personnel. Vous devez fournir une adresse e-mail valide et la confirmer pour utiliser le service.",
          "Vous êtes responsable de la confidentialité de votre mot de passe et des actions faites depuis votre compte.",
          "Avec l'offre Business, le propriétaire de l'espace peut inviter des membres ; il reste responsable de leur usage.",
        ] },
        { h: "3. Offres et prix", list: [
          "L'offre Free est gratuite, avec les limites affichées sur la page des offres.",
          "Les offres Starter, Professional et Business sont vendues sous forme de pass prépayés, pour la durée indiquée lors de l'achat. Les prix sont affichés en FCFA ; les taxes éventuelles sont indiquées au moment du paiement.",
          "Il n'y a pas de renouvellement automatique : à l'échéance, l'espace revient à l'offre Free et vos données sont conservées. Un rappel est envoyé 7 jours puis 1 jour avant l'échéance.",
          "Racheter la même offre prolonge le pass. Passer à une autre offre en cours de pass convertit le temps restant au prorata du prix par jour des deux offres.",
          "Les limites de chaque offre (projets, fichiers, analyses par mois, fonctions) sont celles affichées sur la page des offres au moment de l'achat.",
        ] },
        { h: "4. Paiement", p: ["Le paiement est encaissé par Chariow (Mobile Money ou carte bancaire selon votre pays). Le pass est activé dès que Chariow confirme la vente. En cas de difficulté, le bouton « Vérifier » de la page Offre et paiement relance la vérification ; sinon, écrivez-nous avec la référence de la vente."] },
        { h: "5. Remboursement", p: ["Un pass activé n'est pas remboursable, le service étant accessible immédiatement. Si le service a été indisponible de notre fait pendant une part importante de votre pass, écrivez-nous : nous prolongerons le pass ou vous rembourserons la part concernée."] },
        { h: "6. Vos données et vos résultats", list: [
          "Vous restez propriétaire des fichiers importés et des résultats obtenus. Vous nous autorisez seulement à les stocker et à les traiter pour vous fournir le service.",
          "Vous garantissez avoir le droit d'utiliser les données que vous importez, en particulier les données personnelles de tiers.",
          "Les liens de partage que vous créez rendent le résultat ou le rapport visible par toute personne qui a le lien, jusqu'à sa désactivation ou son expiration. Vous êtes responsable de ce que vous partagez.",
          "Le traitement des données personnelles est décrit dans la politique de confidentialité.",
        ] },
        { h: "7. Nature des résultats", p: ["DataEasy calcule les résultats avec des méthodes statistiques reconnues et indique leurs conditions d'application. Ces résultats sont une aide à la décision : leur qualité dépend des données fournies, et les décisions prises sur leur base restent sous votre responsabilité. Pour un usage réglementaire ou critique (santé, sécurité, conformité), faites valider les résultats par un professionnel."] },
        { h: "8. Usage acceptable", list: [
          "Pas d'usage illégal, ni de fichiers dont la détention ou le traitement est interdit.",
          "Pas de tentative d'accès aux espaces d'autres utilisateurs, de contournement des limites des offres ou de surcharge volontaire du service.",
          "En cas de manquement, l'accès peut être suspendu, après avertissement sauf urgence.",
        ] },
        { h: "9. Disponibilité", p: ["Le service est fourni avec soin mais sans garantie de disponibilité permanente : des interruptions (maintenance, panne d'un prestataire, mise en veille du serveur après une période d'inactivité) sont possibles. Nous conseillons de garder une copie de vos fichiers d'origine."] },
        { h: "10. Responsabilité", p: ["Notre responsabilité est limitée aux dommages directs et, au total, au montant que vous avez payé pour le service au cours des 12 derniers mois. Nous ne sommes pas responsables des dommages indirects (perte de chiffre d'affaires, de données non sauvegardées par ailleurs, décision prise sur la base d'un résultat)."] },
        { h: "11. Fin du contrat", p: ["Vous pouvez supprimer votre compte à tout moment depuis Paramètres : vos fichiers, analyses et rapports sont alors effacés définitivement. Un pass en cours n'est pas remboursé en cas de suppression à votre initiative."] },
        { h: "12. Modification des conditions", p: ["Ces conditions peuvent évoluer. La date de mise à jour figure en haut de la page ; en cas de changement important, vous serez prévenu par e-mail avant son entrée en vigueur. Un pass déjà acheté reste soumis aux conditions en vigueur lors de l'achat."] },
        { h: "13. Droit applicable et litiges", p: [`Ces conditions sont régies par le droit ivoirien. En cas de désaccord, écrivez d'abord à ${E.email} pour chercher une solution amiable. À défaut, les tribunaux compétents d'Abidjan seront saisis.`] },
      ],
      en: [
        { h: "1. Purpose", p: [`These terms govern the use of the DataEasy online service (dataeasy.inovgen.app), published by ${E.name}. Creating an account or buying a pass means you accept these terms.`] },
        { h: "2. Account", list: [
          "Accounts are personal. You must provide a valid e-mail address and confirm it to use the service.",
          "You are responsible for keeping your password confidential and for actions taken from your account.",
          "With the Business plan, the workspace owner may invite members and remains responsible for their use.",
        ] },
        { h: "3. Plans and prices", list: [
          "The Free plan is free, within the limits shown on the pricing page.",
          "Starter, Professional and Business are sold as prepaid passes, for the duration shown at purchase. Prices are shown in FCFA; any taxes are shown at payment.",
          "There is no automatic renewal: when the pass ends, the workspace returns to the Free plan and your data is kept. A reminder is sent 7 days and 1 day before the end date.",
          "Buying the same plan again extends the pass. Switching to another plan during a pass converts the remaining time pro rata to the daily price of both plans.",
          "The limits of each plan (projects, files, analyses per month, features) are those shown on the pricing page at the time of purchase.",
        ] },
        { h: "4. Payment", p: ["Payment is collected by Chariow (Mobile Money or card depending on your country). The pass is activated as soon as Chariow confirms the sale. If anything goes wrong, the “Check” button on the Plan and payment page checks again; otherwise, write to us with the sale reference."] },
        { h: "5. Refunds", p: ["An activated pass is not refundable, since the service is available immediately. If the service was unavailable through our fault for a significant part of your pass, write to us: we will extend the pass or refund the corresponding part."] },
        { h: "6. Your data and results", list: [
          "You remain the owner of uploaded files and of the results. You only authorize us to store and process them to provide the service.",
          "You guarantee that you are entitled to use the data you upload, in particular third parties' personal data.",
          "Share links you create make the result or report visible to anyone who has the link, until it is disabled or expires. You are responsible for what you share.",
          "Personal data processing is described in the privacy policy.",
        ] },
        { h: "7. Nature of results", p: ["DataEasy computes results with recognized statistical methods and states their assumptions. Results are decision support: their quality depends on the data provided, and decisions based on them remain your responsibility. For regulatory or critical use (health, safety, compliance), have the results validated by a professional."] },
        { h: "8. Acceptable use", list: [
          "No illegal use, and no files whose possession or processing is prohibited.",
          "No attempt to access other users' workspaces, bypass plan limits or deliberately overload the service.",
          "In case of breach, access may be suspended, after a warning except in emergencies.",
        ] },
        { h: "9. Availability", p: ["The service is provided with care but without a guarantee of permanent availability: interruptions (maintenance, provider outage, server sleep after inactivity) may occur. We recommend keeping a copy of your original files."] },
        { h: "10. Liability", p: ["Our liability is limited to direct damage and, in total, to the amount you paid for the service in the last 12 months. We are not liable for indirect damage (lost revenue, data not saved elsewhere, decisions based on a result)."] },
        { h: "11. Termination", p: ["You can delete your account at any time from Settings: your files, analyses and reports are then permanently erased. A current pass is not refunded if you delete the account yourself."] },
        { h: "12. Changes to these terms", p: ["These terms may change. The update date is shown at the top of the page; for significant changes you will be notified by e-mail before they take effect. A pass already bought remains subject to the terms in force at purchase."] },
        { h: "13. Governing law and disputes", p: [`These terms are governed by Ivorian law. In case of disagreement, first write to ${E.email} to find an amicable solution. Failing that, the competent courts of Abidjan will have jurisdiction.`] },
      ],
    },
  },
};

export const legalHref = (doc: keyof typeof LEGAL, l: Locale) => `${l === "en" ? "/en" : ""}/${LEGAL[doc].slug[l]}`;
