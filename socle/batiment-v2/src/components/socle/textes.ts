/*
 * SOCLE BATIMENT V2 : les textes des gabarits v2, par langue. Les autres
 * (bouton de demande, « Ouvrir le menu »...) restent dans `TEXTES` de
 * src/data/navigation.ts. Seule la DEMANDE est gratuite, jamais le devis.
 */
import { SITE_CONFIG } from "@/data/config";

export const LANGUE = (SITE_CONFIG as { langue?: "fr" | "de" }).langue ?? "fr";

export const TEXTES_V2 = {
  fr: {
    gratuite: "Demande gratuite · Sans engagement",
    sousMenu: (famille: string) => `Sous-menu ${famille}`,
    pied: "Pied de page",
    barre: "Contact rapide",
    droits: "Tous droits réservés.",
    etape: (n: number, total: number) => `Étape ${n} sur ${total}`,
    retour: "Retour",
    continuer: "Continuer",
    prenom: "Prénom",
    nom: "Nom",
    nomComplet: "Prénom et nom",
    telephone: "Téléphone",
    email: "E-mail",
    adresse: "Adresse",
    message: "Précisions",
    messageAide: "N'écrivez pas de code d'entrée ni quand le logement est vide.",
    facultatif: "facultatif",
    envoyer: "Envoyer ma demande",
    envoi: "Envoi en cours",
    confidentialite: "politique de confidentialité",
    erreurNom: "Indiquez votre nom : il est nécessaire pour traiter la demande.",
    erreurTelephone: "Indiquez un numéro de téléphone complet.",
    erreurVille: "Indiquez une localité ou un code postal.",
    sansJs: "Pour envoyer votre demande, activez JavaScript dans votre navigateur, puis rechargez la page.",
    sansJsAppel: "Vous pouvez aussi appeler le",
  },
  de: {
    gratuite: "Kostenlose Anfrage · Unverbindlich",
    sousMenu: (famille: string) => `Untermenü ${famille}`,
    pied: "Fussbereich",
    barre: "Schnellkontakt",
    droits: "Alle Rechte vorbehalten.",
    etape: (n: number, total: number) => `Schritt ${n} von ${total}`,
    retour: "Zurück",
    continuer: "Weiter",
    prenom: "Vorname",
    nom: "Nachname",
    nomComplet: "Vorname und Name",
    telephone: "Telefonnummer",
    email: "E-Mail",
    adresse: "Adresse",
    message: "Weitere Angaben",
    messageAide: "Schreiben Sie keinen Türcode und nicht, wann die Wohnung leer steht.",
    facultatif: "freiwillig",
    envoyer: "Anfrage senden",
    envoi: "Wird gesendet",
    confidentialite: "Datenschutzerklärung",
    erreurNom: "Bitte geben Sie Ihren Namen an: Er wird für die Bearbeitung Ihrer Anfrage benötigt.",
    erreurTelephone: "Bitte geben Sie eine vollständige Telefonnummer an.",
    erreurVille: "Bitte geben Sie einen Ort oder eine Postleitzahl an.",
    sansJs: "Um Ihre Anfrage zu senden, aktivieren Sie bitte JavaScript in Ihrem Browser und laden Sie die Seite neu.",
    sansJsAppel: "",
  },
}[LANGUE];
