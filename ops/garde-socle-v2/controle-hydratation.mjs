#!/usr/bin/env node
/**
 * CONTROLE DE L'HYDRATATION, pour un site qui passe a `hydrateRoot`
 * (docs/SOCLE-BATIMENT-V2.md, § 13). Il ne fait pas partie du build.
 *
 * Toutes les pages d'un dossier construit, trois fois : a l'horloge du jour ; un
 * an plus tard, le 15 janvier ; et dans le fuseau America/New_York. A chaque
 * fois :
 *   1. aucune erreur d'hydratation de React ;
 *   2. le HTML servi est garde : React ne l'a pas jete pour le redessiner ;
 *   3. apres affichage, les balises de tete du HTML servi sont la, chacune une
 *      seule fois : un titre, une description, une canonique, un jeu Open Graph.
 *
 *   node ops/garde-socle-v2/controle-hydratation.mjs <dist/public>
 *   --onglets <N>   onglets ouverts en meme temps, en tout (12)
 *
 * Le dossier est servi sur 127.0.0.1, sans image, police ni feuille de style ;
 * aucune requete ne sort de la machine, et `/api/` n'existe pas.
 */
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { adresse, controlerJs, formeDuSite, pagesHtml } from "./garde-liens.mjs";

const COMPTES = `(d) => {
  const n = (s) => d.querySelectorAll(s).length;
  const og = {}; d.querySelectorAll('meta[property^="og:"]').forEach((m) => { const p = m.getAttribute("property"); og[p] = (og[p] || 0) + 1; });
  return { titre: n("head > title"), description: n('meta[name="description"]'), canonique: n('link[rel="canonical"]'), hreflang: n('link[rel="alternate"][hreflang]'), jsonLd: n('script[type="application/ld+json"]'), openGraph: n('meta[property^="og:"]'), ogDouble: Object.keys(og).filter((p) => /^og:(?:title|description|url|type|site_name)$/.test(p) && og[p] > 1) };
}`;
/** Avance toutes les horloges de la page, sans toucher aux dates ecrites en clair. */
const AVANCE = (ms) => `(() => { const V = Date, d = ${ms}; const D = function (...a) { if (!new.target) return new V(V.now() + d).toString(); return a.length ? new V(...a) : new V(V.now() + d); }; D.prototype = V.prototype; D.now = () => V.now() + d; D.parse = V.parse; D.UTC = V.UTC; window.Date = D; })();`;
const ESPION = `(() => {
  window.__erreurs = [];
  addEventListener("error", (e) => window.__erreurs.push(String(e.message)));
  const c = console.error; console.error = (...a) => { window.__erreurs.push(a.map(String).join(" ")); c.apply(console, a); };
  /* « interactive » : le HTML est lu, aucun module n'a encore tourne. */
  document.addEventListener("readystatechange", () => { window.__servi = document.getElementById("root")?.querySelector("main, h1") ?? null; window.__tete = (${COMPTES})(document); }, { capture: true, once: true });
})()`;
const RELEVE = `(async () => {
  const pause = (ms) => new Promise((f) => setTimeout(f, ms));
  const racine = document.getElementById("root");
  const monte = () => racine && Object.keys(racine).some((k) => k.startsWith("__reactContainer"));
  for (let t = 0; t < 8000 && !monte(); t += 10) await pause(10);
  let bouge = performance.now();
  const o = new MutationObserver(() => { bouge = performance.now(); });
  o.observe(document, { subtree: true, childList: true, attributes: true, characterData: true });
  const debut = performance.now();
  do await pause(20); while (performance.now() - bouge < 80 && performance.now() - debut < 1500);
  o.disconnect();
  return { monte: monte(), garde: Boolean(window.__servi?.isConnected), servie: window.__tete, apres: (${COMPTES})(document), erreurs: window.__erreurs };
})()`;
const HYDRATATION = /hydrat|React error #4(?:18|19|2[1-5])\b/i;

export async function controlerHydratation(dossier, { onglets = 12, maintenant = Date.now() } = {}) {
  const toutes = pagesHtml(dossier);
  const pages = toutes.filter((p) => p !== "404.html");
  const { domaine } = formeDuSite(dossier, toutes);
  const an = new Date(maintenant).getUTCFullYear() + 1;
  const horloges = [
    { nom: "aujourd'hui" },
    { nom: `15.01.${an}`, avance: Date.UTC(an, 0, 15, 12) - maintenant },
    { nom: "America/New_York", fuseau: "America/New_York" },
  ];
  const defauts = [];
  let lues = 0;
  await Promise.all(horloges.map(async (h) => {
    const noter = (quoi, u, detail) => defauts.push({ quoi, horloge: h.nom, page: u, detail });
    const { erreurs, pages: n } = await controlerJs(dossier, pages, null, domaine, {
      onglets: Math.max(1, Math.round(onglets / horloges.length)),
      lecture: {
        fuseau: h.fuseau,
        espion: (h.avance ? AVANCE(h.avance) : "") + ESPION,
        releve: RELEVE,
        recevoir(p, v) {
          const u = adresse(p);
          const e = v.erreurs.find((x) => HYDRATATION.test(x));
          if (e) noter("erreur d'hydratation", u, e.slice(0, 90));
          if (!v.monte) noter("HTML servi non garde", u, "React n'a pas demarre");
          else if (!v.garde) noter("HTML servi non garde", u, "jete puis redessine");
          if (!v.servie) return noter("balises de tete changees", u, "tete illisible");
          const ecarts = Object.keys(v.servie).filter((k) => k !== "ogDouble" && v.servie[k] !== v.apres[k]).map((k) => `${k} ${v.servie[k]} -> ${v.apres[k]}`);
          if (ecarts.length) noter("balises de tete changees", u, ecarts.join(", "));
          const mal = [v.apres.titre !== 1 && `titre ${v.apres.titre}`, v.apres.description !== 1 && `description ${v.apres.description}`, v.apres.canonique > 1 && `canonique ${v.apres.canonique}`, ...v.apres.ogDouble.map((x) => `${x} en double`)].filter(Boolean);
          if (mal.length) noter("balises de tete pas uniques", u, mal.join(", "));
        },
      },
    });
    lues += n;
    for (const e of erreurs) noter("page illisible", e, "");
  }));
  return { defauts, pages: pages.length, lues };
}

if (process.argv[1] && fs.realpathSync(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const args = process.argv.slice(2);
  const i = args.indexOf("--onglets");
  const onglets = i >= 0 ? Number(args.splice(i, 2)[1]) : 12;
  const dossier = path.resolve(args[0] ?? "dist/public");
  if (!fs.existsSync(path.join(dossier, "index.html"))) {
    console.error(`HYDRATATION_FAIL ${dossier} n'est pas un site construit`);
    process.exit(1);
  }
  const { defauts, pages, lues } = await controlerHydratation(dossier, { onglets });
  if (defauts.length) {
    console.error(`HYDRATATION_FAIL ${pages} page(s), ${lues} lecture(s)`);
    const groupes = Map.groupBy(defauts, (d) => `${d.quoi}, ${d.horloge}`);
    for (const [nom, l] of [...groupes].sort()) console.error(`  ${nom} : ${l.length} page(s)\n${l.slice(0, 3).map((d) => `    - ${d.page} ${d.detail}`).join("\n")}`);
    process.exit(1);
  }
  console.log(`HYDRATATION_OK ${pages} page(s) a trois horloges : 0 erreur, HTML servi garde, balises de tete conservees et uniques`);
}
