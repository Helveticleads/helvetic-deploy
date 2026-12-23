#!/usr/bin/env node
/**
 * LASTMOD : la vraie date de derniere modification de chaque page.
 *
 * Aucun des sites n'en a. La date du build est fausse (tout changerait a chaque
 * mise en ligne) ; celle de git aussi (un fichier de donnees porte des dizaines
 * de pages, et la CI clone sans historique). Le site tient donc un registre
 * suivi par git, `scripts/lastmod.json` : pour chaque adresse, l'empreinte de
 * son contenu PROPRE, et une date.
 *
 * AUCUNE DATE INVENTEE. A la premiere ecriture, seuls les articles ont une date,
 * celle que leur page declare (`dateModified`, sinon `datePublished`). Les
 * autres n'en ont pas avant leur premiere vraie modification.
 *
 * Contenu propre : titre, description, et texte de <main>, moins
 *   - les formulaires et ce qui porte `data-bloc-commun` ;
 *   - les phrases reprises telles quelles par la moitie au moins des pages de la
 *     meme famille (cinq pages ou plus) : un appel final commun ne date personne.
 *
 *   node ./scripts/lastmod.mjs dist/public --ecrire             avant le commit
 *   node ./scripts/lastmod.mjs dist/public --ecrire --sans-dater /villes/
 *        le gabarit d'une famille a change, pas le fond : les empreintes sont
 *        refaites, les dates restent ; repetable
 *   node ./scripts/lastmod.mjs dist/public --verifier           dans le build
 *   node ./scripts/lastmod.mjs dist/public --sitemap            dans le build
 */
import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { adresse, pagesHtml } from "./garde-liens.mjs";

const lire = (p) => fs.readFileSync(p, "utf8");
const JOUR = /^\d{4}-\d{2}-\d{2}/;

/** Retire un element entier, ses enfants compris, a partir de sa balise ouvrante. */
function retirer(html, ouverture) {
  let h = html;
  for (let m = h.match(ouverture); m; m = h.match(ouverture)) {
    const nom = m[0].match(/^<([a-z0-9]+)/i)[1];
    const re = new RegExp(`<(/?)${nom}\\b[^>]*>`, "gi");
    re.lastIndex = m.index;
    let profondeur = 0;
    let fin = h.length;
    for (let b = re.exec(h); b; b = re.exec(h)) {
      profondeur += b[1] ? -1 : 1;
      if (profondeur === 0) { fin = re.lastIndex; break; }
    }
    h = `${h.slice(0, m.index)} ${h.slice(fin)}`;
  }
  return h;
}

