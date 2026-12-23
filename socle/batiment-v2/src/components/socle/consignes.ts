/*
 * SOCLE BATIMENT V2 : les consignes de danger, les memes sur tous les sites.
 *
 * Textes decides par Frederic, au mot pres : un site les importe, il ne les
 * reecrit pas. Une consigne se voit sans clic, en haut de la page, jamais
 * seulement dans une FAQ repliee ni sous le bandeau des cookies.
 */
import { LANGUE } from "@/components/socle/textes";

export const CONSIGNES = {
  fr: {
    /* 23.12.2026 */
    gaz: "Odeur de gaz : n'allumez rien, ne touchez à aucun interrupteur ni à une sonnette, ne téléphonez pas à l'intérieur. Ouvrez les fenêtres en passant, sortez avec tout le monde, puis appelez de dehors le 118 ou votre service du gaz.",
  },
  de: {
    gaz: "Gasgeruch: nichts anzünden, keinen Schalter und keine Klingel betätigen, drinnen nicht telefonieren. Fenster auf, alle hinaus. Wählen Sie erst draussen 118 oder den Pikettdienst Ihres Gasversorgers.",
  },
}[LANGUE];
