#!/usr/bin/env node
/**
 * GARDE DE L'AFFICHAGE (demande du proprietaire, 23.12.2026) : la page affichee est
 * bien la page servie.
 *
 * Vecu en ligne le meme jour : le HTML servi etait juste, puis JavaScript
 * montrait les mentions legales a la place de la confidentialite, ou vidait
 * l'Impressum. Les gardes du HTML ne le voient pas. Celle-ci ouvre les pages dans
 * un Chrome sans interface, et compare a la page servie :
 *   - le titre de l'onglet et le titre de la page (h1), les memes ;
 *   - le texte principal, jamais vide ;
 * juste apres le chargement, puis cinq secondes plus tard.
 *
 * Pages lues : chaque page legale, avec et sans « / » final, puis en venant de
 * l'accueil par un clic ; une page de chaque famille pour le reste.
 *
 * Avis, sans arreter : le texte s'efface un instant puis revient.
 *
 *   node garde-affichage.mjs <dist/public>
 *   --strict        refuse aussi le texte qui s'efface un instant
 *   --json <f>      ecrit le detail
 *
 * Le dossier est servi sur 127.0.0.1 ; aucune requete ne sort de la machine, et
 * `/api/` n'existe pas.
 */
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { adresse, controlerJs, echantillon, pagesHtml } from "./garde-liens.mjs";

export const LEGALES = /^(?:mentions-legales|politique-[a-z-]+|confidentialite|conditions-[a-z-]+|cg[uv]|cookies|agb|impressum|datenschutz[a-z-]*|cookie-[a-z-]+|nutzungsbedingungen|rechtliches)(?:\/index)?\.html$/;
const ATTENTE = 5000;

