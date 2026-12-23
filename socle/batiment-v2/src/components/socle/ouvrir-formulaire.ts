/*
 * SOCLE BATIMENT V2 : ouvrir le formulaire avec un choix deja fait.
 *
 * L'outil interactif du site appelle `ouvrirFormulaire({ service: "wc-bouche" })`.
 * Formulaire present : il prend les reponses, se place a la premiere question
 * sans reponse et vient a l'ecran. Absent : les reponses attendent dans la
 * session, et la page du formulaire s'ouvre. Les valeurs inconnues du
 * formulaire sont ignorees : rien d'inattendu ne part dans une demande.
 */
import type { ReponsesFormulaire } from "@/components/socle/contrat";
import { lienCanonique } from "@/data/navigation";

export const ANCRE_FORMULAIRE = "hero-form";
export const EVENEMENT_FORMULAIRE = "socle:formulaire";
const CLE = "socle_formulaire";

export function ouvrirFormulaire(reponses: ReponsesFormulaire, page = "/"): void {
  if (document.getElementById(ANCRE_FORMULAIRE)) {
    window.dispatchEvent(new CustomEvent(EVENEMENT_FORMULAIRE, { detail: reponses }));
    return;
  }
  try {
    sessionStorage.setItem(CLE, JSON.stringify(reponses));
  } catch {
    /* sans session, le formulaire s'ouvre simplement au debut */
  }
  window.location.href = `${lienCanonique(page)}#${ANCRE_FORMULAIRE}`;
}

/** Les reponses laissees par une autre page, une seule fois. */
export function reponsesEnAttente(): ReponsesFormulaire | null {
  try {
    const brut = sessionStorage.getItem(CLE);
    if (!brut) return null;
    sessionStorage.removeItem(CLE);
    const lues: unknown = JSON.parse(brut);
    return lues && typeof lues === "object" ? (lues as ReponsesFormulaire) : null;
  } catch {
    return null;
  }
}
