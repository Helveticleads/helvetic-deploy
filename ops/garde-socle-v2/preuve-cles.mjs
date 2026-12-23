#!/usr/bin/env node
/**
 * PREUVE DES CLES : ce que `champsEnvoyes` (socle v2) prepare pour chacun des
 * sites de CLES_SITES, contre ce que leur formulaire envoie aujourd'hui.
 *
 * Les attendus sont ecrits a la main, d'apres le code des formulaires et leurs
 * corps enregistres : 65 envois d'accueil des huit sites de la vague 1, rejoues
 * dans un navigateur le 23.12.2026, et, rejoues dans Node le meme jour, les 8
 * d'isolation, les 8 de toiture et les 9 de dachdecker ; tous identiques.
 * vitrerie, plomberie et isolation ont en plus un champ libre facultatif (accord
 * de Frederic, 23.12.2026) : vide, l'envoi est celui d'avant.
 * daemmung : lu dans son code, sans corps enregistre. Aucune coordonnee reelle : le depot est public.
 *
 *   node ops/garde-socle-v2/preuve-cles.mjs      (Node 22.18 ou plus)
 */
import { champsEnvoyes, lieuEnvoye } from "../../socle/batiment-v2/src/components/socle/champs.ts";
import { CLES_SITES } from "./verifier-v2.mjs";

const lire = (s) => {
  const [identite, sa, sansReponse, rappel, ville, message, messageVide, net] = s.split("|");
  return { identite, stepAnswers: sa.split(","), sansReponse, rappel, ville, message, messageVide, messageNettoye: net === "nettoye" };
};
const reponses = { service: "s", installation: "i", profil: "p", echeance: "e", ville: " Ville " };
const contact = { prenom: " P ", nom: " N ", telephone: " T ", email: "m", adresse: "a", message: " libre " };
const commun = { nom: "N", telephone: "T", email: "m", service: "s", echeance: "e" };
const deux = { stepAnswers: { installation: "i", profil: "p" } };
const trois = { stepAnswers: { installation: "i", profil: "p", adresse: "a" } };
const marque = "[Installation: i]";

/* complet ; puis sans e-mail, adresse ni message : seules les cles qui changent. */
const ATTENDUS = {
  "helvetique-assainissement.ch": [{ prenom: "P", ville: "Ville", message: `${marque}  libre `, ...deux, rappelSouhaite: true }, { message: marque }],
  "helvetic-rohrreinigung.ch": [{ prenom: "P", ville: "Ville", message: "libre", ...trois, rappelSouhaite: true }, { message: undefined, ...deux }],
  "helvetique-vitrerie.ch": [{ ville: "Ville", message: `${marque} libre`, ...deux }, { message: marque }],
  "helvetic-glaserei.ch": [{ ville: "Ville", message: " libre ", ...trois }, { message: undefined, ...deux }],
  "helvetique-ramonage.ch": [{ prenom: "P", ville: "Ville", message: " libre ", ...deux }, { message: "" }],
  "helvetic-kaminfeger.ch": [{ prenom: "P", ville: " Ville ", message: " libre ", ...trois }, { message: undefined, ...deux }],
  "helvetique-plomberie.ch": [{ ville: "Ville", message: `${marque} libre`, ...deux }, { message: marque }],
  "helvetic-sanitaer.ch": [{ ville: " Ville ", message: " libre ", ...trois }, { message: undefined, ...deux }],
  "helvetique-isolation.ch": [{ prenom: "P", ville: "Ville", message: `${marque} libre`, ...deux }, { message: marque }],
  "helvetic-daemmung.ch": [{ prenom: "P", ville: " Ville ", message: " libre ", ...trois }, { message: undefined, ...deux }],
  "helvetique-toiture.ch": [{ prenom: "P", ville: "Ville", message: `${marque}  libre `, ...deux }, { message: marque }],
  "helvetic-dachdecker.ch": [{ prenom: "P", ville: " Ville ", message: "libre", ...trois }, { message: undefined, ...deux }],
};

const trie = (o) => JSON.stringify(Object.fromEntries(Object.entries(o).filter(([, v]) => v !== undefined).sort(([a], [b]) => a.localeCompare(b))));
let rates = 0;
const comparer = (nom, recu, attendu) => {
  const ok = trie(recu) === trie(attendu);
  if (!ok) rates += 1;
  console.log(`${ok ? "OK  " : "RATE"} ${nom}${ok ? "" : `\n     attendu ${trie(attendu)}\n     recu    ${trie(recu)}`}`);
};
for (const [site, signature] of Object.entries(CLES_SITES)) {
  const cles = lire(signature);
  const [complet, vide] = ATTENDUS[site];
  comparer(`${site}, tout rempli`, champsEnvoyes(cles, reponses, contact), { ...commun, ...complet });
  comparer(`${site}, facultatifs vides`, champsEnvoyes(cles, reponses, { ...contact, email: "", adresse: "", message: "" }), { ...commun, ...complet, email: undefined, ...vide });
}
const sanitaer = lire(CLES_SITES["helvetic-sanitaer.ch"]);
comparer("helvetic-sanitaer.ch, venu du lien de rappel", champsEnvoyes(sanitaer, reponses, contact, true), { ...commun, ...ATTENDUS["helvetic-sanitaer.ch"][0], rappelSouhaite: true });
const sans = { service: "s", echeance: "e", ville: "V" };
comparer("helvetique-plomberie.ch, sans reponse : cles vides", { sa: champsEnvoyes(lire(CLES_SITES["helvetique-plomberie.ch"]), sans, contact).stepAnswers }, { sa: { installation: "", profil: "" } });
comparer("helvetique-vitrerie.ch, sans reponse : cles absentes", { sa: champsEnvoyes(lire(CLES_SITES["helvetique-vitrerie.ch"]), sans, contact).stepAnswers }, { sa: {} });
/* `npa` et `canton`, les deux seules cles ajoutees, d'une suggestion choisie. */
comparer("suggestion choisie", lieuEnvoye({ npa: "1123", canton: "VD" }), { npa: "1123", canton: "VD" });
comparer("ville a plusieurs codes : le canton seul", lieuEnvoye({ canton: "VD" }), { canton: "VD" });
comparer("saisie libre : aucune cle", lieuEnvoye(null), {});
comparer("code ou canton mal forme : ecarte", { a: lieuEnvoye({ npa: "12", canton: "VD" }), b: lieuEnvoye({ npa: "1123", canton: "Vaud" }) }, { a: { canton: "VD" }, b: {} });
/* Contre-epreuve : un mauvais reglage se voit. */
const faux = trie(champsEnvoyes({ ...sanitaer, ville: "nettoyee" }, reponses, contact)) === trie({ ...commun, ...ATTENDUS["helvetic-sanitaer.ch"][0] });
if (faux) { rates += 1; console.log("RATE la preuve ne voit pas un mauvais reglage"); }
console.log(rates ? `\nPREUVE_CLES_FAIL ${rates}` : `\nPREUVE_CLES_OK ${Object.keys(CLES_SITES).length} sites, memes cles et memes valeurs qu'aujourd'hui`);
process.exit(rates ? 1 : 0);
