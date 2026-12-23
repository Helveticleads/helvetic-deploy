/*
 * LE PIED DU SITE. Ce fichier appartient au site ; sa forme est dans
 * src/components/socle/contrat.ts. EXEMPLE, a remplacer.
 * Aucun lien vers un autre site du parc.
 */
import type { DonneesPied } from "@/components/socle/contrat";

export const PIED: DonneesPied = {
  disposition: "colonnes",
  bande: {
    titre: "Une question sur votre installation ?",
    texte: "Décrivez-la en quelques clics. La demande est gratuite et sans engagement.",
  },
  presentation: "Entretien et dépannage en Suisse romande.",
  courriel: true,
  colonnes: [
    { titre: "Services", liens: [{ libelle: "Contrôle annuel", href: "/services/controle-annuel" }] },
    { titre: "Problèmes", liens: [{ libelle: "Bruit inhabituel", href: "/problemes/bruit-inhabituel" }] },
    { titre: "Guides", liens: [{ libelle: "Préparer la visite", href: "/conseils/preparer-la-visite" }] },
    { titre: "Zones", liens: [{ libelle: "Toutes les villes", href: "/villes" }] },
  ],
  toujours: {
    faq: { libelle: "FAQ", href: "/faq" },
    journal: { libelle: "Blog", href: "/blog" },
    aPropos: { libelle: "À propos", href: "/a-propos" },
    contact: { libelle: "Contact", href: "/contact" },
  },
  legal: [
    { libelle: "Mentions légales", href: "/mentions-legales" },
    { libelle: "Confidentialité", href: "/politique-confidentialite" },
    /* { libelle: "Gérer les cookies", action: openCookieSettings }, */
  ],
};