const nettoyer = (t) => t.replace(/<[^>]+>/g, " ").replace(/&nbsp;|\u00a0|\u202f/g, " ").replace(/&#x27;|&#39;/g, "'").replace(/&quot;/g, '"').replace(/&amp;/g, "&").replace(/\s+/g, " ").trim();
const BLOC = /<\/?(?:p|div|li|ul|ol|h[1-6]|td|th|tr|table|section|article|figure|figcaption|dt|dd|dl|br|summary|details|blockquote|button|label|nav|aside)\b[^>]*>/gi;

/** Les morceaux de texte propres a une page, avant le retrait des phrases communes. */
export function morceaux(html) {
  let main = html.match(/<main\b[^>]*>([\s\S]*)<\/main>/i)?.[1] ?? "";
  main = main.replace(/<(script|style|noscript|template)\b[^>]*>[\s\S]*?<\/\1>/gi, " ");
  main = retirer(main, /<form\b[^>]*>/i);
  main = retirer(main, /<[a-z0-9]+\b[^>]*\s(?:data-bloc-commun|id="hero-form")[^>]*>/i);
  return [
    nettoyer(html.match(/<title[^>]*>([\s\S]*?)<\/title>/i)?.[1] ?? ""),
    nettoyer(html.match(/<meta\b[^>]*\bname="description"[^>]*>/i)?.[0].match(/\bcontent="([^"]*)"/)?.[1] ?? ""),
    ...main.replace(BLOC, "\n").split("\n").map(nettoyer).filter(Boolean),
  ];
}

const famille = (a) => a.split("/").filter(Boolean).slice(0, -1).join("/");
const indexable = (html) => !/<meta\b[^>]*\bname="robots"[^>]*noindex/i.test(html);

/** Adresse -> { empreinte, date de l'article ou null }, pour les pages indexables. */
export function releve(dossier) {
  const pages = pagesHtml(dossier)
    .filter((p) => p.endsWith("index.html"))
    .map((p) => ({ adresse: adresse(p), html: lire(path.join(dossier, p)) }))
    .filter((p) => /<main\b/i.test(p.html) && indexable(p.html))
    .map((p) => ({ ...p, morceaux: morceaux(p.html) }));
  const familles = new Map();
  for (const p of pages) familles.set(famille(p.adresse), [...(familles.get(famille(p.adresse)) ?? []), p]);
  const out = new Map();
  for (const liste of familles.values()) {
    const compte = new Map();
    for (const p of liste) for (const m of new Set(p.morceaux)) compte.set(m, (compte.get(m) ?? 0) + 1);
    for (const p of liste) {
      const propre = p.morceaux.filter((m) => liste.length < 5 || compte.get(m) < liste.length / 2);
      const article = /"@type"\s*:\s*"(?:Blog|News)?(?:Article|Posting)"/.test(p.html);
      const date = article ? (p.html.match(/"dateModified"\s*:\s*"([^"]+)"/)?.[1] ?? p.html.match(/"datePublished"\s*:\s*"([^"]+)"/)?.[1] ?? null) : null;
      out.set(p.adresse, { empreinte: crypto.createHash("sha256").update(propre.join("\n")).digest("hex").slice(0, 16), date: date && JOUR.test(date) ? date.slice(0, 10) : null });
    }
  }
  return out;
}

/** Le registre a jour, et ce qui a change. */
export function mettreAJour(registre, vus, { jour, sansDater = [] }) {
  const pages = {};
  const bilan = { nouvelles: 0, datees: [], refaites: 0, retirees: Object.keys(registre).filter((a) => !vus.has(a)).length };
  const premiere = Object.keys(registre).length === 0;
  for (const a of [...vus.keys()].sort()) {
    const { empreinte, date } = vus.get(a);
    const avant = registre[a];
    let d = avant?.date ?? null;
    if (!avant) {
      bilan.nouvelles += 1;
      /* Une page ajoutee plus tard est neuve aujourd'hui ; au premier releve, on ne sait pas. */
      d = date ?? (premiere ? null : jour);
    } else if (date && date !== avant.date) d = date;
    else if (avant.empreinte !== empreinte) {
      if (sansDater.some((f) => a.startsWith(f))) bilan.refaites += 1;
      else if (!date) { d = jour; bilan.datees.push(a); }
    }
    pages[a] = { empreinte, date: d };
  }
  return { pages, bilan };
}

export function perimees(registre, vus) {
  const out = [];
  for (const [a, { empreinte }] of vus) {
    if (!registre[a]) out.push(`${a} : absente du registre`);
    else if (registre[a].empreinte !== empreinte) out.push(`${a} : le contenu a change depuis l'empreinte enregistree`);
  }
  for (const a of Object.keys(registre)) if (!vus.has(a)) out.push(`${a} : au registre, mais plus dans le build`);
  return out;
}

/** Pose <lastmod> dans un plan de site ; rend le texte et le nombre de dates. */
export function poserDates(xml, registre) {
  let n = 0;
  const texte = xml.replace(/<url>([\s\S]*?)<\/url>/g, (tout, dedans) => {
    const loc = dedans.match(/<loc>\s*([^<\s]+)\s*<\/loc>/)?.[1];
    if (!loc) return tout;
    const c = new URL(loc).pathname;
    const date = (registre[c] ?? registre[c.endsWith("/") ? c.slice(0, -1) : `${c}/`])?.date;
    const sans = dedans.replace(/\s*<lastmod>[^<]*<\/lastmod>/g, "");
    if (!date) return `<url>${sans}</url>`;
    n += 1;
    return `<url>${sans.replace(/(\s*)(<loc>[^<]*<\/loc>)/, `$1$2$1<lastmod>${date}</lastmod>`)}</url>`;
  });
  return { texte, dates: n };
}

function principal() {
  const args = process.argv.slice(2);
  const dossier = path.resolve(args.find((a, i) => !a.startsWith("--") && args[i - 1] !== "--sans-dater") ?? "dist/public");
  const fRegistre = path.resolve("scripts/lastmod.json");
  const registre = fs.existsSync(fRegistre) ? JSON.parse(lire(fRegistre)) : null;
  const sortir = (m) => { console.error(`LASTMOD_FAIL ${m}`); process.exit(1); };
  if (!fs.existsSync(dossier)) sortir(`${dossier} introuvable : construire le site d'abord`);

  if (args.includes("--ecrire")) {
    const sansDater = args.flatMap((a, i) => (a === "--sans-dater" ? [args[i + 1]] : []));
    const jour = new Date().toLocaleDateString("sv-SE", { timeZone: "Europe/Zurich" });
    const { pages, bilan } = mettreAJour(registre ?? {}, releve(dossier), { jour, sansDater });
    fs.writeFileSync(fRegistre, `{\n${Object.entries(pages).map(([a, p]) => `  ${JSON.stringify(a)}: ${JSON.stringify(p)}`).join(",\n")}\n}\n`);
    console.log(`LASTMOD_ECRIT ${Object.keys(pages).length} page(s) : ${bilan.nouvelles} nouvelle(s), ${bilan.datees.length} datee(s) du ${jour}, ${bilan.refaites} empreinte(s) refaite(s) sans date, ${bilan.retirees} retiree(s)`);
    for (const a of bilan.datees.slice(0, 30)) console.log(`  ${a}`);
    if (bilan.datees.length > 30) console.log(`  (+${bilan.datees.length - 30})`);
    return;
  }
  if (!registre) sortir("scripts/lastmod.json absent : lancer d'abord --ecrire, puis commiter le registre");
  if (args.includes("--verifier")) {
    const l = perimees(registre, releve(dossier));
    if (l.length) sortir(`${l.length} empreinte(s) perimee(s) : relancer --ecrire, relire les dates, commiter\n${l.slice(0, 20).map((x) => `  - ${x}`).join("\n")}${l.length > 20 ? `\n  (+${l.length - 20})` : ""}`);
    console.log(`LASTMOD_OK ${Object.keys(registre).length} empreinte(s) a jour`);
  }
  if (args.includes("--sitemap")) {
    let dates = 0;
    for (const f of fs.readdirSync(dossier).filter((x) => /^sitemap.*\.xml$/i.test(x))) {
      const r = poserDates(lire(path.join(dossier, f)), registre);
      fs.writeFileSync(path.join(dossier, f), r.texte);
      dates += r.dates;
    }
    console.log(`LASTMOD_SITEMAP ${dates} date(s) posee(s)`);
  }
}

if (process.argv[1] && fs.realpathSync(process.argv[1]) === fileURLToPath(import.meta.url)) principal();
