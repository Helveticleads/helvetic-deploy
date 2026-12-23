/*
 * SOCLE BATIMENT V2 : les textes des gabarits v2, par langue. Les autres
 * (bouton de demande, « Ouvrir le menu »...) restent dans `TEXTES` de
 * src/data/navigation.ts. Seule la DEMANDE est gratuite, jamais le devis.
 */
import { SITE_CONFIG } from "@/data/config";

const langue = (SITE_CONFIG as { langue?: "fr" | "de" }).langue ?? "fr";

export const TEXTES_V2 = {
  fr: {
    gratuite: "Demande gratuite · Sans engagement",
    sousMenu: (famille: string) => `Sous-menu ${famille}`,
    pied: "Pied de page",
    droits: "Tous droits réservés.",
  },
  de: {
    gratuite: "Kostenlose Anfrage · Unverbindlich",
    sousMenu: (famille: string) => `Untermenü ${famille}`,
    pied: "Fussbereich",
    droits: "Alle Rechte vorbehalten.",
  },
}[langue];
