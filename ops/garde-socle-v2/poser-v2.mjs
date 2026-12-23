#!/usr/bin/env node
/**
 * Pose le socle batiment v2 sur un site qui a la v1.6.7.
 *
 *   node ops/garde-socle-v2/poser-v2.mjs <chemin du paquet du site> [--essai]
 *
 * Il decide de tout AVANT d'ecrire quoi que ce soit. Au moindre doute, il dit
 * lequel et s'arrete : aucun fichier n'est touche. Un doute, c'est :
 *   - un fichier du socle v1 qui manque ou qui a derive ;
 *   - un fichier du site deja a la place d'un fichier du socle v2 ;
 *   - un fichier a remplacer qui porte une modification non commitee.
 *
 * Il n'ecrase JAMAIS un fichier du site : menu.ts, pied.ts, formulaire.ts,
 * jetons.css et identite/ ne sont crees que s'ils manquent. Il ne modifie ni
 * package.json, ni Layout.tsx, ni index.css, ni deploy.yml : il liste ces
 * gestes a la fin. `--essai` montre le plan sans ecrire.
 */
import { execFileSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { empreinte, verifierLocalites } from "./verifier-v2.mjs";

const racine = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");
const socle = path.join(racine, "socle/batiment-v2");
const lire = (p) => fs.readFileSync(p, "utf8");
const args = process.argv.slice(2);
const essai = args.includes("--essai");
const cible = args.find((a) => !a.startsWith("--"));
if (!cible) {
  console.error("Usage : node ops/garde-socle-v2/poser-v2.mjs <chemin du paquet du site> [--essai]");
  process.exit(1);
}
const site = path.resolve(cible);
const ici = (p) => path.join(site, p);
const doutes = [];
if (!fs.existsSync(ici("package.json"))) doutes.push(`${site} ne ressemble pas a un paquet de site (package.json absent)`);
if (!fs.existsSync(ici("scripts/socle-manifeste.json"))) doutes.push("scripts/socle-manifeste.json absent : poser d'abord la v1.6.7 (ops/garde-socle/poser.mjs)");

const manifeste = JSON.parse(lire(path.join(socle, "MANIFESTE.json")));
const v1 = JSON.parse(lire(path.join(racine, "socle/batiment/MANIFESTE.json")));
/*
 * Versions connues, posees sans passer par cet outil : l'espace fine, la meme chez
 * six sites romands (ramonage : une ligne de moins) ; la premiere garde des
 * promesses, copiee a la main dans les sites.
 */
const AVANT_LE_SOCLE = {
  "scripts/garde-promesses-commune.mjs": ["887356881907b8593c92b332dc609ca1a372d5e56ca5f5241964f5f10fb18127"],
  "src/lib/fine.ts": ["3e61ee35c14a6c2c4e9a64a143d3c4b7100d543750f8d8b92aff1f794b03f58d", "ddf90f5984201eb172c3fb711f186ea7625213bdff53882cb300fc2bec0e31c2"],
  "src/lib/fine-jsx/jsx-runtime.ts": ["b6ed537908f3f39fa1f2fa6450c23170cd6f70e50420f3b2bff0a6ece0f16897"],
  "src/lib/fine-jsx/jsx-dev-runtime.ts": ["eceb9a6c9a4cc6992f2ad9c3d1e60400afe0f5924acd84d1188cd492d23795d2"],
};
const ecrire = [];
const garder = [];

if (doutes.length === 0) {
  const pose = JSON.parse(lire(ici("scripts/socle-manifeste.json")));
  const dejaV2 = pose.socle === "batiment-v2";
  const anciennes = new Map([...v1.fichiers, ...(dejaV2 ? pose.fichiers : [])].map((f) => [f.chemin, f.empreinte]));

  for (const f of manifeste.fichiers) {
    const place = ici(f.chemin);
    const source = lire(path.join(socle, f.source));
    const deLaV1 = f.source.startsWith("../batiment/") || f.source.endsWith("ops/garde-socle/verifier.mjs");
    if (!fs.existsSync(place)) {
      if (f.optionnel) continue;
      if (deLaV1) doutes.push(`${f.chemin} : fichier du socle v1.6.7 absent`);
      else ecrire.push([f.chemin, source, "nouveau"]);
      continue;
    }
    const la = empreinte(lire(place));
    if (la === f.empreinte) continue;
    if (deLaV1) doutes.push(`${f.chemin} : ne correspond pas a la v1.6.7`);
    else if (la === anciennes.get(f.chemin) || AVANT_LE_SOCLE[f.chemin]?.includes(la)) ecrire.push([f.chemin, source, dejaV2 ? "mis a jour" : "remplace celui de la v1.6.7"]);
    else doutes.push(`${f.chemin} : ce fichier existe et ne vient pas du socle, il n'est pas ecrase`);
  }

  const exemples = path.join(socle, "exemples");
  (function parcourir(d) {
    for (const e of fs.readdirSync(d, { withFileTypes: true })) {
      const p = path.join(d, e.name);
      if (e.isDirectory()) { parcourir(p); continue; }
      const chemin = path.relative(exemples, p).split(path.sep).join("/");
      if (fs.existsSync(ici(chemin))) garder.push(chemin);
      else ecrire.push([chemin, lire(p), "modele, a remplir"]);
    }
  })(exemples);

  const texteManifeste = `${JSON.stringify(manifeste, null, 2)}\n`;
  if (lire(ici("scripts/socle-manifeste.json")) !== texteManifeste) ecrire.push(["scripts/socle-manifeste.json", texteManifeste, "empreintes du socle v2"]);

  try {
    const sales = new Set(execFileSync("git", ["-C", site, "status", "--porcelain", "-z", "--untracked-files=no", "--", "."], { encoding: "utf8", stdio: ["ignore", "pipe", "ignore"] })
      .split("\0").filter(Boolean).map((l) => l.slice(3)));
    const prefixe = execFileSync("git", ["-C", site, "rev-parse", "--show-prefix"], { encoding: "utf8" }).trim();
    for (const [c] of ecrire) if (sales.has(prefixe + c)) doutes.push(`${c} : modification non commitee, la commiter d'abord`);
  } catch {
    doutes.push("le site n'est pas dans un depot git : rien ne permettrait de revenir en arriere");
  }
}

if (doutes.length > 0) {
  console.error(`POSER_V2_ARRET ${doutes.length} doute(s), aucun fichier ecrit :`);
  for (const d of doutes) console.error(`  - ${d}`);
  process.exit(1);
}

for (const [chemin, texte, motif] of ecrire) {
  if (!essai) {
    fs.mkdirSync(path.dirname(ici(chemin)), { recursive: true });
    fs.writeFileSync(ici(chemin), texte);
  }
  console.log(`  ${essai ? "ecrirait" : "ecrit"} ${chemin} (${motif})`);
}
for (const c of garder) console.log(`  garde ${c} (au site)`);

/* Les gestes a la main : seulement ceux qui restent a faire. */
const build = JSON.parse(lire(ici("package.json"))).scripts?.build ?? "";
const existe = (p) => fs.existsSync(ici(p));
const layout = ["src/components/layout/Layout.tsx", "src/components/Layout.tsx"].find(existe);
const index = existe("src/index.css") ? lire(ici("src/index.css")) : "";
const declares = (t) => new Set([...t.matchAll(/(--socle-[a-z-]+)\s*:/g)].map((m) => m[1]));
const duSite = declares(existe("src/styles/jetons.css") ? lire(ici("src/styles/jetons.css")) : "");
const jetonsManquants = [...declares(lire(path.join(socle, "exemples/src/styles/jetons.css")))].filter((v) => !essai || duSite.size > 0).filter((v) => !duSite.has(v));
const gestes = [
  [true, "remplir src/data/menu.ts, pied.ts, formulaire.ts, src/styles/jetons.css et src/components/identite/ (les modeles sont ceux d'un metier fictif)"],
  [!layout || !/<Pied\b/.test(lire(ici(layout))), `${layout ?? "le Layout du site"} : monter <Pied /> de "@/components/layout/Pied" a la place de l'ancien pied, et retirer la cale posee sous lui (le pied reserve la place de la barre du bas). Lien de rappel du site : <Pied rappel={<RappelLink />} /> ; en allemand, sans icone de telephone`],
  [/scroll-padding-top/.test(index), "src/index.css : retirer la regle `scroll-padding-top` de html, jetons.css la porte"],
  [true, "accueil : monter <Formulaire /> de \"@/components/socle/Formulaire\" a la place du formulaire actuel (une seule fois par page)"],
  [!existe("src/data/swiss-localities.ts") || verifierLocalites(lire(ici("src/data/swiss-localities.ts"))).length > 0, "src/data/swiss-localities.ts : prendre la liste corrigee, une localite et un code n'ont qu'un canton (refus 12)"],
  [true, "page contact : ne pas y toucher ; si elle monte le meme composant que l'accueil, garder ce composant dans le site"],
  [true, "liens du site : `import { Lien as Link } from \"@/components/socle/Lien\"` a la place du Link de wouter, dans src/pages et src/components"],
  [!/garde-socle-v2\.mjs(?!\s+--pages)/.test(build), "package.json, build : ajouter `node ./scripts/garde-socle-v2.mjs` juste apres `node ./scripts/garde-socle.mjs`"],
  [!/lastmod\.mjs/.test(build), "package.json, build : ajouter `node ./scripts/lastmod.mjs dist/public --verifier --sitemap` apres socle-liens.mjs ; avant cela, `--ecrire` une premiere fois et commiter scripts/lastmod.json"],
  [!/garde-socle-v2\.mjs\s+--pages/.test(build), "package.json, build : ajouter `node ./scripts/garde-socle-v2.mjs --pages dist/public` en toute fin"],
  [jetonsManquants.length > 0, `src/styles/jetons.css : ajouter ${jetonsManquants.join(", ")} (modele et contraste : socle/batiment-v2/exemples/src/styles/jetons.css)`],
  [!/garde-promesses-commune\.mjs\s+dist/.test(build), "package.json, build : ajouter `node ./scripts/garde-promesses-commune.mjs dist/public` apres le rendu des pages, une fois les textes relus (doc, § 14) ; --sans /villes/ pour une famille pas encore reecrite"],
  [!existe("scripts/redirections-declarees.json"), "si le serveur redirige des adresses du site : les ecrire dans scripts/redirections-declarees.json, { \"/ancienne\": \"/cible/\" }"],
  [!existe("scripts/redirections-declarees.json") || !/"fusions"/.test(lire(ici("scripts/redirections-declarees.json"))), "si des pages fusionnees restent servies jusqu'a leur 301 : la table \"fusions\" du meme fichier, { \"fusions\": { \"/ancienne/\": \"/arrivee/\" } }, sinon refus 3"],
  [existe("src/main.tsx") && /preloadRoute/.test(lire(ici("src/main.tsx"))) && !/pathname\.replace\(/.test(lire(ici("src/main.tsx"))) && !/slashFinal:\s*false/.test(existe("src/data/config.ts") ? lire(ici("src/data/config.ts")) : ""), "src/main.tsx : retirer le « / » final de l'adresse avant preloadRoute (refus 17 ; la ligne exacte : doc, § 13)"],
  [/\bcreateRoot\b/.test(existe("src/main.tsx") ? lire(ici("src/main.tsx")) : ""), "hydrateRoot, SEULEMENT si l'architecture le demande pour ce site : trois gestes ensemble dans main.tsx, entry-server.tsx et le composant de tete, puis `node ops/garde-socle-v2/controle-hydratation.mjs dist/public` (doc, § 13)"],
  [true, "si `garde-socle-v2.mjs` refuse une valeur changeante au premier rendu (refus 13) : une date d'article s'ecrit avec `timeZone: \"Europe/Zurich\"`, une annee se retire, le reste se remplit dans useEffect"],
  [true, "en DERNIER, juste avant la mise en ligne et apres le deplacement de l'etiquette v1 : `garde_socle_version: batiment-v2` dans le deploy.yml du site"],
].filter(([aFaire]) => aFaire);
console.log(`\n${essai ? "Essai : rien n'est ecrit. " : ""}${ecrire.length} fichier(s)${essai ? " a ecrire" : " ecrit(s)"}, ${garder.length} garde(s). Gestes a la main :`);
gestes.forEach(([, g], i) => console.log(`  ${i + 1}. ${g}`));
console.log("\nPuis, depuis le site : node scripts/garde-socle.mjs && node scripts/garde-socle-v2.mjs");
