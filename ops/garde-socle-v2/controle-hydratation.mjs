#!/usr/bin/env node
/**
 * CONTROLE DE L'HYDRATATION, pour un site qui passe a `hydrateRoot`
 * (docs/SOCLE-BATIMENT-V2.md, § 13). Il ne fait pas partie du build.
 *
 * Page par page, sur un dossier construit, trois choses :
 *   1. aucune erreur d'hydratation de React ;
 *   2. le HTML servi est garde : React ne l'a pas jete pour le redessiner ;
 *   3. apres affichage, autant de balises de tete que dans le HTML servi :
 *      titre, description, canonique, hreflang, Open Graph, JSON-LD.
 *
 *   node ops/garde-socle-v2/controle-hydratation.mjs <dist/public>
 *
 * Meme lecture que garde-liens.mjs : fichiers lus sur le disque, toute autre
 * requete coupee.
 */
import fs from "node:fs";
import path from "node:path";
import { adresse, controlerJs, formeDuSite, pagesHtml } from "./garde-liens.mjs";

const COMPTES = `(d) => { const n = (s) => d.querySelectorAll(s).length; return { titre: n("head > title"), description: n('meta[name="description"]'), canonique: n('link[rel="canonical"]'), hreflang: n('link[rel="alternate"][hreflang]'), openGraph: n('meta[property^="og:"]'), jsonLd: n('script[type="application/ld+json"]') }; }`;
const ESPION = `(() => {
  window.__erreurs = [];
  addEventListener("error", (e) => window.__erreurs.push(String(e.message)));
  const c = console.error; console.error = (...a) => { window.__erreurs.push(a.map(String).join(" ")); c.apply(console, a); };
  document.addEventListener("DOMContentLoaded", () => { window.__servi = document.getElementById("root")?.querySelector("main, h1") ?? null; window.__tete = (${COMPTES})(document); }, { capture: true, once: true });
})()`;
const RELEVE = `(async () => {
  const racine = document.getElementById("root");
  const monte = () => racine && Object.keys(racine).some((k) => k.startsWith("__reactContainer"));
  for (let t = 0; t < 8000 && !monte(); t += 40) await new Promise((f) => setTimeout(f, 40));
  await new Promise((f) => setTimeout(f, 250));
  return { monte: monte(), garde: Boolean(window.__servi?.isConnected), servie: window.__tete, apres: (${COMPTES})(document), erreurs: window.__erreurs };
})()`;
const HYDRATATION = /hydrat|React error #4(?:18|19|2[1-5])\b/i;

const dossier = path.resolve(process.argv[2] ?? "dist/public");
if (!fs.existsSync(path.join(dossier, "index.html"))) {
  console.error(`HYDRATATION_FAIL ${dossier} n'est pas un site construit`);
  process.exit(1);
}
const toutes = pagesHtml(dossier);
const pages = toutes.filter((p) => p !== "404.html");
const defauts = { erreur: [], redessine: [], tete: [] };
const { erreurs, pages: lues } = await controlerJs(dossier, pages, null, formeDuSite(dossier, toutes).domaine, {
  lecture: {
    espion: ESPION,
    releve: RELEVE,
    recevoir(p, v) {
      const u = adresse(p);
      const e = v.erreurs.find((x) => HYDRATATION.test(x));
      if (e) defauts.erreur.push(`${u} : ${e.slice(0, 110)}`);
      if (!v.monte || !v.garde) defauts.redessine.push(`${u} : ${v.monte ? "le HTML servi a ete jete puis redessine" : "React n'a pas demarre"}`);
      const ecarts = Object.keys(v.servie ?? {}).filter((k) => v.servie[k] !== v.apres[k]).map((k) => `${k} ${v.servie[k]} -> ${v.apres[k]}`);
      if (!v.servie || ecarts.length) defauts.tete.push(`${u} : ${ecarts.join(", ") || "tete illisible"}`);
    },
  },
});
const total = erreurs.length + Object.values(defauts).flat().length;
if (total > 0) {
  console.error(`HYDRATATION_FAIL ${lues} page(s) lue(s)`);
  for (const [nom, l] of [["erreur d'hydratation", defauts.erreur], ["HTML servi non garde", defauts.redessine], ["balises de tete changees", defauts.tete], ["page illisible", erreurs]]) {
    if (l.length) console.error(`  ${nom}, ${l.length} page(s)\n${l.slice(0, 3).map((x) => `    - ${x}`).join("\n")}`);
  }
  process.exit(1);
}
console.log(`HYDRATATION_OK ${lues} page(s) : 0 erreur, HTML servi garde, balises de tete conservees`);
