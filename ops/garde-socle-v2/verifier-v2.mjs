#!/usr/bin/env node
/**
 * GARDE DU SOCLE BATIMENT V2.
 *
 * Elle s'ajoute a celle de la v1.6.7, qui reste lancee sur un site v2 (numero,
 * consentement, piege, 404, hreflang, politique de securite). Celle-ci tient le
 * menu, le pied, le formulaire et les liens.
 *
 * Dans le site, elle s'appelle `scripts/garde-socle-v2.mjs` :
 *   node ./scripts/garde-socle-v2.mjs                      en tete du build
 *   node ./scripts/garde-socle-v2.mjs --pages dist/public  en fin de build
 * Dans la CI, contre les vrais fichiers du socle :
 *   node ops/garde-socle-v2/verifier-v2.mjs <site> --reference socle/batiment-v2
 *
 * Options de --pages :
 *   --par-gabarit <N>   pages lues apres JavaScript, par famille (5)
 *   --sans-js           HTML servi seulement
 *   --redirections <f>  redirections declarees, repetable ; sinon, le fichier
 *                       `scripts/redirections-declarees.json` du site s'il existe
 * Pages fusionnees, servies sans lien jusqu'a leur 301 (refus 3) : la table
 * « fusions » de ce meme fichier du site.
 *
 * Les refus portent le numero du plan (docs/SOCLE-BATIMENT-V2.md, § 9).
 */
import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { adresse, controlerJs, controlerLiens, formeDuSite, juge, lireFusions, lireRedirections, pagesHtml } from "./garde-liens.mjs";
import { premierRendu } from "./garde-premier-rendu.mjs";
import { controlerFaq, direFaq } from "./garde-faq.mjs";
import { adressesFragiles } from "./garde-adresse.mjs";
import { controlerAffichage } from "./garde-affichage.mjs";

const lire = (p) => fs.readFileSync(p, "utf8");
export const LIMITES = { familles: 6, groupes: 6, liens: 8, titre: 70, description: [70, 170], contraste: 4.5 };

/*
 * Ce que le formulaire de chaque site envoie AUJOURD'HUI (releve sur `main` et
 * dans les corps enregistres, 23.12.2026). Meme ecriture que `signatureCles()`
 * de Formulaire.tsx. Un site s'ajoute ici apres releve de ses corps, jamais
 * pour faire passer un build.
 */
export const CLES_SITES = {
  "helvetique-assainissement.ch": "prenom-nom|installation,profil|absente|toujours|nettoyee|installation-et-libre|absent|brut",
  "helvetic-rohrreinigung.ch": "prenom-nom|installation,profil,adresse|absente|toujours|nettoyee|libre|absent|nettoye",
  "helvetique-vitrerie.ch": "un-champ|installation,profil|absente|absent|nettoyee|installation-et-libre|absent|nettoye",
  "helvetic-glaserei.ch": "un-champ|installation,profil,adresse|absente|absent|nettoyee|libre|absent|brut",
  "helvetique-ramonage.ch": "prenom-nom|installation,profil|absente|absent|nettoyee|libre|vide|brut",
  "helvetic-kaminfeger.ch": "prenom-nom|installation,profil,adresse|absente|absent|telle-quelle|libre|absent|brut",
  "helvetique-plomberie.ch": "un-champ|installation,profil|vide|absent|nettoyee|installation-et-libre|absent|nettoye",
  "helvetic-sanitaer.ch": "un-champ|installation,profil,adresse|absente|lien-de-rappel|telle-quelle|libre|absent|brut",
  "helvetique-isolation.ch": "prenom-nom|installation,profil|absente|absent|nettoyee|installation-et-libre|absent|nettoye",
  "helvetic-daemmung.ch": "prenom-nom|installation,profil,adresse|absente|absent|telle-quelle|libre|absent|brut",
  "helvetique-toiture.ch": "prenom-nom|installation,profil|absente|absent|nettoyee|installation-et-libre|absent|brut",
  "helvetic-dachdecker.ch": "prenom-nom|installation,profil,adresse|absente|absent|telle-quelle|libre|absent|nettoye",
};

/** Un autre site du parc. */
const PARC = /^(?:www\.)?(?:(?:helvetique|helvetic|helvetisch|swiss)-[a-z0-9-]+|(?:[a-z0-9-]+\.)?premiumhelveticleads)\.ch$/i;

/* ------------------------------------------------------------------ */
/* La source                                                            */
/* ------------------------------------------------------------------ */

const DEBUT = /\/\*\s*socle:libre:debut[^\n]*\*\/|^#\s*socle:libre:debut/;
const FIN = /\/\*\s*socle:libre:fin\s*\*\/|^#\s*socle:libre:fin/;

/** Meme normalisation que la garde v1 : zones libres et fins de ligne retirees. */
export function empreinte(texte) {
  const out = [];
  let libre = false;
  for (const l of texte.replace(/\r\n/g, "\n").split("\n")) {
    if (!libre && DEBUT.test(l)) { libre = true; out.push("<<socle:libre>>"); }
    else if (libre) { if (FIN.test(l)) libre = false; }
    else out.push(l.replace(/[ \t]+$/, ""));
  }
  while (out.length && out[out.length - 1] === "") out.pop();
  return crypto.createHash("sha256").update(out.join("\n"), "utf8").digest("hex");
}

