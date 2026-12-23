/*
 * SOCLE BATIMENT V2 : les consignes de danger, les memes sur tous les sites.
 *
 * Textes decides par le proprietaire, au mot pres : un site les importe, il ne les
 * reecrit pas. Une consigne se voit sans clic, en haut de la page, jamais
 * seulement dans une FAQ repliee ni sous le bandeau des cookies.
 */
import { LANGUE } from "@/components/socle/textes";

export const CONSIGNES = {
  fr: {
    /* 23.12.2026, 21 h : on sort d'abord, sans ouvrir de fenetre. */
    gaz: "Odeur de gaz : sortez tous tout de suite, sans ouvrir de fenêtre. N'allumez rien, ne touchez à aucun interrupteur ni à une sonnette, ne téléphonez pas à l'intérieur. Une fois dehors, appelez le 118, puis votre service du gaz.",
  },
  de: {
    gaz: "Gasgeruch: Gehen Sie alle hinaus, ohne ein Fenster zu öffnen. Zünden Sie nichts an, betätigen Sie keinen Schalter und keine Klingel, telefonieren Sie nicht im Haus. Wählen Sie draussen 118, danach Ihren Gasversorger.",
  },
}[LANGUE];
