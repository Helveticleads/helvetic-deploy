/*
 * LE FORMULAIRE DU SITE. Ce fichier appartient au site ; sa forme est dans
 * src/components/socle/contrat.ts. EXEMPLE, a remplacer.
 *
 * `cles` decrit ce que le formulaire du site envoie AUJOURD'HUI (tableau de
 * docs/SOCLE-BATIMENT-V2.md, § 5). Les `valeur` des choix sont celles
 * d'aujourd'hui : elles partent dans la demande, elles ne se traduisent pas.
 */
import type { Formulaire } from "@/components/socle/contrat";

export const FORMULAIRE: Formulaire = {
  titre: "Votre demande",
  etapes: [
    {
      type: "choix",
      role: "service",
      question: "De quoi avez-vous besoin ?",
      aide: "Choisissez ce qui s'en approche le plus.",
      choix: [
        { valeur: "entretien", libelle: "Entretien", icone: "outil" },
        { valeur: "panne", libelle: "Panne", icone: "alerte" },
      ],
    },
    { type: "ville", question: "Où se trouve l'installation ?", aide: "Le code postal suffit.", exemple: "Ex. 1000" },
    {
      type: "choix",
      role: "echeance",
      question: "Pour quand ?",
      aide: "Votre réponse aide à classer la demande.",
      choix: [
        { valeur: "urgent", libelle: "Urgent", icone: "alerte" },
        { valeur: "planifier", libelle: "À planifier", icone: "guide" },
      ],
    },
    { type: "contact", question: "Vos coordonnées", aide: "Elles servent seulement à traiter la demande." },
  ],
  cles: {
    identite: "prenom-nom",
    stepAnswers: ["installation", "profil"],
    stepAnswersSansReponse: "absente",
    rappel: "absent",
    ville: "choix-resolu",
    message: "libre",
    messageVide: "absent",
  },
  pageMerci: "/merci",
  pageConfidentialite: "/politique-confidentialite",
};
