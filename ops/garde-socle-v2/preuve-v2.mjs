#!/usr/bin/env node
/**
 * PREUVES du socle v2 : pour chaque refus, un exemple vert et un exemple rouge.
 *
 * Un petit site construit est fabrique dans un dossier temporaire. Il passe ;
 * puis, defaut par defaut, une seule chose y change, et la garde doit la nommer.
 * Meme methode pour la garde des liens, `lastmod.mjs` et `poser-v2.mjs`.
 *
 *   node ops/garde-socle-v2/preuve-v2.mjs            (Chrome ou Chromium requis)
 *   node ops/garde-socle-v2/preuve-v2.mjs --sans-js
 */
import { execFileSync, spawnSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { registerHooks } from "node:module";
import { fileURLToPath, pathToFileURL } from "node:url";
import { controlerLiens, lireFusions, lireRedirections } from "./garde-liens.mjs";
import { controlerHydratation } from "./controle-hydratation.mjs";
import { chargerTypescript, premierRendu } from "./garde-premier-rendu.mjs";
import { mettreAJour, perimees, poserDates, releve } from "./lastmod.mjs";
import { CLES_SITES, couleursEnDur, verifierLocalites, verifierPages, verifierSource } from "./verifier-v2.mjs";

const ici = path.dirname(fileURLToPath(import.meta.url));
const racine = path.resolve(ici, "../..");
const avecJs = !process.argv.includes("--sans-js");
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "preuve-v2-"));
const D = "helvetique-vitrerie.ch";
let rates = 0;
const dire = (ok, nom, detail = "") => {
  if (!ok) rates += 1;
  console.log(`${ok ? "OK  " : "RATE"} ${nom}${detail ? ` : ${detail.split("\n")[0].slice(0, 150)}` : ""}`);
};
const vert = (nom, defauts) => dire(defauts.length === 0, `vert  ${nom}`, defauts[0]);
const rouge = (nom, defauts, motif) => dire(defauts.some((d) => motif.test(d)), `rouge ${nom}`, defauts.find((d) => motif.test(d)) ?? `attendu ${motif}, recu ${defauts[0] ?? "aucun refus"}`);

/* ------------------------------------------------------------------ */
/* Un site construit, en tout petit                                     */
/* ------------------------------------------------------------------ */

const lien = (href, libelle, icone = "a") => ({ href, libelle, icone });
const MODELE = () => ({
  familles: [
    { id: "services", href: "/services/", libelle: "Services", groupes: [[lien("/services/un/", "Un"), lien("/services/deux/", "Deux")]] },
    { id: "zones", href: "/villes/", libelle: "Zones", groupes: [[lien("/villes/lausanne/", "Lausanne")]] },
    { id: null, href: "/tarifs/", libelle: "Tarifs", groupes: [] },
  ],
  pied: ["/faq/", "/contact/"],
  pages: ["", "services", "services/un", "services/deux", "services/trois", "villes", "villes/lausanne", "tarifs", "faq", "contact"],
  menuActif: "#444", titres: {}, descriptions: {}, ferme: null,
  corps: { services: '<a href="/services/trois/">Trois</a>' },
  cles: CLES_SITES[D],
  formulaire: true, noscript: true, disabled: " disabled=\"\"", nav: 1, script: "",
});

function construire(m) {
  const dossier = fs.mkdtempSync(path.join(tmp, "site-"));
  const a = (l) => `<li><a href="${l.href}">${l.icone ? `<svg aria-hidden="true"><use href="/assets/icones.svg#${l.icone}"></use></svg>` : ""}${l.libelle}</a></li>`;
  const nav = `<nav id="menu-site" class="s2-nav"><ul class="s2-familles">${m.familles.map((f) => `<li class="s2-famille"><div class="s2-tete"><a href="${f.href}" class="s2-titre">${f.libelle}</a>${f.groupes.length ? `<button aria-expanded="false" aria-controls="menu-${f.id}"></button></div><div id="menu-${f.id}" class="s2-panneau" hidden=""><div class="s2-groupes">${f.groupes.map((g, i) => `<div class="s2-groupe"><p>Groupe ${i}</p><ul>${g.map(a).join("")}</ul></div>`).join("")}</div></div>` : "</div>"}</li>`).join("")}</ul></nav>`;
  const formulaire = m.formulaire ? `<div id="hero-form" class="f2" data-cles="${m.cles}"><noscript>${m.noscript ? '<p class="f2-sans-js">Activez JavaScript.</p>' : ""}</noscript><form><fieldset><div class="f2-choix"><button type="button" value="a"><span>${m.libelle ?? "A"}</span></button><button type="button" value="b">B</button></div></fieldset><fieldset></fieldset><fieldset><input type="tel"/><button type="submit"${m.disabled}>Envoyer</button></fieldset></form></div>` : "";
  for (const p of [...m.pages, "404.html"]) {
    const u = `https://${D}/${p ? `${p}/` : ""}`;
    const html = `<!DOCTYPE html><html lang="${m.langue ?? "fr-CH"}"><head><title>${m.titres[p] ?? `Page ${p}`}</title><meta name="description" content="${m.descriptions[p] ?? `Page ${p}, ${"texte ".repeat(12)}fin.`}"/>${m.ferme === p ? '<meta name="robots" content="noindex, follow"/>' : ""}${p === "404.html" ? "" : `<link rel="canonical" href="${u}"/>`}<link rel="stylesheet" href="/assets/j.css"/></head><body><header>${p === m.sansNav ? "" : nav.repeat(m.nav)}</header><main><h1>${p}</h1><p>Texte propre a ${p}.</p>${p === "" ? formulaire : ""}${m.corps[p] ?? ""}</main><footer class="s2-pied">${m.pied.map((h) => `<a href="${h}">x</a>`).join("")}</footer>${m.script ? `<script src="/assets/app.js"></script>` : ""}</body></html>`;
    const f = p === "404.html" ? "404.html" : path.join(p, "index.html");
    fs.mkdirSync(path.dirname(path.join(dossier, f)), { recursive: true });
    fs.writeFileSync(path.join(dossier, f), html);
  }
  fs.mkdirSync(path.join(dossier, "assets"));
  fs.writeFileSync(path.join(dossier, "assets/j.css"), `:root{--or:${m.menuActif};--socle-panneau-fond:#fff;--socle-menu-actif:var(--or)}.f2{width:18rem;font:16px monospace}.f2-choix{display:grid;grid-template-columns:repeat(2,minmax(0,1fr))}.f2-choix>button{padding:.5rem;font:inherit}.f2-choix span{display:block;min-width:0;hyphens:auto;overflow-wrap:break-word}${m.css ?? ""}`);
  fs.writeFileSync(path.join(dossier, "assets/icones.svg"), '<svg><symbol id="a"></symbol></svg>');
  if (m.script) fs.writeFileSync(path.join(dossier, "assets/app.js"), m.script);
  return dossier;
}
const avec = (changer) => { const m = MODELE(); changer(m); return construire(m); };
const garde = async (dossier, o = {}) => (await verifierPages(dossier, { js: false, affichage: false, ...o })).defauts;

