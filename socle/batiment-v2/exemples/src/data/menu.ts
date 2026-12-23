/*
 * LE MENU DU SITE. Ce fichier appartient au site ; sa forme est dans
 * src/components/socle/contrat.ts. EXEMPLE d'un metier fictif, a remplacer.
 *
 * Six familles au plus, six groupes par panneau (« Urgences » compris), huit
 * liens par groupe. Chaque page n'y figure qu'une fois.
 */
import type { Menu } from "@/components/socle/contrat";

/* Une famille ou un groupe que le site n'a pas : l'ecrire en condition, ou ne pas l'ecrire. */
const cantons: { nom: string; slug: string }[] = [];

export const MENU: Menu = {
  zone: "Suisse romande",
  familles: [
    {
      id: "services",
      libelle: "Services",
      href: "/services",
      disposition: "colonnes",
      aide: "Vous hésitez entre deux services ? Décrivez la situation, sans chercher le bon mot.",
      carte: {
        titre: "Décrivez votre projet",
        texte: "Six questions courtes, un clic par réponse.",
        bouton: "Commencer",
        photo: { src: "/images/menu-services.webp", alt: "", largeur: 640, hauteur: 400 },
      },
      groupes: [
        {
          titre: "Entretien",
          liens: [
            { libelle: "Contrôle annuel", href: "/services/controle-annuel", icone: "outil" },
            { libelle: "Nettoyage", href: "/services/nettoyage", icone: "maison" },
          ],
        },
        {
          titre: "Urgences",
          urgence: true,
          liens: [{ libelle: "Panne complète", href: "/services/panne-complete", icone: "alerte" }],
        },
      ],
    },
    {
      id: "materiaux",
      libelle: "Matériaux",
      href: "/materiaux",
      disposition: "liste-apercu",
      groupes: [
        {
          titre: "Les plus courants",
          liens: [
            {
              libelle: "Acier inoxydable",
              href: "/materiaux/acier-inoxydable",
              icone: "piece",
              apercu: { texte: "Résiste à l'humidité, se nettoie sans produit." },
            },
          ],
        },
      ],
    },
    {
      id: "zones",
      libelle: "Zones",
      href: "/villes",
      groupes: [
        {
          titre: "Cantons",
          liens: cantons.map((c) => ({ libelle: c.nom, href: `/cantons/${c.slug}`, icone: "lieu" as const })),
        },
        { titre: "Villes", liens: [{ libelle: "Ville exemple", href: "/villes/ville-exemple", icone: "lieu" }] },
      ],
    },
    { id: "tarifs", libelle: "Tarifs", href: "/tarifs" },
  ],
};
