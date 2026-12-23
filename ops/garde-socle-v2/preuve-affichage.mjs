#!/usr/bin/env node
/**
 * PREUVES de la garde de l'affichage, sur un petit site fabrique : chaque defaut
 * refuse, le site juste accepte. Chrome ou Chromium requis.
 *
 *   node ops/garde-socle-v2/preuve-affichage.mjs
 */
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { controlerAffichage } from "./garde-affichage.mjs";

const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "preuve-affichage-"));
let rates = 0;
let n = 0;
const dire = (ok, nom, detail = "") => { if (!ok) rates += 1; console.log(`${ok ? "OK  " : "RATE"} ${nom}${detail ? ` : ${detail.slice(0, 170)}` : ""}`); };
const TEXTE = "Un texte assez long pour compter. ".repeat(12);
const PAGES = { "/": "Accueil", "/mentions-legales": "Mentions légales\u202f: éditeur", "/politique-cookies": "Cookies & traceurs", "/services/a": "Service A", "/faq": "Questions" };

/* L'application : elle redessine la page d'apres l'adresse, comme createRoot. */
const APPLI = (o) => `const PAGES = ${JSON.stringify(PAGES)}, TEXTE = ${JSON.stringify(TEXTE)};
const racine = document.getElementById("root"); racine.__reactContainer$x = 1;
const nettoyer = (a) => ${o.brute ? "a" : 'a.replace(/(.)\\/+$/, "$1")'};
const dessiner = () => { const a = nettoyer(location.pathname); const t = PAGES[a] ?? ${o.defaut ?? '"Page introuvable"'}; document.title = t; racine.innerHTML = "<nav>" + Object.keys(PAGES).map((h) => '<a href="' + h + (h === "/" ? "" : "/") + '">x</a>').join("") + "</nav><main><h1>" + t + "</h1><p>" + TEXTE + "</p></main>"; ${o.apres ?? ""} };
document.addEventListener("click", (e) => { const l = e.target.closest("a"); if (!l) return; e.preventDefault(); history.pushState(null, "", ${o.clic ?? "l.href"}); dessiner(); });
${o.efface ? 'racine.querySelector("main").textContent = ""; setTimeout(dessiner, ' + o.efface + ');' : "dessiner();"}`;
const site = (o = {}) => {
  const d = path.join(tmp, `s${(n += 1)}`);
  for (const [a, t] of Object.entries(PAGES)) {
    fs.mkdirSync(path.join(d, a), { recursive: true });
    fs.writeFileSync(path.join(d, a, "index.html"), `<!DOCTYPE html><html lang="fr-CH"><head><title>${t.replace("&", "&amp;")}</title></head><body><div id="root"><main><h1>${t.replace("&", "&amp;")}</h1><p>${TEXTE}</p></main></div><script type="module" src="/app.js"></script></body></html>`);
  }
  fs.writeFileSync(path.join(d, "app.js"), APPLI(o));
  return d;
};
const rouge = async (nom, o, motif) => { const { defauts } = await controlerAffichage(site(o)); dire(defauts.some((x) => motif.test(x)), `rouge ${nom}`, defauts.find((x) => motif.test(x)) ?? defauts[0] ?? "aucun refus"); };

const juste = await controlerAffichage(site());
dire(juste.defauts.length === 0 && juste.avis.length === 0 && juste.legales === 2, "vert  site juste, deux pages legales par trois chemins", juste.defauts[0] ?? juste.avis[0]);
await rouge("une page legale montre le texte d'une autre (plomberie)", { brute: true, defaut: 'PAGES["/mentions-legales"]' }, /^\/politique-cookies, avec « \/ » final : titre affiche « Mentions/);
await rouge("une page legale se vide (sanitaer)", { apres: 'if (location.pathname === "/mentions-legales/") racine.querySelector("main").innerHTML = "";' }, /^\/mentions-legales, avec « \/ » final : .*texte principal vide/);
await rouge("elle se vide plus tard", { apres: 'if (/^.mentions/.test(location.pathname)) setTimeout(() => { racine.querySelector("main").innerHTML = ""; }, 2500);' }, /apres cinq secondes : .*texte principal vide/);
await rouge("seulement sans « / » final", { apres: 'if (location.pathname === "/politique-cookies") document.title = "Autre";' }, /^\/politique-cookies, sans « \/ » final : titre affiche « Autre/);
await rouge("seulement par un clic", { clic: 'l.pathname.startsWith("/politique") ? "/politique-cookies/?x" : l.href', apres: 'if (location.search) racine.querySelector("main").innerHTML = "";' }, /^\/politique-cookies, par un clic depuis l'accueil : /);
await rouge("une page d'une autre famille", { apres: 'if (/^.services/.test(location.pathname)) document.title = "Accueil";' }, /^\/services\/a, au chargement/);
for (const ms of [250, 900]) {
  const efface = await controlerAffichage(site({ efface: ms }));
  dire(efface.defauts.length === 0 && efface.avis.some((a) => /s'efface pendant \d+ ms/.test(a)), "avis  le texte s'efface un instant, puis revient", efface.defauts[0] ?? efface.avis[0]);
}

fs.rmSync(tmp, { recursive: true, force: true });
console.log(rates ? `\nPREUVE_AFFICHAGE_FAIL ${rates}` : "\nPREUVE_AFFICHAGE_OK");
process.exit(rates ? 1 : 0);