/* ------------------------------------------------------------------ */

vert("site temoin", await garde(construire(MODELE())));

const serie = (n, prefixe) => Array.from({ length: n }, (_, i) => `${prefixe}${i}`);
const pousser = (m, chemins) => { m.pages.push(...chemins.map((c) => c.slice(1, -1))); return chemins; };

vert("1 six groupes de huit liens", await garde(avec((m) => { m.familles[0].groupes = serie(6, "g").map((g) => pousser(m, serie(8, `/s/${g}-`).map((c) => `${c}/`)).map((h) => lien(h, h))); m.familles[0].groupes[0][0] = lien("/services/un/", "Un"); m.familles[0].groupes[0][1] = lien("/services/deux/", "Deux"); })));
rouge("1 sept groupes", await garde(avec((m) => { m.familles[0].groupes = serie(7, "/g").map((g) => pousser(m, [`${g}/`]).map((h) => lien(h, h))); })), /^1:.*7 groupes/);
rouge("1 neuf liens", await garde(avec((m) => { m.familles[0].groupes = [pousser(m, serie(9, "/g").map((c) => `${c}/`)).map((h) => lien(h, h))]; })), /^1:.*9 liens/);
rouge("1 sept familles", await garde(avec((m) => { for (const h of pousser(m, serie(4, "/f").map((c) => `${c}/`))) m.familles.push({ id: null, href: h, libelle: h, groupes: [] }); })), /^1:7 familles/);

