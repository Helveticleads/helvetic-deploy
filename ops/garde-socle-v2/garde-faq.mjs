#!/usr/bin/env node
/**
 * GARDE DES REPONSES (demande du proprietaire du 23.12.2026).
 *
 * Une question affichee a sa reponse dans le HTML envoye, meme repliee : sinon un
 * moteur de recherche, ou un visiteur sans JavaScript, ne lit que la question. Et
 * chaque reponse des donnees structurees est ecrite dans la page.
 *
 *   node garde-faq.mjs <dist/public> [--json f]
 *
 * Elle marche seule, socle v2 ou non. Elle lit le HTML servi, sans navigateur :
 *   - un bouton de question (`aria-expanded`, ou un libelle qui finit par « ? ») dont
 *     le panneau manque ou est vide ;
 *   - un `<details>` sans rien sous son titre ;
 *   - une reponse balisee (`acceptedAnswer`) absente du texte de la page.
 * Le menu, l'en-tete et les formulaires ne sont pas des questions.
 *
 * Une consigne de danger (« ne montez pas », « sortez », 118, 144) se lit aussi sans
 * clic, dans le contenu de la page : jamais seulement dans une reponse repliee ni
 * dans les donnees structurees.
 */
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const ENTITES = { amp: "&", quot: '"', apos: "'", nbsp: " ", lt: "<", gt: ">", rsquo: "'", laquo: "«", raquo: "»", hellip: "...", auml: "ä", ouml: "ö", uuml: "ü", eacute: "é", egrave: "è", agrave: "à" };
const decoder = (t) => t.replace(/&(?:#x([0-9a-f]+)|#(\d+)|([a-z]+));/gi, (tout, x, n, nom) => (x ? String.fromCodePoint(parseInt(x, 16)) : n ? String.fromCodePoint(Number(n)) : ENTITES[nom.toLowerCase()] ?? tout));
const muet = (html) => html.replace(/<!--[\s\S]*?-->/g, "").replace(/<(script|style|svg|template|noscript)\b[\s\S]*?<\/\1>/gi, " ");
const texte = (html) => decoder(muet(html).replace(/<[^>]+>/g, " ")).replace(/\s+/g, " ").trim();
/** Lettres et chiffres seulement : ni balise, ni espace, ni apostrophe ne separent deux textes egaux. */
const cle = (html) => decoder(decoder(muet(html)).replace(/<\/?[a-z][^>]*>/gi, " ")).normalize("NFKC").toLowerCase().replace(/[^\p{L}\p{N}]+/gu, "");
const attribut = (balise, nom) => balise.match(new RegExp(`\\s${nom}="([^"]*)"`, "i"))?.[1];
/* Les consignes de danger. Un numero compte pres d'un mot d'appel : « 144 m2 » n'en est pas un. */
const APPEL = "(?:appel\\p{L}*|compos\\p{L}+|pompiers?|secours|ambulance|urgences?|dehors|feu|danger|Feuerwehr|wähl\\p{L}*|ruf\\p{L}*|anruf\\p{L}*|Notruf\\p{L}*|\\p{L}*notruf|Ambulanz|Sanität\\p{L}*|draussen|Brand|Gefahr)";
const mot = (source) => new RegExp(`(?<![\\p{L}\\p{N}])(?:${source})(?![\\p{L}\\p{N}])`, "iu");
const CONSIGNES_DE_DANGER = [
  ["118", mot(`${APPEL}(?:(?![\\p{L}\\p{N}]).{0,40}(?<![\\p{L}\\p{N}]))118|118(?:(?![\\p{L}\\p{N}]).{0,30}(?<![\\p{L}\\p{N}]))${APPEL}`)],
  ["144", mot(`${APPEL}(?:(?![\\p{L}\\p{N}]).{0,40}(?<![\\p{L}\\p{N}]))144|144(?:(?![\\p{L}\\p{N}]).{0,30}(?<![\\p{L}\\p{N}]))${APPEL}`)],
  ["ne pas monter", mot("ne (?:montez|grimpez) (?:pas|jamais|surtout pas)|ne pas (?:monter|grimper)|(?:steigen|klettern|gehen) Sie (?:nicht|nie|niemals|keinesfalls)(?: \\p{L}+)? (?:auf|aufs|hinauf)|nicht (?:selbst |selber )?aufs? (?:das |ein )?Dach")],
  ["sortir", mot("sortez(?! (?:les|la|le|vos|votre|une?|des) )|quittez (?:les lieux|la maison|le logement|le bâtiment|l'immeuble)|évacuez|verlassen Sie|alle hinaus|sofort hinaus|ins Freie")],
];
/** En dessous, un panneau n'a pas de reponse. */
const VIDE = 2;

/** Le contenu de l'element qui porte cet identifiant ; null s'il n'est pas dans la page. */
function contenuDe(html, id) {
  const debut = html.match(new RegExp(`<([a-z][a-z0-9]*)\\b[^>]*\\sid="${id.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}"[^>]*>`, "i"));
  if (!debut) return null;
  const de = debut.index + debut[0].length;
  const balises = new RegExp(`<(/?)${debut[1]}\\b[^>]*>`, "gi");
  balises.lastIndex = de;
  let profondeur = 1;
  for (let m = balises.exec(html); m; m = balises.exec(html)) {
    profondeur += m[1] ? -1 : 1;
    if (profondeur === 0) return html.slice(de, m.index);
  }
  return html.slice(de);
}

/** Les questions et reponses des donnees structurees. */
function balisees(html) {
  const out = [];
  const textes = [];
  let illisible = false;
  for (const m of html.matchAll(/<script\b[^>]*application\/ld\+json[^>]*>([\s\S]*?)<\/script>/gi)) {
    let lu;
    try { lu = JSON.parse(m[1]); } catch { illisible = true; continue; }
    (function parcourir(v) {
      if (typeof v === "string") return textes.push(texte(v));
      if (Array.isArray(v)) return v.forEach(parcourir);
      if (!v || typeof v !== "object") return undefined;
      if (v.acceptedAnswer) for (const r of [v.acceptedAnswer].flat()) out.push({ question: String(v.name ?? ""), reponse: String(r?.text ?? "") });
      return Object.values(v).forEach(parcourir);
    })(lu);
  }
  return { questions: out, textes, illisible };
}

/** Les defauts d'une page : [{ defaut, question }]. */
export function defautsDeFaq(html) {
  const corps = html.replace(/<head\b[\s\S]*?<\/head>/i, " ");
  const page = cle(corps);
  const { questions, textes, illisible } = balisees(html);
  const defauts = [];
  if (illisible) defauts.push({ defaut: "donnees structurees illisibles", question: "" });
  const reponses = new Map();
  for (const { question, reponse } of questions) {
    const r = cle(reponse);
    const presente = r.length > 0 && page.includes(r);
    reponses.set(cle(question), presente);
    if (r.length === 0) defauts.push({ defaut: "reponse balisee vide", question });
    else if (!presente) {
      const phrases = reponse.split(/(?<=[.!?])\s+/).map(cle).filter((x) => x.length > 10);
      const lues = phrases.filter((x) => page.includes(x)).length;
      defauts.push({ defaut: lues > 0 ? `reponse balisee differente du texte (${lues} phrase(s) sur ${phrases.length})` : "reponse balisee absente du texte", question });
    }
  }

  const contenu = muet(corps).replace(/<(header|nav|form)\b[\s\S]*?<\/\1>/gi, " ");
  const replies = [];
  const vues = new Set();
  const manque = (question) => {
    const k = cle(question);
    /* Sa reponse balisee est dans la page, ailleurs : elle est envoyee. */
    if (vues.has(k) || reponses.get(k)) return;
    vues.add(k);
    defauts.push({ defaut: "question sans sa reponse dans le HTML", question });
  };
  for (const m of contenu.matchAll(/<button\b[^>]*>([\s\S]*?)<\/button>/gi)) {
    const [balise] = m[0].match(/^<button\b[^>]*>/i);
    const question = texte(m[1]);
    if (question.length < 5 || /^(?:combobox|tab|switch|menuitem)$/.test(attribut(balise, "role") ?? "") || attribut(balise, "aria-haspopup")) continue;
    const ferme = attribut(balise, "aria-expanded") === "false";
    const accordeon = attribut(balise, "aria-expanded") !== undefined && /\sdata-(?:orientation|radix-collection-item)\b/i.test(balise);
    const id = attribut(balise, "aria-controls");
    const panneau = id ? contenuDe(contenu, id) : null;
    if (ferme && panneau) replies.push(panneau);
    if (!question.endsWith("?") && !reponses.has(cle(question)) && !accordeon) continue;
    if (id) {
      if (panneau === null || cle(panneau).length < VIDE) manque(question);
      continue;
    }
    /* Sans `aria-controls` : ce qui suit, jusqu'a la question ou au titre d'apres. */
    const suite = contenu.slice(m.index + m[0].length).split(/<(?:button|h[1-6]|details|section|footer)\b|<\/(?:section|main)>/i)[0];
    if (ferme) replies.push(suite);
    if (cle(suite).length < VIDE) manque(question);
  }
  for (const m of contenu.matchAll(/<details\b[^>]*>([\s\S]*?)<\/details>/gi)) {
    const [resume] = m[1].match(/<summary\b[\s\S]*?<\/summary>/i) ?? [""];
    if (cle(m[1].replace(resume, " ")).length < VIDE) manque(texte(resume));
    if (!/^<details\b[^>]*\sopen\b/i.test(m[0])) replies.push(m[1].slice(m[1].indexOf(resume) + resume.length));
  }

  /* Ce qui se lit sans clic : le contenu de la page, sans le pied ni les reponses repliees. */
  let visible = (contenu.match(/<main\b[\s\S]*<\/main>/i)?.[0] ?? contenu).replace(/<footer\b[\s\S]*?<\/footer>/gi, " ");
  for (const r of replies) if (r.trim()) visible = visible.replace(r, () => " ");
  const lu = texte(visible);
  const caches = [...replies.map((r) => ["une reponse repliee", texte(r)]), ...textes.map((x) => ["les donnees structurees", x])];
  for (const [consigne, motif] of CONSIGNES_DE_DANGER) {
    if (motif.test(lu)) continue;
    const c = caches.find(([, x]) => motif.test(x));
    if (c) defauts.push({ defaut: `consigne de danger « ${consigne} » seulement dans ${c[0]}`, question: c[1].slice(Math.max(0, c[1].search(motif) - 40)) });
  }
  return defauts;
}

/** Tout le dossier : un defaut par question, avec ses pages. */
export function controlerFaq(dossier) {
  const racine = path.resolve(dossier);
  const pages = fs.readdirSync(racine, { recursive: true }).map((f) => String(f).split(path.sep).join("/")).filter((f) => f.endsWith(".html")).sort();
  const vus = new Map();
  for (const p of pages) {
    const adresse = `/${p.replace(/(^|\/)index\.html$/, "$1")}`;
    for (const { defaut, question } of defautsDeFaq(fs.readFileSync(path.join(racine, p), "utf8"))) {
      const k = `${defaut}|${question}`;
      if (!vus.has(k)) vus.set(k, { defaut, question, pages: [] });
      vus.get(k).pages.push(adresse);
    }
  }
  const defauts = [...vus.values()].sort((a, b) => b.pages.length - a.pages.length);
  return { pages: pages.length, defauts, touchees: new Set(defauts.flatMap((d) => d.pages)).size };
}

export const direFaq = (d) => `${d.defaut}${d.question ? ` : « ${d.question.slice(0, 120)} »` : ""} [${d.pages.length} page(s), ${d.pages[0]}]`;

if (process.argv[1] && fs.realpathSync(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const args = process.argv.slice(2);
  const i = args.indexOf("--json");
  const json = i >= 0 ? args.splice(i, 2)[1] : null;
  if (args.length !== 1 || !fs.existsSync(args[0])) {
    console.error("usage : node garde-faq.mjs <dossier construit> [--json f]");
    process.exit(1);
  }
  const r = controlerFaq(args[0]);
  if (json) fs.writeFileSync(json, `${JSON.stringify(r, null, 1)}\n`);
  if (r.pages === 0 || r.defauts.length > 0) {
    console.error(r.pages === 0 ? "GARDE_FAQ_FAIL aucune page lue" : `GARDE_FAQ_FAIL ${r.defauts.length} question(s), ${r.touchees} page(s) sur ${r.pages} :`);
    for (const d of r.defauts.slice(0, 40)) console.error(`  - ${direFaq(d)}`);
    if (r.defauts.length > 40) console.error(`  (+${r.defauts.length - 40}, tout voir : --json)`);
    if (r.defauts.some((d) => /^consigne/.test(d.defaut))) console.error("Consigne de danger : l'ecrire aussi en haut de la page, sans clic. Odeur de gaz : CONSIGNES.gaz.");
    console.error("Rendre la reponse meme repliee : <details>, ou un panneau `hidden` avec son texte ; Radix : `forceMount`.");
    process.exit(1);
  }
  console.log(`GARDE_FAQ_OK ${r.pages} page(s) lues, chaque reponse est dans le HTML envoye`);
}
