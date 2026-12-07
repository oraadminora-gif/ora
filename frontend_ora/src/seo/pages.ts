// src/seo/pages.ts
// Titre et description de chaque page publique, pour les moteurs de recherche
// et les aperçus de partage (LinkedIn, WhatsApp, Facebook…).
// Une page ajoutée ici est aussi générée en HTML à la construction et ajoutée
// au plan du site (sitemap.xml), voir scripts/prerender.mjs.
// Conseils : titre de 60 caractères au plus, description de 150 environ.

export const SITE_URL = 'https://objectifreussirapprentissage.eu';
export const SITE_NOM = "ORA — Objectif Réussir l'Apprentissage";

export interface PageSeo {
  chemin: string;
  titre: string;
  description: string;
  /** Importance relative pour le plan du site (0 à 1) */
  priorite: number;
}

export const PAGES_PUBLIQUES: PageSeo[] = [
  {
    chemin: '/',
    titre: "ORA — Mentorat gratuit pour réussir son apprentissage",
    description: "ORA met en relation des jeunes en apprentissage ou en recherche d'alternance avec un mentor bénévole, pour trouver une entreprise ou un CFA et éviter les ruptures. Gratuit.",
    priorite: 1,
  },
  {
    chemin: '/ora',
    titre: "Qui sommes-nous ? Le programme ORA",
    description: "Né en 2020, ORA accompagne gratuitement les apprentis grâce à des mentors bénévoles pour prévenir les ruptures de contrat d'apprentissage.",
    priorite: 0.8,
  },
  {
    chemin: '/apprentis',
    titre: "Apprentis : être accompagné par un mentor — ORA",
    description: "Tu es apprenti ou tu cherches une alternance ? Un mentor bénévole t'aide à trouver ton entreprise ou ton CFA, à prendre confiance et à réussir. Gratuit.",
    priorite: 0.9,
  },
  {
    chemin: '/apprentis/inscription',
    titre: "Demander un mentor (inscription apprenti) — ORA",
    description: "Inscris-toi en quelques minutes pour être mis en relation avec un mentor bénévole près de chez toi. Accompagnement gratuit et confidentiel.",
    priorite: 0.9,
  },
  {
    chemin: '/mentors',
    titre: "Devenir mentor bénévole d'un apprenti — ORA",
    description: "Partagez votre expérience : devenez mentor bénévole et accompagnez un jeune apprenti vers la réussite de sa formation et de son projet professionnel.",
    priorite: 0.9,
  },
  {
    chemin: '/mentors/inscription',
    titre: "Candidature mentor bénévole — ORA",
    description: "Proposez votre candidature pour devenir mentor bénévole ORA. Elle est transmise au pôle de votre département.",
    priorite: 0.7,
  },
  {
    chemin: '/faq',
    titre: "Questions fréquentes sur l'apprentissage et le mentorat — ORA",
    description: "Salaire de l'apprenti, âge, contrat, difficultés avec l'employeur, rôle du mentor : les réponses aux questions fréquentes sur l'apprentissage et le mentorat ORA.",
    priorite: 0.8,
  },
  {
    chemin: '/temoignages',
    titre: "Témoignages d'apprentis et de mentors — ORA",
    description: "Apprentis et mentors racontent leur expérience du mentorat ORA.",
    priorite: 0.6,
  },
  {
    chemin: '/partenaires',
    titre: "Nos partenaires — ORA",
    description: "ORA est coordonné par Talents Seniors Bénévoles (AGIRabcd, ECTI, EGEE, OTECI) et membre du Collectif Mentorat.",
    priorite: 0.6,
  },
  {
    chemin: '/soutiens',
    titre: "Ils nous soutiennent — ORA",
    description: "Les institutions qui soutiennent le programme de mentorat ORA, au niveau national et régional.",
    priorite: 0.5,
  },
  {
    chemin: '/cfa-partenaires',
    titre: "CFA partenaires — ORA",
    description: "Les centres de formation d'apprentis (CFA) partenaires du programme de mentorat ORA.",
    priorite: 0.6,
  },
  {
    chemin: '/implantations',
    titre: "Les pôles ORA près de chez vous — Implantations",
    description: "Carte des pôles ORA en France : trouvez le pôle de votre département et un mentor bénévole près de chez vous.",
    priorite: 0.8,
  },
  {
    chemin: '/contact',
    titre: "Contacter ORA",
    description: "Une question sur le mentorat ORA ? Écrivez-nous.",
    priorite: 0.6,
  },
  {
    chemin: '/mentions-legales',
    titre: "Mentions légales — ORA",
    description: "Mentions légales du site ORA — Objectif Réussir l'Apprentissage, édité par l'association Talents Seniors Bénévoles.",
    priorite: 0.2,
  },
  {
    chemin: '/politique-confidentialite',
    titre: "Politique de confidentialité — ORA",
    description: "Comment ORA protège les données personnelles des apprentis et des mentors, conformément au RGPD.",
    priorite: 0.2,
  },
  {
    chemin: '/cgv',
    titre: "Conditions générales d'utilisation — ORA",
    description: "Conditions générales d'utilisation du site et du service de mentorat ORA.",
    priorite: 0.2,
  },
];

/** Pages à ne pas faire apparaître dans les moteurs (espaces privés, liens personnels…) */
export function estPrivee(chemin: string): boolean {
  return seoDe(chemin) === undefined;
}

export function seoDe(chemin: string): PageSeo | undefined {
  const c = chemin.length > 1 ? chemin.replace(/\/+$/, '') : chemin;
  return PAGES_PUBLIQUES.find(p => p.chemin === c);
}