rouge("2 menu vers une page absente", await garde(avec((m) => { m.familles[0].groupes[0].push(lien("/services/quatre/", "Quatre")); })), /^2:le menu mene a \/services\/quatre\//);
rouge("2 pied vers une page absente", await garde(avec((m) => { m.pied.push("/a-propos/"); })), /^2:le pied mene a \/a-propos\//);
rouge("2 menu sans « / » final", await garde(avec((m) => { m.familles[2].href = "/tarifs"; })), /^2:.*l'adresse redirige/);

rouge("3 page de service oubliee", await garde(avec((m) => { m.corps.services = ""; })), /^3:\/services\/trois/);
vert("3 ville hors du menu et de sa rubrique", await garde(avec((m) => { m.pages.push("villes/nyon"); })));

/* Pages fusionnees : /services/trois/ a perdu tous ses liens, elle reste servie. */
const fusion = (changer = () => {}, liste = { "/services/trois/": "/services/deux/" }, plan = ["", "services/deux/"]) => {
  const d = avec((m) => { m.corps.services = ""; changer(m); });
  fs.writeFileSync(path.join(d, "sitemap.xml"), `<urlset>${plan.map((p) => `<url><loc>https://${D}/${p}</loc></url>`).join("")}</urlset>`);
  return garde(d, { fusionnees: new Map(Object.entries(liste)) });
};
vert("3 page fusionnee, servie sans aucun lien", await fusion());
vert("3 page fusionnee, liste sans « / » final", await fusion(undefined, { "/services/trois": "/services/deux" }));
rouge("3 liste vide : la page oubliee est refusee", await fusion(undefined, {}), /^3:\/services\/trois n'est ni/);
rouge("3 fusion : une autre page oubliee reste refusee", await fusion((m) => { m.pages.push("services/quatre"); }), /^3:\/services\/quatre n'est ni/);
rouge("3 fusion : arrivee absente", await fusion(undefined, { "/services/trois/": "/services/nulle-part/" }), /^3:page fusionnee \/services\/trois : son arrivee \/services\/nulle-part n'est pas/);
rouge("3 fusion : arrivee elle-meme fusionnee", await fusion((m) => { m.pages.push("services/quatre"); }, { "/services/trois/": "/services/quatre/", "/services/quatre/": "/services/deux/" }), /^3:page fusionnee \/services\/trois : .*elle-meme fusionnee/);
rouge("3 fusion : ancienne adresse disparue", await fusion(undefined, { "/services/trois/": "/services/deux/", "/services/cinq/": "/services/deux/" }), /^3:page fusionnee \/services\/cinq : .*plus dans le build/);
rouge("3 fusion : encore dans le plan du site", await fusion(undefined, undefined, ["services/trois/"]), /^3:page fusionnee \/services\/trois : .*plan du site/);
rouge("3 fusion : un lien dans une page", await fusion((m) => { m.corps.faq = '<a href="/services/trois/">Trois</a>'; }), /^3:lien vers la page fusionnee \/services\/trois\/ \(viser \/services\/deux\) : 1 lien/);
rouge("3 fusion : un lien dans le menu", await fusion((m) => { m.familles[0].groupes[0].push(lien("/services/trois/", "Trois")); }), /^3:lien vers la page fusionnee/);
/* Double saut : un avis, jamais un refus. */
const avisSaut = async (redirections, fusions = {}) => {
  const f = path.join(tmp, "sauts.json");
  fs.writeFileSync(f, JSON.stringify({ redirections, fusions }));
  const { defauts, avis } = await verifierPages(construire(MODELE()), { js: false, redirections: [lireRedirections(f)], fusionnees: lireFusions(f) });
  return { refus: defauts.filter((d) => !/^3:page fusionnee/.test(d)), avis: avis.filter((a) => /^double saut/.test(a)) };
};
const versFusion = await avisSaut({ "/vieux/": "/services/trois/" }, { "/services/trois/": "/services/deux/" });
dire(versFusion.avis.length === 1 && /\/vieux mene a \/services\/trois, .*finale \/services\/deux$/.test(versFusion.avis[0]), "avis  redirection vers une page fusionnee, cible finale donnee", versFusion.avis[0]);
const troisSauts = await avisSaut({ "/a": "/b/", "/b": "/c/", "/c": "https://" + D + "/tarifs/" });
dire(troisSauts.refus.length === 0 && troisSauts.avis.length === 2 && troisSauts.avis.every((a) => /finale \/tarifs$/.test(a)), "avis  redirections en chaine, aucun refus", troisSauts.avis[0]);
dire(/tourne en rond/.test((await avisSaut({ "/a": "/b", "/b": "/a" })).avis[0]), "avis  redirections en rond");
dire((await avisSaut({ "/a": "/tarifs/", "/tarifs": "/tarifs/", "/b": "https://exemple.invalid/a" })).avis.length === 0, "vert  un seul saut, forme avec « / », autre site : aucun avis");

if (avecJs) {
  const d = avec((m) => { m.corps.services = ""; m.script = 'setTimeout(()=>document.querySelector("main").insertAdjacentHTML("beforeend","<a href=/services/trois/>x</a>"),60)'; });
  rouge("3 fusion : un lien ajoute apres JavaScript", await garde(d, { js: true, parGabarit: 0, fusionnees: new Map([["/services/trois/", "/services/deux/"]]) }), /^3:lien vers la page fusionnee .*apres JavaScript/);
}
const listes = (texte) => { const f = path.join(tmp, "fusions.json"); fs.writeFileSync(f, texte); try { return [...lireFusions(f)].join(); } catch (e) { return `refus ${e.message}`; } };
const mixtes = ['{ "/vieille/": "/v/", "fusions": { "/a/": "/b/" } }', '{ "redirections": { "/vieille/": "/v/" }, "fusions": { "/a/": "/b/" } }'];
dire(mixtes.every((t) => listes(t) === "/a/,/b/" && [...lireRedirections(path.join(tmp, "fusions.json")).exactes].join() === "/vieille,/v/"), "vert  3 fusion : un seul fichier, fusions et redirections en service separees");
dire(["{}", '{ "/a/": "/b/" }', '{ "fusions": {} }', "[]"].every((t) => listes(t) === ""), "vert  3 fusion : sans table « fusions », aucune page n'est exclue");
dire(['{ "fusions": [] }', '{ "fusions": { "a": "/b/" } }', '{ "fusions": { "/a/": 1 } }', "{"].every((t) => listes(t).startsWith("refus")), "rouge 3 fusion : un fichier mal ecrit arrete la garde");

rouge("4 lien sans icone", await garde(avec((m) => { m.familles[0].groupes[0][0].icone = null; })), /^4:.*n'a pas d'icone/);
rouge("4 icone absente de la planche", await garde(avec((m) => { m.familles[0].groupes[0][0].icone = "zzz"; })), /^4:.*zzz/);
rouge("4 libelle en double", await garde(avec((m) => { m.familles[0].groupes[0][1].libelle = "Un"; })), /^4:.*deux fois le libelle/);

rouge("5 menu absent d'une page", await garde(avec((m) => { m.sansNav = "faq"; })), /^5:le menu n'est pas une fois/);
rouge("5 menu servi deux fois", await garde(avec((m) => { m.nav = 2; })), /^5:le menu n'est pas une fois/);
rouge("5 lien deux fois dans le menu", await garde(avec((m) => { m.familles[1].groupes[0].push(lien("/services/un/", "Encore")); })), /^5:lien\(s\) deux fois/);

rouge("6 pied vers un site du parc", await garde(avec((m) => { m.pied.push("https://helvetique-plomberie.ch/"); })), /^6:le pied/);
vert("6 pied vers un site officiel", await garde(avec((m) => { m.pied.push("https://www.ch.ch/fr/"); })));

rouge("8 formulaire absent", await garde(avec((m) => { m.formulaire = false; })), /^8:le formulaire du socle n'est pas/);
rouge("8 cle hors de la liste du site", await garde(avec((m) => { m.cles = m.cles.replace("installation,profil", "installation,profil,adresse"); })), /^8:les cles du formulaire/);
rouge("8 phrase sans JavaScript absente", await garde(avec((m) => { m.noscript = false; })), /^8:la phrase/);
rouge("8 envoi actif sans JavaScript", await garde(avec((m) => { m.disabled = ""; })), /^8:le bouton d'envoi/);

/* 11. Les longueurs servies, en caracteres reels. */
/* 14. L'espace devant « ? ! : ; », selon la langue. */
const dit = (langue, texte, css = "") => garde(avec((m) => { m.langue = langue; m.corps.faq = `<p>${texte}</p>`; m.css = css; }));
rouge("14 de : espace fine devant « ? »", await dit("de-CH", "Was kostet das\u202f?"), /^14:.*Was kostet das.*aucune espace/);
rouge("14 de : espace insecable ecrite en entite, devant « : »", await dit("de-CH", "St&auml;rke&nbsp;: 4 mm"), /^14:.*aucune espace/);
rouge("14 de : espace simple, dans du gras", await dit("de-CH", "<b>Preis</b> : nach Aufwand"), /^14:.*Preis :/);
vert("14 de : signes colles, heures, adresse", await dit("de-CH", 'Was kostet das? Stärke: 4 mm; von 10:00 bis 12:00! <a href="https://exemple.invalid/a">https://exemple.invalid/a</a>'));
rouge("14 fr : signe colle", await dit("fr-CH", "Combien coûte la pose?"), /^14:.*espace insecable/);
rouge("14 fr : espace simple", await dit("fr-CH", "Epaisseur : 4 mm"), /^14:.*espace insecable/);
vert("14 fr : espace fine ou insecable, heures", await dit("fr-CH", "Combien\u202f? Epaisseur&nbsp;: 4 mm, de 10:00 à 12:00\u202f!"));
rouge("14 de : espace ajoutee par une feuille de style", await dit("de-CH", "Gut.", 'td::before{content:attr(data-t) " : "}'), /^14:assets\/j\.css : content attr/);
rouge("14 de : la meme, fine et codee", await dit("de-CH", "Gut.", "td::before{content:attr(data-t)'\\202f:'}"), /^14:assets\/j\.css/);
vert("14 de : deux-points colles dans la feuille, autres content", await dit("de-CH", "Gut.", 'td::before{content:attr(data-t) ": "}i::after{content:" "}b::after{content:""}.x{justify-content:center}'));
vert("14 fr : la feuille garde son espace", await dit("fr-CH", "Bien.", 'td::before{content:attr(data-t) " : "}'));

/* 16. La source des contours des cantons. */
const planche = fs.readFileSync(path.join(racine, "socle/batiment-v2/src/components/socle/cantons.svg"), "utf8");
const cantons = (langue, mention, montrer, autre = {}) => {
  const d = avec((m) => { m.langue = langue; const l = langue === "fr-CH" ? "mentions-legales" : "impressum"; m.pages.push(l); m.corps[l] = `<p>${mention}</p>`; m.corps.faq = montrer; Object.assign(m.corps, autre); });
  fs.writeFileSync(path.join(d, "assets/cantons-x1.svg"), planche);
  fs.writeFileSync(path.join(d, "assets/ecussons.svg"), '<svg><symbol id="canton-be"><path d="M4 4h24v13a12 11 0 0 1-24 0z"/></symbol></svg>');
  return garde(d);
};
const CARTE = '<svg aria-hidden="true"><use href="/assets/cantons-x1.svg#canton-be"></use></svg>';
const DU = { "fr-CH": "Contours des cantons\u202f: &copy; swisstopo", "de-CH": "Kantonsgrenzen: © swisstopo" };
for (const l of ["fr-CH", "de-CH"]) {
  vert(`16 ${l} : contours montres, source ecrite`, await cantons(l, DU[l], CARTE));
  rouge(`16 ${l} : contours montres, source absente`, await cantons(l, "Editeur.", CARTE), /^16:\/faq\/ montre les contours/);
  rouge(`16 ${l} : source ecrite, aucun contour`, await cantons(l, DU[l], ""), /^16:.*aucune page ne montre/);
  vert(`16 ${l} : ni contour ni source`, await cantons(l, "Editeur.", ""));
}
vert("16 un ecusson nomme canton-be n'est pas un contour", await cantons("de-CH", "Editeur.", '<svg><use href="/assets/ecussons.svg#canton-be"></use></svg>'));
rouge("16 la source au pied de chaque page ne suffit pas", await garde((() => { const d = avec((m) => { m.pages.push("mentions-legales"); m.corps.faq = CARTE; }); fs.writeFileSync(path.join(d, "assets/cantons-x1.svg"), planche); for (const p of ["mentions-legales", "faq"]) { const f = path.join(d, p, "index.html"); fs.writeFileSync(f, fs.readFileSync(f, "utf8").replace("</footer>", `<p>${DU["fr-CH"]}</p></footer>`)); } return d; })()), /^16:\/faq\/ montre/);
rouge("16 contour ecrit dans la page", await cantons("de-CH", "Editeur.", planche.match(/<symbol id="canton-zh"[\s\S]*?<\/symbol>/)[0].replace(/symbol/g, "svg")), /^16:\/faq\//);
rouge("16 contour en image", await cantons("de-CH", "Editeur.", '<img src="/assets/cantons-x1.svg" alt=""/>'), /^16:\/faq\//);
rouge("16 une autre source ne suffit pas", await cantons("de-CH", "Quelle: swisstopo", CARTE), /^16:/);
vert("16 carte tracee autrement, que la page dit de swisstopo", await cantons("de-CH", DU["de-CH"], "<p>Kantonsumriss: © swisstopo, swissBOUNDARIES3D.</p>"));

/* 19. Une seule entree active : le menu d'une page rangee dans deux familles. */
const actives = (page, familles, liens = [], voisines = true) => {
  const d = construire(MODELE());
  const debut = page.split("/")[0];
  for (const p of MODELE().pages.filter((x) => x === page || (voisines && page.includes("/") && x.startsWith(`${debut}/`)))) {
    const f = path.join(d, p, "index.html");
    let n = -1;
    let html = fs.readFileSync(f, "utf8").replace(/<li class="s2-famille"/g, (x) => ((p === page ? familles : familles.slice(0, 1)).includes((n += 1)) ? `${x} data-actif="true"` : x));
    if (p === page) for (const l of liens) html = html.replace(`<a href="${l}"`, `<a aria-current="page" href="${l}"`);
    fs.writeFileSync(f, html);
  }
  return garde(d);
};
rouge("19 une page voisine sans famille active (kaminfeger)", await actives("services/un", [0], ["/services/un/"], false), /^19:\/services\/.* et 1 autre\(s\) : aucune famille active.*debuts: \["\/services"\]/);
vert("19 une famille active et son lien", await actives("services/un", [0], ["/services/un/"]));
vert("19 aucune famille active", await actives("faq", []));
rouge("19 deux familles actives (toiture, kaminfeger)", await actives("services/un", [0, 1]), /^19:.*2 familles actives/);
rouge("19 deux liens annonces page actuelle", await actives("services/un", [0], ["/services/un/", "/villes/lausanne/"]), /^19:.*2 liens annonces/);

/* 20. Les reponses des questions. */
const faq = (dedans) => garde(avec((m) => { m.corps.faq = `<details><summary>Combien ça coûte\u202f?</summary>${dedans}</details>`; }));
vert("20 reponse repliee, dans le HTML", await faq("<p>Le prix dépend de l'accès.</p>"));
rouge("21 consigne de danger seulement repliee", await faq("<p>En cas de feu, appelez le 118.</p>"), /^21:consigne de danger « 118 »/);
rouge("20 question sans sa reponse", await faq(""), /^20:question sans sa reponse.*\/faq\//);

/* L'espace fine posee au rendu (src/lib/fine.ts et fine-jsx), dans les deux langues. */
const enUrl = (code) => `data:text/javascript,${encodeURIComponent(code)}`;
registerHooks({
  resolve(nom, contexte, suite) {
    const langue = contexte.parentURL?.match(/\?(fr|de|sans)$/)?.[1];
    if (nom === "@/data/config") return { url: enUrl(`export const SITE_CONFIG = ${langue === "sans" ? "{}" : `{ langue: "${langue}" }`}`), shortCircuit: true };
    if (nom === "@/lib/fine") return { url: `${pathToFileURL(path.join(racine, "socle/batiment-v2/src/lib/fine.ts")).href}?${langue}`, shortCircuit: true };
    if (nom === "react") return { url: enUrl("export const Fragment = Symbol.for('f'); export const isValidElement = (x) => Boolean(x && x.type); export const cloneElement = (e, p) => ({ ...e, props: { ...e.props, ...p } });"), shortCircuit: true };
    if (nom === "react/jsx-runtime") return { url: enUrl("export const Fragment = Symbol.for('f'); export const jsx = (type, props) => ({ type, props }); export const jsxs = jsx;"), shortCircuit: true };
    return suite(nom, contexte);
  },
});
const rendu = {};
for (const l of ["fr", "de", "sans"]) rendu[l] = await import(`${pathToFileURL(path.join(racine, "socle/batiment-v2/src/lib/fine-jsx/jsx-runtime.ts")).href}?${l}`);
const enfants = (l, c) => JSON.stringify(rendu[l].jsx("p", { children: c }).props.children);
const morceaux = ["Quoi ? Voici : a ; b !", ["Avant ", rendu.fr.jsx("b", { children: "x" }), "?"], "de 10:00 à 12:00"];
dire(enfants("fr", morceaux[0]) === JSON.stringify("Quoi\u202f? Voici\u202f: a\u202f; b\u202f!") && JSON.parse(enfants("fr", morceaux[1]))[2] === "\u202f?" && enfants("fr", morceaux[2]) === JSON.stringify(morceaux[2]), "vert  fr : espace fine posee au rendu, aussi apres du gras, jamais dans une heure");
dire(morceaux.every((c) => enfants("sans", c) === enfants("fr", c)), "vert  sans `langue`, un site romand rend comme avant");
dire(["Was? Hier: a; b!", ["Vor ", rendu.de.jsx("b", { children: "x" }), "?"]].every((c) => enfants("de", c) === JSON.stringify(c)), "vert  de : rien n'est ajoute au rendu");

const long = (n) => "a".repeat(n);
vert("11 titre de 70, descriptions de 70 et 170", await garde(avec((m) => { m.titres.faq = long(70); m.descriptions.faq = long(70); m.descriptions.tarifs = long(170); })));
vert("11 une entite compte pour un caractere", await garde(avec((m) => { m.titres.faq = `${long(69)}&#x27;`; m.descriptions.faq = `${long(169)}&amp;`; })));
rouge("11 titre de 71", await garde(avec((m) => { m.titres.faq = long(71); })), /^11:\/faq\/ : titre de 71/);
rouge("11 description de 69", await garde(avec((m) => { m.descriptions.faq = long(69); })), /^11:\/faq\/ : description de 69/);
rouge("11 description de 171", await garde(avec((m) => { m.descriptions.faq = long(171); })), /^11:\/faq\/ : description de 171/);
rouge("11 titre vide", await garde(avec((m) => { m.titres.faq = ""; })), /^11:\/faq\/ : titre de 0/);
vert("11 page noindex a description courte", await garde(avec((m) => { m.ferme = "faq"; m.descriptions.faq = "Merci."; })));
rouge("11 page noindex a titre trop long", await garde(avec((m) => { m.ferme = "faq"; m.titres.faq = long(71); })), /^11:\/faq\/ : titre de 71/);

/* La politique de securite : celle de la v1, plus les polices du site. */
const politique = (d) => fs.readFileSync(path.join(racine, "socle", d, "deploy/csp-batiment.conf"), "utf8").split("\n").find((l) => l.startsWith("add_header"));
dire(politique("batiment-v2").replace("font-src 'self' ", "font-src ") === politique("batiment") && politique("batiment-v2") !== politique("batiment"), "vert  politique v2 = politique v1 + 'self' dans font-src, en rapport seul");

/* 10. Les liens de toute la page. */
const commune = avec((m) => { m.corps.villes = '<a href="/villes/commune-inventee/">Commune inventee</a>'; });
rouge("10 lien vers une commune inventee", await garde(commune), /^10:absent \/villes\/commune-inventee\//);
fs.writeFileSync(path.join(tmp, "r.json"), '{ "/villes/commune-inventee": "/villes/lausanne/" }');
fs.writeFileSync(path.join(tmp, "r.conf"), "location = /villes/commune-inventee/ { return 301 /villes/lausanne/; }\n");
fs.writeFileSync(path.join(tmp, "r.md"), "| Ancienne | Cible |\n| --- | --- |\n| `/villes/commune-inventee/` | `/villes/lausanne/` |\n");
fs.writeFileSync(path.join(tmp, "faux.json"), '{ "/villes/commune-inventee": "/villes/nulle-part/" }');
for (const f of ["r.json", "r.conf", "r.md"]) vert(`10 seule, redirection declaree (${f})`, (await controlerLiens(commune, { redirections: [lireRedirections(path.join(tmp, f))] })).defauts);
rouge("10 redirection declaree vers une page absente", (await controlerLiens(commune, { redirections: [lireRedirections(path.join(tmp, "faux.json"))] })).defauts, /nulle-part/);
rouge("10 site v2 : lien qui passe par une redirection", await garde(commune, { redirections: [lireRedirections(path.join(tmp, "r.json"))] }), /^10:redirige/);
vert("10 ancre, telephone, fichier, lien externe", await garde(avec((m) => { m.corps.faq = '<a href="#a">a</a><a href="tel:+41000000000">t</a><a href="/assets/icones.svg">f</a><a href="https://exemple.invalid/x">e</a><a href="/villes/?q=1#b">q</a>'; })));
const seule = spawnSync(process.execPath, [path.join(ici, "garde-liens.mjs"), commune], { encoding: "utf8" });
dire(seule.status === 1 && /GARDE_LIENS_FAIL/.test(seule.stderr) && /commune-inventee/.test(seule.stderr), "rouge 10 la garde se lance seule sur un dossier");

if (avecJs) {
  const ajout = (quand) => `const b=document.createElement("button");b.textContent="Voir";document.querySelector("main").append(b);const f=()=>{const a=document.createElement("a");a.href="/villes/commune-inventee/";a.textContent="x";document.querySelector("main").append(a)};${quand};`;
  const js = { js: true, parGabarit: 0 };
  vert("10 apres JavaScript, site temoin", await garde(avec((m) => { m.script = "document.title='x'"; }), js));
  rouge("10 lien ajoute a l'affichage", await garde(avec((m) => { m.script = ajout("setTimeout(f,60)"); }), js), /^10:absent \/villes\/commune-inventee\/.*apres JavaScript/);
  rouge("10 lien ajoute au clic", await garde(avec((m) => { m.script = ajout('b.addEventListener("click",f)'); }), js), /^10:absent \/villes\/commune-inventee\/.*au clic/);
  const sort = await controlerLiens(avec((m) => { m.script = 'fetch("/api/leads",{method:"POST",body:"x"}).then(()=>document.body.insertAdjacentHTML("beforeend","<a href=/envoye/>x</a>"),()=>{});fetch("https://comms.premiumhelveticleads.ch/x").catch(()=>{})'; }), { js: true });
  dire(sort.defauts.length === 0 && sort.apres.hotesCoupes.includes("comms.premiumhelveticleads.ch"), "vert  10 aucune requete ne sort, /api/ compris");
}

/* ------------------------------------------------------------------ */
/* 7 et 9, la source ; et l'outil de pose                               */
/* ------------------------------------------------------------------ */

rouge("7 couleurs en dur", couleursEnDur(".a{color:#fff}\n.b{color:white}\n/* #000 */").map((c) => `7:${c.texte}`), /#fff/);
vert("7 commentaire, ancre, variable", couleursEnDur('/* #fff */ a{color:var(--socle-fond);background:color-mix(in srgb,var(--a),transparent)}\nconst h = "#hero-form"; // #000').map((c) => c.texte));

const site = path.join(tmp, "paquet");
const v1 = JSON.parse(fs.readFileSync(path.join(racine, "socle/batiment/MANIFESTE.json"), "utf8"));
for (const f of v1.fichiers) {
  if (f.optionnel) continue;
  fs.mkdirSync(path.dirname(path.join(site, f.chemin)), { recursive: true });
  fs.copyFileSync(path.join(racine, "socle/batiment", f.source), path.join(site, f.chemin));
}
fs.writeFileSync(path.join(site, "scripts/socle-manifeste.json"), JSON.stringify(v1));
fs.writeFileSync(path.join(site, "package.json"), JSON.stringify({ name: "preuve", scripts: { build: "node ./scripts/garde-socle.mjs && node ./scripts/socle-liens.mjs dist/public && node ./scripts/garde-socle-v2.mjs --pages dist/public" } }));
fs.mkdirSync(path.join(site, "src/data"), { recursive: true });
const LOCALITES = 'export const SWISS_LOCALITIES = [{"name":"Aclens","npa":"1123","cc":"VD","lang":"fr"},{"name":"Aire","npa":"1219","cc":"GE","lang":"fr"},{"name":"Aire","npa":"1220","cc":"VD","lang":"fr"}];\n';
fs.writeFileSync(path.join(site, "src/data/swiss-localities.ts"), LOCALITES);
const git = (...a) => execFileSync("git", ["-C", site, "-c", "user.name=Preuve", "-c", "user.email=preuve@exemple.invalid", ...a], { stdio: "pipe" });
git("init", "-q"); git("add", "-A"); git("commit", "-qm", "v1");
const poser = (...a) => spawnSync(process.execPath, [path.join(ici, "poser-v2.mjs"), site, ...a], { encoding: "utf8" });
const etat = () => execFileSync("git", ["-C", site, "status", "--porcelain"], { encoding: "utf8" });
const ecrireSite = (f, t) => { fs.mkdirSync(path.dirname(path.join(site, f)), { recursive: true }); fs.writeFileSync(path.join(site, f), t); };
const lireSite = (f) => fs.readFileSync(path.join(site, f), "utf8");

rouge("9 socle v2 pas encore pose", verifierSource({ site }), /^9:le manifeste du site est celui du socle/);
dire(poser("--essai").status === 0 && etat() === "", "vert  poser --essai n'ecrit rien");
ecrireSite("src/components/socle/Lien.tsx", "// du site\n");
let r = poser();
dire(r.status === 1 && /il n'est pas ecrase/.test(r.stderr) && lireSite("src/components/socle/Lien.tsx") === "// du site\n" && !fs.existsSync(path.join(site, "src/components/layout/Pied.tsx")), "rouge poser : fichier du site a la place, rien n'est ecrit");
fs.rmSync(path.join(site, "src/components/socle/Lien.tsx"));
const api = lireSite("src/lib/api.ts");
ecrireSite("src/lib/api.ts", `${api}// derive\n`);
r = poser();
dire(r.status === 1 && /ne correspond pas a la v1.6.7/.test(r.stderr), "rouge poser : socle v1 derive");
ecrireSite("src/lib/api.ts", api);
ecrireSite("src/components/layout/Header.tsx", `${lireSite("src/components/layout/Header.tsx")}\n\n`);
r = poser();
dire(r.status === 1 && /non commitee/.test(r.stderr), "rouge poser : modification non commitee");
git("add", "-A"); git("commit", "-qm", "v1 bis");
ecrireSite("src/data/menu.ts", "// menu du site\n");
r = poser();
dire(r.status === 0 && lireSite("src/data/menu.ts") === "// menu du site\n" && fs.existsSync(path.join(site, "src/data/pied.ts")), "vert  poser : pose, et garde le menu du site");
dire(/Layout/.test(r.stdout) && /garde-socle-v2\.mjs/.test(r.stdout), "vert  poser : liste les gestes a la main");
git("add", "-A"); git("commit", "-qm", "v2");
dire(poser().status === 0 && etat() === "", "vert  poser une seconde fois ne change rien");

const reference = path.join(racine, "socle/batiment-v2");
vert("7 et 9 site pose, contre la reference", verifierSource({ site, reference }));
const essayer = (f, changer, nom, motif, o = {}) => { const avant = lireSite(f); ecrireSite(f, changer(avant)); rouge(nom, verifierSource({ site, ...o }), motif); ecrireSite(f, avant); };
essayer("src/components/layout/Pied.tsx", (t) => `${t}// x\n`, "9 fichier du socle modifie", /^9:src\/components\/layout\/Pied\.tsx ne correspond plus/);
essayer("src/components/socle/socle-v2.css", (t) => `${t}.x{color:#123456}\n`, "7 couleur ajoutee dans la feuille du socle", /^7:.*#123456/);
essayer("src/styles/jetons.css", (t) => t.replace(/--socle-fond:[^;]*;/, ""), "7 jeton manquant", /^7:.*--socle-fond/);
vert("12 meme nom, codes et cantons differents", verifierLocalites(LOCALITES));
vert("12 cles sans guillemets", verifierLocalites('[{ name: "Aclens", npa: "1123", cc: "VD", lang: "fr" }]'));
essayer("src/data/swiss-localities.ts", (t) => t.replace("[{", '[{"name":"Aclens","npa":"1123","cc":"GE","lang":"fr"},{'), "12 meme nom et meme code dans deux cantons", /^12:.*1 localite\(s\).*1123 Aclens \(GE, VD\)/);
essayer("src/data/swiss-localities.ts", () => "export const SWISS_LOCALITIES = [];\n", "12 liste illisible", /^12:.*aucune localite lue/);
essayer("package.json", (t) => t.replace(" && node ./scripts/garde-socle-v2.mjs --pages dist/public", ""), "9 build sans la garde des pages", /^9:le build ne lance pas/);
const complice = (t) => { const m = JSON.parse(t); const p = lireSite("src/components/layout/Pied.tsx"); void p; m.fichiers.find((f) => f.chemin.endsWith("Pied.tsx")).empreinte = "0".repeat(64); return JSON.stringify(m); };
essayer("scripts/socle-manifeste.json", complice, "9 manifeste du site retouche, vu par la CI", /^9:le manifeste du site .* differe/, { reference });

/* ------------------------------------------------------------------ */
/* 13. Le premier rendu ; le contraste ; l'hydratation                  */
/* ------------------------------------------------------------------ */

const ts = chargerTypescript(racine);
if (!ts) dire(false, "13 TypeScript introuvable", "TYPESCRIPT_DEPUIS=<package.json d'un dossier qui l'a>");
else {
  const app = path.join(tmp, "app");
  const lireRendu = (code, autres = {}) => {
    fs.rmSync(app, { recursive: true, force: true });
    for (const [f, t] of Object.entries({ "src/App.tsx": code, ...autres })) { fs.mkdirSync(path.dirname(path.join(app, f)), { recursive: true }); fs.writeFileSync(path.join(app, f), t); }
    return premierRendu(app, ts).fautes;
  };
  const page = (corps, avant = "") => `${avant}\nexport default function App() { ${corps} return null; }`;
  for (const [nom, code, motif] of [
    ["annee du pied", "export default function App() { return <p>© {new Date().getFullYear()}</p>; }", /date du jour.*composant App/],
    ["heure", page("const h = Date.now();"), /date du jour/],
    ["ouvert ou ferme", page("const o = ouvert();", "const ouvert = () => new Date().getHours() < 19;"), /par ouvert\(\)/],
    ["hasard", page("const n = Math.random();"), /hasard/],
    ["largeur d'ecran", page("const [m] = useState(() => window.innerWidth < 768);"), /ecran/],
    ["matchMedia", page("const m = matchMedia('(min-width: 1px)').matches;"), /ecran/],
    ["memoire du navigateur, au chargement du module", `const c = localStorage.getItem("c");\n${page("void c;")}`, /memoire.*chargement du module/],
    ["langue", page("const l = navigator.language;"), /navigator/],
    ["fuseau", page('const d = new Date("2026-06-09").toLocaleDateString("fr-CH");'), /fuseau/],
    ["date lue dans le fuseau du visiteur", page('const j = new Date("2026-06-09").getDate();'), /fuseau/],
  ]) rouge(`13 ${nom}`, lireRendu(code), motif);
  rouge("13 fonction d'un autre fichier, donnee a useState", lireRendu('import { lireChoix } from "@/lib/choix";\nexport default function App() { const [c] = useState(lireChoix); return c; }', { "src/lib/choix.ts": 'export function lireChoix() { return sessionStorage.getItem("x"); }' }), /memoire.*par lireChoix\(\)/);
  vert("13 dans un effet, un geste, une minuterie", lireRendu('const envoyer = () => { const t = Date.now(); return t; };\nexport default function App() { const [h, setH] = useState(null); useEffect(() => { setH(new Date().getHours()); setTimeout(() => Math.random(), 1); }, []); const clic = () => sessionStorage.setItem("a", "1"); return <button onClick={() => { envoyer(); clic(); }}>{h}</button>; }'));
  vert("13 date d'article avec son fuseau", lireRendu(page('const d = new Date("2026-06-09").toLocaleDateString("fr-CH", { timeZone: "Europe/Zurich" });')));
  vert("13 exception ecrite, avec sa raison", lireRendu(page("// premier-rendu-ok : sert de cle, ne parait pas\n const n = Math.random();")));
  vert("13 fichier que la page ne charge pas", lireRendu(page(""), { "src/vieux.tsx": "export function Vieux() { return new Date().getFullYear(); }" }));
}

if (avecJs) {
  /* 15. Un mot plus large que son bouton, a 360 et 390 px. */
  const bouton = (langue, libelle) => garde(avec((m) => { m.langue = langue; m.libelle = libelle; }), { js: true, parGabarit: 0 });
  rouge("15 de : mot plus large que son bouton", await bouton("de-CH", "Doppelverglasung"), /^15:« Doppelverglasung » depasse de \d+ px son bouton a 360 px/);
  vert("15 de : la coupe prevue suffit", await bouton("de-CH", "Doppel\u00adverglasung"));
  rouge("15 fr : mot plus large que son bouton", await bouton("fr-CH", "Imperméabilisation"), /^15:« Imperméabilisation »/);
  vert("15 fr : la coupe prevue, et un trait d'union", await bouton("fr-CH", "Imperméa\u00adbilisation porte-fenêtre"));

  const or = (couleur) => avec((m) => { m.menuActif = couleur; });
  vert("7 titre de la famille ouverte, contraste 5", await garde(or("hsl(0 0% 43%)"), { js: true, parGabarit: 0 }));
  rouge("7 titre de la famille ouverte en or sur blanc", await garde(or("hsl(41 88% 61%)"), { js: true, parGabarit: 0 }), /^7:--socle-menu-actif sur --socle-panneau-fond : contraste 1\.\d+/);

  const tete = (p) => `<link rel="canonical" href="https://${D}/${p}"/><meta property="og:title" content="t"/>`;
  const hydrate = (script) => { const d = fs.mkdtempSync(path.join(tmp, "hyd-")); for (const p of ["", "conseils/a"]) { fs.mkdirSync(path.join(d, p), { recursive: true }); fs.writeFileSync(path.join(d, p, "index.html"), `<!DOCTYPE html><html><head><title>${p}</title><meta name="description" content="d"/>${tete(p)}</head><body><div id="root"><main><h1>x</h1></main></div><script type="module" src="/app.js"></script></body></html>`); } fs.writeFileSync(path.join(d, "app.js"), `const r=document.getElementById("root");r.__reactContainer$x=1;const casser=()=>{console.error("Minified React error #418");r.innerHTML="<main><h1>x</h1></main>"};${script}`); return d; };
  const hyd = async (s) => (await controlerHydratation(hydrate(s), { onglets: 3 })).defauts.map((d) => `${d.quoi}, ${d.horloge} : ${d.page} ${d.detail}`);
  vert("hydratation, trois horloges", await hyd(""));
  rouge("hydratation : HTML redessine", await hyd("casser()"), /HTML servi non garde, aujourd'hui/);
  const an = new Date().getUTCFullYear();
  const l2 = await hyd(`if(new Date().getFullYear()>${an})casser()`);
  rouge("hydratation : casse l'an prochain seulement", l2, new RegExp(`erreur d'hydratation, 15\\.01\\.${an + 1}`));
  dire(!l2.some((x) => /aujourd'hui|New_York/.test(x)), "vert  hydratation : aujourd'hui, la meme page passe");
  rouge("hydratation : casse a New York seulement", await hyd('if(new Date("2026-06-09").getDate()!==9)casser()'), /erreur d'hydratation, America\/New_York/);
  rouge("hydratation : tete videe apres affichage", await hyd('document.querySelector("title").remove()'), /balises de tete changees.*titre 1 -> 0/);
  rouge("hydratation : canonique en double", await hyd('document.head.append(document.querySelector("link").cloneNode())'), /pas uniques.*canonique 2/);
}

/* ------------------------------------------------------------------ */
/* lastmod                                                              */
/* ------------------------------------------------------------------ */

const articles = (m) => { m.pages.push("conseils/a"); m.corps["conseils/a"] = '<script type="application/ld+json">{"@type":"Article","dateModified":"2026-06-09"}</script><p>Article.</p>'; };
const jour = "2027-01-15";
const d1 = avec(articles);
const debut = mettreAJour({}, releve(d1), { jour }).pages;
dire(debut["/conseils/a/"].date === "2026-06-09" && debut["/services/un/"].date === null, "vert  lastmod : au depart, seuls les articles ont une date");
vert("lastmod registre a jour", perimees(debut, releve(d1)));
const d2 = avec((m) => { articles(m); m.corps["services/un"] = "<p>Un paragraphe de plus.</p>"; });
rouge("lastmod empreinte perimee", perimees(debut, releve(d2)), /^\/services\/un\/ : le contenu a change/);
const suite = mettreAJour(debut, releve(d2), { jour });
dire(suite.pages["/services/un/"].date === jour && suite.bilan.datees.length === 1, "vert  lastmod : seule la page modifiee prend la date du jour");
dire(mettreAJour(debut, releve(d2), { jour, sansDater: ["/services/"] }).pages["/services/un/"].date === null, "vert  lastmod : --sans-dater refait l'empreinte sans date");
const commun = (texte) => avec((m) => { articles(m); m.pages.push(...serie(4, "services/s")); for (const p of m.pages.filter((x) => x.startsWith("services/"))) m.corps[p] = `<p>${texte}</p>`; });
dire(perimees(mettreAJour({}, releve(commun("Appel commun.")), { jour }).pages, releve(commun("Autre appel commun."))).length === 0, "vert  lastmod : un bloc commun a la famille ne date personne");
const xml = poserDates(`<urlset><url><loc>https://${D}/services/un/</loc><priority>0.5</priority></url><url><loc>https://${D}/faq/</loc></url></urlset>`, suite.pages);
dire(xml.dates === 1 && xml.texte.includes(`<loc>https://${D}/services/un/</loc><lastmod>${jour}</lastmod>`) && !/faq\/<\/loc><lastmod>/.test(xml.texte), "vert  lastmod : date posee dans le plan du site, rien ailleurs");

fs.rmSync(tmp, { recursive: true, force: true });
console.log(rates === 0 ? "\nPREUVE_V2_OK chaque refus a son exemple vert et son exemple rouge" : `\nPREUVE_V2_FAIL ${rates} preuve(s) ratee(s)`);
process.exit(rates === 0 ? 0 : 1);
