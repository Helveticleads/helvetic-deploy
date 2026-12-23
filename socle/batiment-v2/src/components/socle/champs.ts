/*
 * SOCLE BATIMENT V2 : des reponses aux champs envoyes.
 *
 * Fonction PURE : les memes reponses donnent les memes champs, sans navigateur.
 * C'est elle que mesure `ops/garde-socle-v2/preuve-cles.mjs`. Elle ne fait que
 * preparer l'argument de `construireCharge` (src/lib/api.ts), qui reste le seul
 * a ecrire la charge.
 */
import type { ReglageCles, ReponsesFormulaire } from "@/components/socle/contrat";

export type Contact = {
  prenom: string;
  nom: string;
  telephone: string;
  email: string;
  adresse: string;
  message: string;
};

export const CONTACT_VIDE: Contact = { prenom: "", nom: "", telephone: "", email: "", adresse: "", message: "" };

/** La suggestion choisie : `npa` seulement quand un seul code est possible. */
export type Lieu = { npa?: string; canton: string };

/*
 * Les deux seules cles que le socle v2 ajoute aux formulaires d'aujourd'hui.
 * Rien n'est devine : pas de suggestion choisie, pas de cle ; une ville a
 * plusieurs codes, prise par son nom, ne donne que son canton.
 */
export function lieuEnvoye(lieu: Lieu | null): { npa?: string; canton?: string } {
  if (!lieu || !/^[A-Z]{2}$/.test(lieu.canton)) return {};
  return { ...(/^\d{4}$/.test(lieu.npa ?? "") ? { npa: lieu.npa } : {}), canton: lieu.canton };
}

export function champsEnvoyes(
  cles: ReglageCles,
  reponses: ReponsesFormulaire & { ville?: string },
  contact: Contact,
  venuDuRappel = false,
) {
  const stepAnswers: Record<string, string> = {};
  const valeurs = { installation: reponses.installation, profil: reponses.profil, adresse: contact.adresse };
  for (const cle of cles.stepAnswers) {
    const v = valeurs[cle];
    if (v) stepAnswers[cle] = v;
    else if (cles.sansReponse === "vide" && cle !== "adresse") stepAnswers[cle] = "";
  }

  const libre = cles.messageNettoye ? contact.message.trim() : contact.message;
  const marque = reponses.installation ? `[Installation: ${reponses.installation}]` : "";
  let message: string | undefined;
  if (cles.message === "libre") message = libre;
  else if (cles.message === "installation") message = marque;
  else message = marque && libre ? `${marque} ${libre}` : marque || libre;
  if (!message && cles.messageVide === "absent") message = undefined;

  const rappel = cles.rappel === "toujours" || (cles.rappel === "lien-de-rappel" && venuDuRappel);
  const ville = cles.ville === "nettoyee" ? reponses.ville?.trim() || undefined : reponses.ville;

  return {
    ...(cles.identite === "prenom-nom" ? { prenom: contact.prenom.trim() } : {}),
    nom: contact.nom.trim(),
    telephone: contact.telephone.trim(),
    email: contact.email || undefined,
    message,
    ville,
    service: reponses.service,
    echeance: reponses.echeance,
    stepAnswers,
    ...(rappel ? { rappelSouhaite: true } : {}),
  };
}