const ENTITES = { amp: "&", quot: '"', apos: "'", nbsp: " ", lt: "<", gt: ">" };
const plat = (t) => t.replace(/<!--[\s\S]*?-->/g, "").replace(/<(script|style|noscript|svg)\b[\s\S]*?<\/\1>/gi, " ").replace(/<[^>]+>/g, " ")
  .replace(/&(?:#x([0-9a-f]+)|#(\d+)|([a-z]+));/gi, (tout, x, n, nom) => (x ? String.fromCodePoint(parseInt(x, 16)) : n ? String.fromCodePoint(Number(n)) : ENTITES[nom.toLowerCase()] ?? tout));
/* Les espaces ne comptent pas : ni les fines, ni celles que laissent les balises. */
const cle = (t) => t.replace(/[\s\u00a0\u202f\u00ad]+/g, "");

/** Ce que la page servie annonce. */
export function pageServie(html) {
  return {
    titre: cle(plat(html.match(/<title\b[^>]*>([\s\S]*?)<\/title>/i)?.[1] ?? "")),
    h1: cle(plat(html.match(/<h1\b[^>]*>([\s\S]*?)<\/h1>/i)?.[1] ?? "")),
    texte: cle(plat(html.match(/<main\b[\s\S]*<\/main>/i)?.[0] ?? "")).length,
  };
}

const ESPION = `(() => {
  window.__vide = []; let plein = 0, debut = null;
  const voir = () => {
    const m = document.querySelector("main"), n = m ? m.textContent.trim().length : 0, t = performance.now();
    plein = window.__plein = Math.max(plein, n);
    if (plein > 80 && n < plein * 0.2) debut ??= t; else if (debut !== null) { window.__vide.push(Math.round(t - debut)); debut = null; }
    requestAnimationFrame(voir);
  };
  /* « interactive » : le HTML est lu, aucun module n'a encore tourne. */
  document.addEventListener("readystatechange", () => { plein = window.__plein = document.querySelector("main")?.textContent.trim().length ?? 0; }, { capture: true, once: true });
  requestAnimationFrame(voir);
})()`;
const LIRE = `(() => { const q = (s) => document.querySelector(s); const m = q("main"); let texte = ""; if (m) { const c = m.cloneNode(true); c.querySelectorAll("script,style,noscript,svg").forEach((x) => x.remove()); texte = c.textContent; } return { titre: document.title, h1: q("h1")?.textContent ?? "", texte: texte.replace(/\\s+/g, "").length, adresse: location.pathname }; })()`;
const RELEVE = (clic) => `(async () => {
  const pause = (ms) => new Promise((f) => setTimeout(f, ms));
  const racine = document.getElementById("root");
  for (let t = 0; t < 8000 && !(racine && Object.keys(racine).some((k) => k.startsWith("__reactContainer"))); t += 20) await pause(20);
  await pause(${clic ? 600 : 300});
  ${clic ? `const cible = ${JSON.stringify(clic)};
  const lien = [...document.querySelectorAll("a[href]")].find((a) => a.origin === location.origin && a.pathname.replace(/(.)\\/+$/, "$1") === cible);
  if (!lien) return { sansLien: true };
  lien.click();
  for (let t = 0; t < 5000 && location.pathname.replace(/(.)\\/+$/, "$1") !== cible; t += 20) await pause(20);
  await pause(600);` : ""}
  /* Un effacement passager est un avis : la lecture attend que le texte revienne, trois secondes au plus. */
  for (let t = 0; t < 3000 && (document.querySelector("main")?.textContent.trim().length ?? 0) < (window.__plein ?? 0) * 0.2; t += 20) await pause(20);
  const debut = ${LIRE};
  await pause(${ATTENTE});
  return { debut, fin: ${LIRE}, vide: window.__vide };
})()`;

export async function controlerAffichage(dossier, { onglets = 6 } = {}) {
  const racine = path.resolve(dossier);
  const toutes = pagesHtml(racine).filter((p) => p !== "404.html");
  const legales = toutes.filter((p) => LEGALES.test(p));
  const autres = echantillon(toutes.filter((p) => !LEGALES.test(p)), 1);
  const servie = new Map([...legales, ...autres].map((p) => [p, pageServie(fs.readFileSync(path.join(racine, p), "utf8"))]));
  const sansBarre = (p) => adresse(p).replace(/(.)\/+$/, "$1").replace(/\.html$/, "");
  const visites = [
    ...legales.flatMap((p) => [
      { p, url: `${sansBarre(p)}/`, nom: "avec « / » final" },
      { p, url: sansBarre(p), nom: "sans « / » final" },
      { p, url: "/", clic: sansBarre(p), nom: "par un clic depuis l'accueil" },
    ]),
    ...autres.map((p) => ({ p, url: adresse(p), nom: "au chargement" })),
  ];
  const defauts = [];
  const avis = [];
  const { erreurs } = await controlerJs(racine, visites, null, "127.0.0.1", {
    onglets,
    lecture: {
      espion: ESPION,
      releve: (v) => RELEVE(v.clic),
      recevoir(v, r) {
        const ou = `${sansBarre(v.p)}, ${v.nom}`;
        if (r.sansLien) return avis.push(`${ou} : l'accueil n'a pas de lien vers cette page`);
        const attendu = servie.get(v.p);
        for (const [quand, x] of [["", r.debut], [" apres cinq secondes", r.fin]]) {
          const fautes = [];
          if (cle(x.titre) !== attendu.titre) fautes.push(`titre affiche « ${x.titre.trim().slice(0, 70)} », pas celui de la page servie`);
          if (attendu.h1 && cle(x.h1) !== attendu.h1) fautes.push(x.h1.trim() ? `la page montre « ${x.h1.trim().slice(0, 70)} »` : "le titre de la page a disparu");
          if (attendu.texte > 80 && x.texte < attendu.texte * 0.2) fautes.push(`texte principal vide : ${x.texte} caracteres sur ${attendu.texte}`);
          if (fautes.length) { defauts.push(`${ou}${quand} : ${fautes.join(" ; ")}`); break; }
        }
        const vide = Math.max(0, ...r.vide);
        if (vide > 0 && !v.clic) avis.push(`${ou} : le texte s'efface pendant ${vide} ms, puis revient (main.tsx : retirer le « / » final avant preloadRoute)`);
        return undefined;
      },
    },
  });
  for (const e of erreurs) defauts.push(`page illisible : ${e}`);
  return { defauts, avis, visites: visites.length, legales: legales.length };
}

if (process.argv[1] && fs.realpathSync(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const args = process.argv.slice(2);
  const i = args.indexOf("--json");
  const json = i >= 0 ? args.splice(i, 2)[1] : null;
  const strict = args.includes("--strict");
  const dossier = args.find((a) => !a.startsWith("--")) ?? "dist/public";
  try {
    if (!fs.existsSync(path.join(dossier, "index.html"))) throw new Error(`${dossier} n'est pas un site construit`);
    const r = await controlerAffichage(dossier);
    if (json) fs.writeFileSync(json, `${JSON.stringify(r, null, 1)}\n`);
    const refus = strict ? [...r.defauts, ...r.avis.filter((a) => /s'efface/.test(a))] : r.defauts;
    for (const a of r.avis) if (!refus.includes(a)) console.log(`avis : ${a}`);
    if (refus.length) {
      console.error(`GARDE_AFFICHAGE_FAIL ${refus.length} visite(s) sur ${r.visites} :\n${refus.map((x) => `  - ${x}`).join("\n")}`);
      process.exit(1);
    }
    console.log(`GARDE_AFFICHAGE_OK ${r.visites} visites, dont ${r.legales} page(s) legale(s) par trois chemins : la page affichee est la page servie`);
  } catch (e) {
    console.error(`GARDE_AFFICHAGE_FAIL ${e.message}`);
    process.exit(1);
  }
}