const NOMS_CSS = "white|black|red|green|blue|yellow|orange|purple|pink|gray|grey|brown|navy|teal|gold|silver|maroon|olive|lime|aqua|cyan|magenta|beige|ivory";
const COULEURS = [
  /#(?:[0-9a-f]{8}|[0-9a-f]{6}|[0-9a-f]{3,4})(?![0-9a-z_-])/gi,
  /\b(?:rgba?|hsla?|hwb|lab|lch|oklab|oklch)\s*\(/gi,
  new RegExp(`:\\s*(?:${NOMS_CSS})\\s*(?=[;}])`, "gi"),
  /\b(?:bg|text|border|ring|fill|stroke|from|via|to|shadow|outline|decoration|accent)-(?:(?:slate|gray|zinc|neutral|stone|red|orange|amber|yellow|lime|green|emerald|teal|cyan|sky|blue|indigo|violet|purple|fuchsia|pink|rose)-\d{2,3}|white|black)\b/g,
];

/** Les couleurs ecrites en dur dans un fichier, commentaires retires. */
export function couleursEnDur(texte) {
  const code = texte.replace(/\/\*[\s\S]*?\*\//g, (m) => m.replace(/[^\n]/g, " ")).replace(/(^|\s)\/\/[^\n]*/g, "$1");
  return COULEURS.flatMap((r) => [...code.matchAll(r)].map((m) => ({ ligne: code.slice(0, m.index).split("\n").length, texte: m[0].trim() })));
}

/**
 * La liste des localites (src/data/swiss-localities.ts, au site) : un meme nom et
 * un meme code postal n'ont qu'un canton. Sinon le formulaire enverrait un canton
 * au hasard du choix.
 */
export function verifierLocalites(texte) {
  const cantons = new Map();
  for (const m of texte.matchAll(/\{\s*"?name"?\s*:\s*"((?:[^"\\]|\\.)*)"\s*,\s*"?npa"?\s*:\s*"(\d{4})"\s*,\s*"?cc"?\s*:\s*"([A-Z]{2})"/g)) {
    const cle = `${m[2]} ${m[1]}`;
    cantons.set(cle, (cantons.get(cle) ?? new Set()).add(m[3]));
  }
  if (cantons.size === 0) return ["12:src/data/swiss-localities.ts : aucune localite lue (name, npa, cc attendus dans cet ordre)"];
  const doubles = [...cantons].filter(([, c]) => c.size > 1);
  if (doubles.length === 0) return [];
  return [`12:src/data/swiss-localities.ts : ${doubles.length} localite(s) dans deux cantons pour le meme code postal : ${doubles.slice(0, 3).map(([l, c]) => `${l} (${[...c].join(", ")})`).join(" ; ")}${doubles.length > 3 ? " ..." : ""}`];
}

export function verifierSource({ site, reference }) {
  const defauts = [];
  const fManifeste = path.join(site, "scripts/socle-manifeste.json");
  if (!fs.existsSync(fManifeste)) return ["9:scripts/socle-manifeste.json absent : poser le socle avec poser-v2.mjs"];
  const manifeste = JSON.parse(lire(fManifeste));
  if (manifeste.socle !== "batiment-v2") return [`9:le manifeste du site est celui du socle « ${manifeste.socle} », pas « batiment-v2 »`];

  if (reference) {
    const vrai = JSON.parse(lire(path.join(reference, "MANIFESTE.json")));
    if (JSON.stringify(vrai) !== JSON.stringify(manifeste)) defauts.push(`9:le manifeste du site (version ${manifeste.version}) differe de celui de la reference (version ${vrai.version})`);
  }
  const liste = reference ? JSON.parse(lire(path.join(reference, "MANIFESTE.json"))).fichiers : manifeste.fichiers;
  let css = "";
  for (const f of liste) {
    const copie = path.join(site, f.chemin);
    if (!fs.existsSync(copie)) {
      if (!f.optionnel) defauts.push(`9:${f.chemin} manque dans ce site`);
      continue;
    }
    const texte = lire(copie);
    const attendue = reference ? empreinte(lire(path.join(reference, f.source))) : f.empreinte;
    if (empreinte(texte) !== attendue) defauts.push(`9:${f.chemin} ne correspond plus au socle : le reprendre par poser-v2.mjs`);
    if (f.source.startsWith("..")) continue; /* fichier de la v1 : tenu par sa propre garde */
    for (const c of couleursEnDur(texte)) defauts.push(`7:${f.chemin} ligne ${c.ligne} ecrit une couleur en dur : ${c.texte}`);
    if (f.chemin.endsWith(".css")) css += texte;
  }

  const fJetons = path.join(site, "src/styles/jetons.css");
  if (!fs.existsSync(fJetons)) defauts.push("7:src/styles/jetons.css manque : les couleurs du site y vivent");
  else {
    const jetons = lire(fJetons).replace(/\/\*[\s\S]*?\*\//g, "");
    const manquent = [...new Set([...css.matchAll(/var\((--socle-[a-z-]+)/g)].map((m) => m[1]))].filter((v) => !new RegExp(`${v}\\s*:\\s*[^;\\s]`).test(jetons));
    if (manquent.length) defauts.push(`7:src/styles/jetons.css ne declare pas ${manquent.join(", ")}`);
  }

  const fLocalites = path.join(site, "src/data/swiss-localities.ts");
  if (!fs.existsSync(fLocalites)) defauts.push("12:src/data/swiss-localities.ts manque : le champ de localite la lit");
  else defauts.push(...verifierLocalites(lire(fLocalites)));

  const build = JSON.parse(lire(path.join(site, "package.json"))).scripts?.build ?? "";
  const etapes = build.split("&&").map((s) => s.trim());
  const pages = etapes.findIndex((s) => /garde-socle-v2\.mjs\s+--pages\b/.test(s));
  const liens = etapes.findIndex((s) => /socle-liens\.mjs/.test(s));
  if (pages < 0) defauts.push("9:le build ne lance pas `node ./scripts/garde-socle-v2.mjs --pages dist/public`");
  else if (pages < liens) defauts.push("9:la garde v2 des pages tourne avant socle-liens.mjs : la placer apres");
  return defauts;
}

/* ------------------------------------------------------------------ */
/* Les pages construites                                                */
/* ------------------------------------------------------------------ */

const texteDe = (h) => h.replace(/<[^>]+>/g, " ").replace(/&nbsp;/g, " ").replace(/&#x27;|&#39;/g, "'").replace(/&amp;/g, "&").replace(/\s+/g, " ").trim();
const attribut = (balise, nom) => balise.match(new RegExp(`\\s${nom}="([^"]*)"`))?.[1] ?? null;
const morceau = (h, debut, fin) => {
  const i = h.search(debut);
  if (i < 0) return "";
  const j = h.indexOf(fin, i);
  return h.slice(i, j < 0 ? h.length : j + fin.length);
};
const NAV = /<nav\b[^>]*\bid="menu-site"/;
const PIED = /<footer\b[^>]*\bclass="s2-pied"/;
const liensDe = (h) => [...h.matchAll(/<a\b([^>]*)>([\s\S]*?)<\/a>/g)].map((m) => ({ href: attribut(m[1], "href") ?? "", titre: /\bs2-titre\b/.test(m[1]), dedans: m[2], libelle: texteDe(m[2]) }));

/** Le menu servi : familles, groupes, liens. */
export function lireMenu(html) {
  const nav = morceau(html, NAV, "</nav>");
  return nav.split(/(?=<li\b[^>]*\bclass="s2-famille")/).slice(1).map((f) => {
    const titre = liensDe(f).find((l) => l.titre);
    const groupes = f.split(/(?=<div\b[^>]*\bclass="s2-groupe[ "])/).slice(1).map((g) => ({ titre: texteDe(morceau(g, /<p\b/, "</p>")), liens: liensDe(morceau(g, /<ul\b/, "</ul>")) }));
    return { id: f.match(/\baria-controls="menu-([^"]+)"/)?.[1] ?? null, href: titre?.href ?? "", libelle: titre?.libelle ?? "?", groupes };
  });
}

/** Les symboles d'une planche d'icones du build. */
function symboles(dossier, adressePlanche, cache) {
  if (!cache.has(adressePlanche)) {
    const p = path.join(dossier, adressePlanche);
    cache.set(adressePlanche, fs.existsSync(p) ? new Set([...lire(p).matchAll(/<symbol\b[^>]*\bid="([^"]+)"/g)].map((m) => m[1])) : null);
  }
  return cache.get(adressePlanche);
}

const decoder = (s) => s
  .replace(/&#x([0-9a-f]+);/gi, (_, h) => String.fromCodePoint(parseInt(h, 16)))
  .replace(/&#(\d+);/g, (_, d) => String.fromCodePoint(Number(d)))
  .replace(/&nbsp;/g, " ").replace(/&quot;/g, '"').replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&amp;/g, "&").trim();

/**
 * Titre et description, tels que servis, en caracteres reels. Une page fermee
 * aux moteurs (noindex) n'est tenue qu'au maximum. La garde plus stricte d'un
 * site reste la sienne.
 */
export function verifierLongueurs(racine, pages = pagesHtml(racine)) {
  const defauts = [];
  for (const p of pages) {
    if (p === "404.html") continue;
    const tete = lire(path.join(racine, p)).split(/<\/head>/i)[0];
    const meta = (nom) => tete.match(new RegExp(`<meta\\b[^>]*\\bname="${nom}"[^>]*>`, "i"))?.[0].match(/\bcontent="([^"]*)"/i)?.[1] ?? "";
    const titre = [...decoder(tete.match(/<title[^>]*>([\s\S]*?)<\/title>/i)?.[1] ?? "")].length;
    const description = [...decoder(meta("description"))].length;
    const ferme = /noindex/i.test(meta("robots"));
    const min = ferme ? 0 : LIMITES.description[0];
    if (titre === 0 || titre > LIMITES.titre) defauts.push(`11:${adresse(p)} : titre de ${titre} caracteres, 1 a ${LIMITES.titre}`);
    if (description < min || description > LIMITES.description[1]) defauts.push(`11:${adresse(p)} : description de ${description} caracteres, ${min} a ${LIMITES.description[1]}`);
  }
  return defauts;
}

/* Texte sur fond. La premiere paire est un refus, les autres un avis. */
const PAIRES = [
  ["menu-actif", "panneau-fond"], ["texte", "fond"], ["texte-doux", "fond"], ["fine-texte", "fine-fond"], ["action-texte", "action"], ["action-texte", "action-survol"],
  ["panneau-texte", "panneau-fond"], ["texte-doux", "panneau-fond"], ["panneau-texte", "survol"], ["urgence-texte", "urgence-fond"], ["carte-texte", "carte-fond"],
  ["form-texte", "form-fond"], ["form-doux", "form-fond"], ["form-erreur", "form-fond"], ["bande-texte", "bande-fond"], ["pied-texte", "pied-fond"], ["pied-titre", "pied-fond"],
];

/** Le contraste des jetons, couleurs resolues par le navigateur dans la page construite. */
export async function contrastes(racine, domaine) {
  let lus = [];
  const releve = `(async () => {
    const cv = Object.assign(document.createElement("canvas"), { width: 1, height: 1 }).getContext("2d", { willReadFrequently: true });
    const e = document.body.appendChild(document.createElement("i"));
    const rvb = (v) => { e.style.color = ""; e.style.color = "var(--socle-" + v + ")"; cv.clearRect(0, 0, 1, 1); cv.fillStyle = getComputedStyle(e).color; cv.fillRect(0, 0, 1, 1); return [...cv.getImageData(0, 0, 1, 1).data]; };
    const lum = (c) => { const [r, g, b] = c.map((x) => { x /= 255; return x <= 0.03928 ? x / 12.92 : ((x + 0.055) / 1.055) ** 2.4; }); return 0.2126 * r + 0.7152 * g + 0.0722 * b; };
    return ${JSON.stringify(PAIRES)}.map(([t, f]) => { const a = rvb(t), b = rvb(f); const [h, l] = [lum(a), lum(b)].sort((x, y) => y - x); return a[3] < 255 || b[3] < 255 ? null : [t, f, (h + 0.05) / (l + 0.05)]; });
  })()`;
  const { erreurs } = await controlerJs(racine, ["index.html"], null, domaine, { lecture: { styles: true, espion: "0", releve, recevoir: (_, v) => { lus = v; } } });
  if (erreurs.length) throw new Error(`contraste illisible : ${erreurs[0]}`);
  return lus.filter((x) => x && x[2] < LIMITES.contraste).map(([t, f, c]) => ({ refus: t === "menu-actif", dit: `--socle-${t} sur --socle-${f} : contraste ${(Math.floor(c * 100) / 100).toFixed(2)}, ${LIMITES.contraste} au moins` }));
}

/**
 * L'espace devant « ? ! : ; » suit la langue de la page : insecable en francais,
 * aucune en allemand. Rend les morceaux fautifs du texte affiche.
 */
export function espacesFautives(html, langue) {
  const texte = (html.match(/<body\b[\s\S]*<\/body>/i)?.[0] ?? html)
    .replace(/<!--[\s\S]*?-->/g, "")
    .replace(/<(script|style|svg|code|pre|textarea|template)\b[\s\S]*?<\/\1>/gi, "\n")
    .replace(/<\/?(?:a|abbr|b|em|i|small|span|strong|u|mark|time)\b[^>]*>/gi, "")
    .replace(/<[^>]+>/g, "\n")
    .replace(/&(?:nbsp|#160|#xa0);/gi, "\u00a0").replace(/&(?:#8239|#x202f);/gi, "\u202f").replace(/&(?:#x27|#39|apos);/g, "'").replace(/&(?:quot|#34);/g, '"').replace(/&amp;/g, "&").replace(/&([a-z])(?:uml|acute|grave|circ|cedil);/gi, "$1").replace(/&#?[a-z0-9]+;/gi, "x");
  const motif = langue === "de" ? /[\p{L}\p{N})»"'%][ \u00a0\u202f\u2009]+[?!:;](?=\s|$)/gu : /[\p{L}\p{N})»"'%] *[?!:;](?=\s|$)/gu;
  return [...texte.matchAll(motif)].map((m) => texte.slice(Math.max(0, m.index - 24), m.index + m[0].length).split("\n").at(-1).trim());
}

/** La meme espace, ajoutee par une feuille de style (`content: attr(x) " : "`), sur un site allemand. */
export function espacesDuCss(css) {
  return [...css.matchAll(/(?<![-\w])content\s*:\s*((?:"(?:[^"\\]|\\.)*"|'(?:[^'\\]|\\.)*'|[^;{}"'])*)/g)]
    .map((m) => m[1].trim())
    .filter((v) => [...v.matchAll(/"((?:[^"\\]|\\.)*)"|'((?:[^'\\]|\\.)*)'/g)].some((s) => /[ \u00a0\u202f\u2009]+[?!:;]/.test((s[1] ?? s[2]).replace(/\\([0-9a-f]{1,6}) ?/gi, (_, x) => String.fromCodePoint(parseInt(x, 16))))));
}

/**
 * Les mots plus larges que leur bouton, dans le formulaire du socle, a 360 et
 * 390 px. La cesure automatique ne compte pas : tous les navigateurs ne l'ont pas
 * en allemand. Seuls comptent un trait d'union et une coupe prevue (U+00AD).
 */
export async function motsTropLarges(racine, domaine) {
  const vus = new Map();
  for (const largeur of [360, 390]) {
    let lus = [];
    const releve = `(async () => {
      await document.fonts.ready;
      const f = document.querySelector(".f2");
      if (!f) return [];
      const feuille = document.head.appendChild(document.createElement("style"));
      feuille.textContent = ".f2-etape{display:block!important}.f2 button,.f2 button *{hyphens:manual!important;overflow-wrap:normal!important;word-break:normal!important}";
      await document.fonts.ready;
      const out = [];
      for (const b of f.querySelectorAll("button")) {
        const s = getComputedStyle(b), droite = b.getBoundingClientRect().right - parseFloat(s.paddingRight) - parseFloat(s.borderRightWidth);
        const marche = document.createTreeWalker(b, NodeFilter.SHOW_TEXT);
        for (let t = marche.nextNode(); t; t = marche.nextNode()) for (const m of t.data.matchAll(/\\S+/g)) {
          const r = document.createRange(); r.setStart(t, m.index); r.setEnd(t, m.index + m[0].length);
          const de = Math.max(...[...r.getClientRects()].map((x) => x.right)) - droite;
          if (de > 0.5) out.push([m[0], Math.ceil(de)]);
        }
      }
      return out;
    })()`;
    const { erreurs } = await controlerJs(racine, ["index.html"], null, domaine, { lecture: { styles: "polices", espion: "0", releve, largeur, recevoir: (_, v) => { lus = v; } } });
    if (erreurs.length) throw new Error(`boutons illisibles a ${largeur} px : ${erreurs[0]}`);
    for (const [mot, de] of lus) if (!vus.has(mot)) vus.set(mot, `« ${mot} » depasse de ${de} px son bouton a ${largeur} px`);
  }
  return [...vus.values()];
}

/*
 * Les contours de swisstopo (cantons.svg), reconnus a leur trace et non a leur
 * nom : chez certains sites, « canton-berne » est un ecusson dessine a la main.
 */
const TRACES = new Set(`
  83e266e3 bbfcc814 01a17dcc 167e71c3 5479fae3 f3fd95ac c15c2d68 f3660fe9 ba52855f dc0868dd 90ceaf6f 2bd8a786 b4f396d2 e394f7ef
  3857e96f 80fb255d 901fd565 5eb85d20 ea3818b2 d3e320a8 97156f50 ceb818c9 900d2378 186734df e6ba4414 378db268 d5b7233c 37b181ce
`.trim().split(/\s+/));
export const traceDe = (d) => crypto.createHash("sha256").update((d.match(/-?\d+(?:\.\d+)?/g) ?? []).slice(0, 12).map((x) => Number(x).toFixed(1)).join(" ")).digest("hex").slice(0, 8);
export const MENTION = { fr: "Contours des cantons : © swisstopo", de: "Kantonsgrenzen: © swisstopo" };

/** La source des contours (accord du proprietaire, 23.12.2026) : due si une page les montre, absente sinon. */
export function verifierMention(racine, pages, langue) {
  const contour = (svg) => [...svg.matchAll(/\sd=["']([^"']+)["']/g)].some((m) => TRACES.has(traceDe(m[1])));
  const planches = new Map();
  const fichier = (adresse) => {
    const f = path.join(racine, adresse.split(/[?#]/)[0]);
    if (!planches.has(f)) {
      const t = f.startsWith(racine) && f.endsWith(".svg") && fs.existsSync(f) ? lire(f) : "";
      planches.set(f, { entier: contour(t), symboles: new Set([...t.matchAll(/<symbol\b[^>]*\bid=["']([^"']+)["'][\s\S]*?<\/symbol>/g)].filter((m) => contour(m[0])).map((m) => m[1])) });
    }
    return planches.get(f);
  };
  const plat = (h) => decoder(h.replace(/<!--[\s\S]*?-->/g, "").replace(/<(script|style)\b[\s\S]*?<\/\1>/gi, " ").replace(/<[^>]+>/g, " ")).replace(/&copy;/g, "©").replace(/[\s\u00a0\u202f]+/g, " ");
  let montre = null;
  let legale = null;
  for (const p of pages) {
    const h = lire(path.join(racine, p));
    if (/^(?:mentions-legales|impressum)(?:\/index)?\.html$/.test(p)) legale = { p, texte: plat(h.replace(/<(header|footer|nav)\b[\s\S]*?<\/\1>/gi, " ")) }; /* le menu et le pied ne comptent pas */
    if (montre) continue;
    const vu = [...h.matchAll(/<use\b[^>]*\bhref="([^"#]*)#([^"]+)"/g)].some((m) => m[1] && fichier(m[1]).symboles.has(m[2]))
      || [...h.matchAll(/<img\b[^>]*\bsrc="(\/[^"]+\.svg)[^"]*"/g)].some((m) => fichier(m[1]).entier)
      || contour(h);
    /* Une carte tracee autrement, que la page elle-meme dit tiree de swisstopo. */
    const dite = p !== legale?.p && /[ck]anton[^.]{0,40}©\s?swisstopo/i.test(plat(h));
    if (vu || dite) montre = p;
  }
  const mention = MENTION[langue];
  if (!mention) return [];
  const ecrite = Boolean(legale?.texte.includes(mention));
  if (montre && !ecrite) return [`16:${adresse(montre)} montre les contours des cantons : ecrire « ${mention} » dans ${legale ? adresse(legale.p) : `la page ${langue === "de" ? "Impressum" : "des mentions legales"}, absente du build`}`];
  if (!montre && ecrite) return [`16:${adresse(legale.p)} porte « ${mention} », et aucune page ne montre ces contours : la retirer`];
  return [];
}

/**
 * Les redirections qui menent a une adresse elle-meme redirigee ou fusionnee :
 * deux sauts pour le visiteur et pour Google. Un avis, avec la cible finale.
 * `table` : Map(ancienne -> cible), chemins sans « / » final.
 */
export function doublesSauts(table) {
  const out = [];
  for (const [de, vers] of table) {
    if (vers === de || !table.has(vers) || table.get(vers) === vers) continue;
    const vus = new Set([de]);
    let fin = vers;
    while (table.has(fin) && table.get(fin) !== fin && !vus.has(fin)) { vus.add(fin); fin = table.get(fin); }
    out.push(vus.has(fin) ? `double saut : ${de} mene a ${vers}, et la suite tourne en rond` : `double saut : ${de} mene a ${vers}, elle-meme redirigee ou fusionnee ; ecrire la cible finale ${fin}`);
  }
  return out;
}

export async function verifierPages(dossier, { redirections = [], fusionnees = new Map(), js = true, affichage = js, parGabarit = 5 } = {}) {
  const racine = path.resolve(dossier);
  const pages = pagesHtml(racine);
  const defauts = [];
  const { domaine, slash } = formeDuSite(racine, pages);
  if (!pages.includes("index.html")) return { defauts: ["5:index.html absent du build"], pages: 0 };
  const accueil = lire(path.join(racine, "index.html"));
  const menu = lireMenu(accueil);

  /* 1. Les limites. */
  if (menu.length > LIMITES.familles) defauts.push(`1:${menu.length} familles dans le menu, ${LIMITES.familles} au plus`);
  for (const f of menu) {
    if (f.groupes.length > LIMITES.groupes) defauts.push(`1:« ${f.libelle} » a ${f.groupes.length} groupes, ${LIMITES.groupes} au plus`);
    for (const g of f.groupes) if (g.liens.length > LIMITES.liens) defauts.push(`1:« ${f.libelle} », groupe « ${g.titre} » : ${g.liens.length} liens, ${LIMITES.liens} au plus`);
  }

  /* 4. Une icone par lien, qui existe ; pas deux fois le meme libelle. */
  const planches = new Map();
  for (const f of menu) {
    const vus = new Set();
    for (const l of f.groupes.flatMap((g) => g.liens)) {
      const use = l.dedans.match(/<use\b[^>]*\bhref="([^"#]*)#([^"]+)"/);
      if (!/<(?:svg|img)\b/.test(l.dedans)) defauts.push(`4:« ${f.libelle} », « ${l.libelle} » n'a pas d'icone`);
      else if (use && !symboles(racine, use[1], planches)?.has(use[2])) defauts.push(`4:« ${f.libelle} », « ${l.libelle} » : l'icone ${use[2]} n'est pas dans ${use[1] || "la page"}`);
      if (vus.has(l.libelle)) defauts.push(`4:« ${f.libelle} » a deux fois le libelle « ${l.libelle} »`);
      vus.add(l.libelle);
    }
  }

  /* 5. Le menu, une fois, le meme, sur chaque page qui a un en-tete ; le pied aussi. */
  const suite = (h) => liensDe(morceau(h, NAV, "</nav>")).map((l) => l.href).filter((h2) => !h2.startsWith("tel:"));
  const attendu = suite(accueil);
  if (attendu.length === 0) defauts.push("5:l'accueil ne sert aucun lien de menu (nav#menu-site)");
  const doubles = [...new Set(attendu.filter((h, i) => attendu.indexOf(h) !== i))];
  if (doubles.length) defauts.push(`5:lien(s) deux fois dans le menu : ${doubles.join(" ")}`);
  const ecarts = { nav: [], liens: [], pied: [] };
  for (const p of pages) {
    const h = lire(path.join(racine, p));
    if (!/<header\b/.test(h)) continue;
    if ((h.match(new RegExp(NAV.source, "g")) ?? []).length !== 1) ecarts.nav.push(p);
    else if (suite(h).join(" ") !== attendu.join(" ")) ecarts.liens.push(p);
    if ((h.match(new RegExp(PIED.source, "g")) ?? []).length !== 1) ecarts.pied.push(p);
  }
  const dire = (l) => `${l.length} page(s) : ${l.slice(0, 3).join(" ")}${l.length > 3 ? " ..." : ""}`;
  if (ecarts.nav.length) defauts.push(`5:le menu n'est pas une fois et une seule dans le HTML servi, ${dire(ecarts.nav)}`);
  if (ecarts.liens.length) defauts.push(`5:les liens du menu different de ceux de l'accueil, ${dire(ecarts.liens)}`);
  if (ecarts.pied.length) defauts.push(`5:le pied du socle n'est pas une fois et une seule, ${dire(ecarts.pied)}`);

  /* 2 et 6. Les liens du menu et du pied. */
  const pied = liensDe(morceau(accueil, PIED, "</footer>")).map((l) => l.href);
  const chemin = (h) => { try { return new URL(h, `https://${domaine}`).pathname.replace(/(.)\/+$/, "$1"); } catch { return h; } };
  const fusions = new Map([...fusionnees].map(([de, vers]) => [chemin(de), chemin(vers)]));
  const jugement = juge(racine, { domaine, slash, redirections, fusions });
  for (const [nom, liste] of [["menu", attendu], ["pied", pied]]) {
    for (const href of new Set(liste)) {
      const d = jugement(href, "/");
      if (d && d.type !== "fusionnee") defauts.push(`2:le ${nom} mene a ${d.cible} : ${d.type === "absent" ? "aucune page dans le build" : "l'adresse redirige"}`);
      const hote = /^https?:\/\//.test(href) ? new URL(href).hostname : null;
      if (hote && hote.replace(/^www\./, "") !== domaine && PARC.test(hote)) defauts.push(`6:le ${nom} mene a un autre site du parc : ${hote}`);
    }
  }

  /* 3. Chaque page d'une rubrique est dans le menu ou dans sa rubrique. Les
     zones et les guides ont trop de pages : leur page de rubrique suffit. Une
     page fusionnee n'y est pas non plus, mais sa ligne de la liste est tenue. */
  const sansHtml = (c) => c.replace(/\.html$/, "");
  const auMenu = new Set(attendu.map(chemin));
  for (const f of menu) {
    if (["zones", "guides"].includes(f.id)) continue;
    const base = chemin(f.href);
    const filles = pages.map((p) => chemin(adresse(p))).filter((c) => c.startsWith(`${base}/`) && c.slice(base.length + 1).indexOf("/") < 0);
    const rubrique = path.join(racine, base, "index.html");
    const liees = new Set(fs.existsSync(rubrique) ? liensDe(lire(rubrique)).map((l) => chemin(l.href)) : []);
    for (const c of filles) if (!auMenu.has(c) && !liees.has(c) && !fusions.has(sansHtml(c))) defauts.push(`3:${c} n'est ni dans le menu ni dans sa rubrique ${base}`);
  }
  const interne = (h) => { try { return new URL(h, `https://${domaine}`).hostname.replace(/^www\./, "") === domaine; } catch { return false; } };
  const sauts = redirections.flatMap((r) => [...r.exactes]).filter(([, vers]) => interne(vers)).map(([de, vers]) => [chemin(de), chemin(vers)]);
  const avis = doublesSauts(new Map([...sauts, ...fusions]));
  if (fusions.size > 0) {
    const servies = new Set(pages.map((p) => sansHtml(chemin(adresse(p)))));
    const plan = fs.readdirSync(racine, { recursive: true }).filter((f) => f.endsWith(".xml"))
      .flatMap((f) => [...lire(path.join(racine, f)).matchAll(/<loc>\s*([^<\s]+)\s*<\/loc>/g)].map((m) => chemin(m[1])));
    const auPlan = new Set(plan);
    if (plan.length === 0) avis.push("aucun plan du site dans le build : les pages fusionnees n'y ont pas ete cherchees");
    for (const [de, vers] of fusions) {
      const dit = (quoi) => defauts.push(`3:page fusionnee ${de} : ${quoi}`);
      if (!servies.has(de)) dit("elle n'est plus dans le build, la retirer de la liste");
      if (fusions.has(vers)) dit(`son arrivee ${vers} est elle-meme fusionnee`);
      else if (!servies.has(vers)) dit(`son arrivee ${vers} n'est pas dans le build`);
      if (auPlan.has(de)) dit("elle est encore dans le plan du site");
    }
  }

  /* 8. Le formulaire, entier dans le HTML servi, avec les cles du site. */
  const debut = accueil.search(/<div\b[^>]*\bdata-cles="/);
  if (debut < 0) defauts.push("8:le formulaire du socle n'est pas dans le HTML servi de l'accueil");
  else {
    const form = morceau(accueil.slice(debut), /<div\b/, "</form>");
    const cles = attribut(` ${form.slice(0, form.indexOf(">"))}`, "data-cles");
    const attendues = CLES_SITES[domaine];
    if (!attendues) defauts.push(`8:${domaine} n'est pas dans la table CLES_SITES : relever d'abord les corps que son formulaire envoie`);
    else if (cles !== attendues) defauts.push(`8:les cles du formulaire sortent de la liste du site\n      attendu : ${attendues}\n      trouve  : ${cles}`);
    const etapes = (form.match(/<fieldset\b/g) ?? []).length;
    const choix = (form.match(/<button\b[^>]*\bvalue="/g) ?? []).length;
    if (etapes < 3 || choix < 2 || !/<input\b[^>]*type="tel"/.test(form)) defauts.push(`8:le formulaire servi est incomplet (${etapes} etape(s), ${choix} choix)`);
    if (!/<noscript>[\s\S]*?f2-sans-js/.test(form)) defauts.push("8:la phrase « activez JavaScript » manque dans le formulaire servi");
    const envoyer = form.match(/<button\b[^>]*\btype="submit"[^>]*>/)?.[0] ?? "";
    if (!/\sdisabled/.test(envoyer)) defauts.push("8:le bouton d'envoi est actif dans le HTML servi : sans JavaScript, il enverrait les coordonnees dans l'adresse");
  }

  /* 10. Tous les liens internes, dans le HTML puis apres le JavaScript. */
  defauts.push(...verifierLongueurs(racine, pages));

  /* 14. L'espace devant « ? ! : ; », selon la langue. */
  const fautives = new Map();
  let langueSite = null;
  for (const p of pages) {
    const h = lire(path.join(racine, p));
    const langue = h.match(/<html\b[^>]*\blang="(fr|de)/i)?.[1].toLowerCase();
    if (p === "index.html") langueSite = langue;
    if (langue) for (const x of espacesFautives(h, langue)) fautives.set(x, [...(fautives.get(x) ?? []), adresse(p)]);
  }
  for (const [x, ou] of [...fautives].slice(0, 20)) defauts.push(`14:« ${x} » : ${langueSite === "de" ? "aucune espace devant ce signe en allemand" : "une espace insecable devant ce signe en francais"}, ${ou.length} fois, ${ou[0]}`);
  if (fautives.size > 20) defauts.push(`14:(+${fautives.size - 20} autres morceaux)`);
  if (langueSite === "de") for (const f of fs.readdirSync(racine, { recursive: true }).filter((x) => x.endsWith(".css"))) for (const v of new Set(espacesDuCss(lire(path.join(racine, f))))) defauts.push(`14:${f.split(path.sep).join("/")} : content ${v} ajoute une espace devant ce signe`);

  /* 15. Aucun mot plus large que son bouton, au telephone. */
  if (js) for (const x of await motsTropLarges(racine, domaine)) defauts.push(`15:${x} : ecrire la coupe prevue dans formulaire.ts, « Doppel\\u00ADverglasung »`);

  /* 18. La page affichee est la page servie. */
  if (affichage) {
    const a = await controlerAffichage(racine);
    defauts.push(...a.defauts.map((x) => `18:${x}`));
    avis.push(...a.avis);
  }

  /* 20 et 21. Chaque reponse est dans le HTML envoye ; une consigne de danger se lit sans clic. */
  for (const d of controlerFaq(racine).defauts) defauts.push(`${/^consigne/.test(d.defaut) ? 21 : 20}:${direFaq(d)}`);

  /* 19. Une seule entree active dans le menu, et la meme pour les pages voisines. */
  const voisines = new Map();
  for (const p of pages) {
    const [nav] = lire(path.join(racine, p)).match(/<nav\b[^>]*\bid="menu-site"[\s\S]*?<\/nav>/) ?? [];
    if (!nav) continue;
    const actives = (nav.match(/<li\b[^>]*\sdata-actif\b/g) ?? []).length;
    const courantes = (nav.match(/<a\b[^>]*\saria-current=/g) ?? []).length;
    if (actives > 1) defauts.push(`19:${adresse(p)} : ${actives} familles actives dans le menu, une au plus`);
    if (courantes > 1) defauts.push(`19:${adresse(p)} : ${courantes} liens annonces « page actuelle » dans le menu, un au plus`);
    const [debut, suite] = adresse(p).split("/").filter(Boolean);
    if (!suite) continue;
    const v = voisines.get(debut) ?? { familles: new Set(), sans: [] };
    voisines.set(debut, v);
    for (const f of nav.split(/(?=<li\b[^>]*\bclass="s2-famille")/)) if (/^<li\b[^>]*\sdata-actif\b/.test(f)) v.familles.add(decoder((f.match(/<a\b[^>]*>([\s\S]*?)<\/a>/)?.[1] ?? "").replace(/<span[^>]*aria-hidden[\s\S]*?<\/span>/g, "").replace(/<[^>]+>/g, " ")).replace(/\s+/g, " ").trim());
    if (actives === 0) v.sans.push(adresse(p));
  }
  /* Une ville citee dans le menu souligne sa famille, sa voisine non : la famille ne declare pas ce debut. */
  for (const [debut, { familles, sans }] of voisines) {
    if (familles.size === 1 && sans.length > 0) defauts.push(`19:${sans[0]}${sans.length > 1 ? ` et ${sans.length - 1} autre(s)` : ""} : aucune famille active, alors que « ${[...familles][0]} » l'est sur d'autres pages /${debut}/ : ajouter debuts: ["/${debut}"] a cette famille dans menu.ts`);
  }

  /* 16. La source des contours des cantons. */
  defauts.push(...verifierMention(racine, pages, langueSite));

  const bilan = await controlerLiens(racine, { redirections, fusions, strict: true, js, parGabarit });
  for (const d of bilan.defauts) defauts.push(/^liens:fusionnee /.test(d) ? `3:lien vers la page ${d.slice(6)}` : `10:${d.replace(/^liens:/, "")}`);
  if (js) for (const c of await contrastes(racine, domaine)) c.refus ? defauts.push(`7:${c.dit}`) : avis.push(c.dit);
  return { defauts, avis, pages: pages.length, liens: bilan.liens, apres: bilan.apres };
}

/* ------------------------------------------------------------------ */

async function principal() {
  const args = process.argv.slice(2);
  const o = { site: ".", reference: null, pages: null, parGabarit: 5, js: true, redirections: [] };
  for (let i = 0; i < args.length; i += 1) {
    if (args[i] === "--reference") o.reference = args[(i += 1)];
    else if (args[i] === "--pages") o.pages = args[(i += 1)];
    else if (args[i] === "--par-gabarit") o.parGabarit = Number(args[(i += 1)]);
    else if (args[i] === "--redirections") o.redirections.push(lireRedirections(args[(i += 1)]));
    else if (args[i] === "--sans-js") o.js = false;
    else if (!args[i].startsWith("--")) o.site = args[i];
  }
  const site = path.resolve(o.site);
  const declarees = path.join(site, "scripts/redirections-declarees.json");
  if (o.redirections.length === 0 && fs.existsSync(declarees)) o.redirections.push(lireRedirections(declarees));
  if (fs.existsSync(declarees)) o.fusionnees = lireFusions(declarees);

  const r = o.pages ? await verifierPages(path.resolve(site, o.pages), o) : { defauts: verifierSource({ site, reference: o.reference }) };
  if (!o.pages) {
    try {
      for (const x of premierRendu(site).fautes) r.defauts.push(`13:${x}`);
    } catch (e) {
      r.defauts.push(`13:${e.message}`);
    }
    try {
      for (const x of adressesFragiles(site).fautes) r.defauts.push(`17:${x} : retirer d'abord le « / » final de l'adresse`);
    } catch (e) {
      r.defauts.push(`17:${e.message}`);
    }
  }
  for (const a of r.avis ?? []) console.log(`avis : ${a}`);
  const nom = o.pages ? "GARDE_SOCLE_V2_PAGES" : "GARDE_SOCLE_V2";
  if (r.defauts.length > 0) {
    console.error(`${nom}_FAIL ${r.defauts.length} defaut(s) :`);
    for (const d of r.defauts.slice(0, 80)) console.error(`  - refus ${d}`);
    if (r.defauts.length > 80) console.error(`  (+${r.defauts.length - 80})`);
    console.error("\nChaque refus : docs/SOCLE-BATIMENT-V2.md, § 9, du depot helvetic-deploy.");
    process.exit(1);
  }
  console.log(o.pages
    ? `${nom}_OK ${r.pages} page(s), ${r.liens} liens dans le HTML${r.apres ? `, ${r.apres.liens} apres JavaScript sur ${r.apres.pages} page(s)` : ""}, 0 lien absent, 0 redirection${o.fusionnees?.size ? `, ${o.fusionnees.size} page(s) fusionnee(s) sans aucun lien` : ""}`
    : `${nom}_OK fichiers conformes${o.reference ? " a la reference" : ""}, aucune couleur en dur, jetons complets, rien de changeant au premier rendu`);
}

if (process.argv[1] && fs.realpathSync(process.argv[1]) === fileURLToPath(import.meta.url)) {
  principal().catch((e) => {
    console.error(`GARDE_SOCLE_V2_FAIL ${e.message}`);
    process.exit(1);
  });
}
