#!/usr/bin/env node
/** Epreuves de garde-faq.mjs : pages fabriquees, chaque defaut en rouge et sa correction en vert. */
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import { controlerFaq, defautsDeFaq } from "./garde-faq.mjs";

let rates = 0;
const dire = (ok, nom, suite = "") => { if (!ok) rates += 1; console.log(`${ok ? "OK  " : "RATE"} ${nom}${suite ? ` : ${suite}` : ""}`); };
const Q = "Combien coûte un débouchage ?";
const R = "Le prix dépend de l'accès. Demandez un devis écrit.";
const LD = (q, r) => `<script type="application/ld+json">${JSON.stringify({ "@graph": [{ "@type": "FAQPage", mainEntity: [{ "@type": "Question", name: q, acceptedAnswer: { "@type": "Answer", text: r } }] }] })}</script>`;
const page = (corps, tete = "") => `<!DOCTYPE html><html lang="fr-CH"><head><title>FAQ</title>${tete}</head><body><header><nav id="menu-site"><button aria-expanded="false" aria-controls="menu-a">Services</button></nav></header><main><h1>Questions</h1>${corps}</main></body></html>`;
const bouton = (q, plus = "") => `<h3><button type="button" aria-expanded="false"${plus}>${q}<svg><path d="M0 0"/></svg></button></h3>`;

for (const [nom, html, motif] of [
  ["accordeon ferme sans panneau", page(bouton(Q)), /sans sa reponse/],
  ["accordeon ferme, panneau vide", page(`${bouton(Q, ' aria-controls="p1"')}<div id="p1" hidden role="region"></div>`), /sans sa reponse/],
  ["accordeon Radix ferme, meme sans « ? »", page(`${bouton("Prix d'un débouchage", ' aria-controls="radix-:r1:" data-state="closed" data-orientation="vertical"')}<div data-state="closed" id="radix-:r1:" hidden=""></div>`), /sans sa reponse/],
  ["`aria-controls` vers un panneau absent", page(`${bouton(Q, ' aria-controls="absent"')}<p>Autre texte.</p>`), /sans sa reponse/],
  ["la premiere ouverte, la seconde vide", page(`${bouton(Q)}<p>${R}</p>${bouton("Quand appeler ?")}<h2>Suite</h2><p>Texte.</p>`), /sans sa reponse/],
  ["bouton de question sans aria-expanded", page(`<div><button>${Q}</button></div><div><button>Quand appeler ?</button></div>`), /sans sa reponse/],
  ["details vide", page(`<details><summary>${Q}</summary></details>`), /sans sa reponse/],
  ["reponse balisee absente", page("<p>Rien.</p>", LD(Q, R)), /absente du texte/],
  ["reponse balisee differente", page(`<details><summary>${Q}</summary><p>Le prix dépend de l'accès.</p></details>`, LD(Q, R)), /differente du texte \(1 phrase\(s\) sur 2\)/],
  ["reponse balisee vide", page(`<p>${R}</p>`, LD(Q, "")), /balisee vide/],
  ["donnees structurees illisibles", page(`<p>${R}</p>`, '<script type="application/ld+json">{"a":</script>'), /illisibles/],
]) {
  const d = defautsDeFaq(html);
  dire(d.some((x) => motif.test(x.defaut)), `rouge ${nom}`, d.map((x) => x.defaut).join(" | "));
}

for (const [nom, html] of [
  ["details replie, avec sa reponse", page(`<details><summary>${Q}</summary><p>${R}</p></details>`, LD(Q, R))],
  ["panneau `hidden` avec son texte", page(`${bouton(Q, ' aria-controls="p1"')}<div id="p1" hidden><div><p>${R}</p></div></div>`, LD(Q, R))],
  ["panneau apres le bouton, sans aria-controls", page(`${bouton(Q)}<div class="ferme"><p>${R}</p></div>`)],
  ["gras, lien, entites et espaces ne comptent pas", page("<p>Le <strong>prix</strong> dépend de l&#x27;<a href=\"/a/\">accès</a>.\u00a0Demandez un devis\u00a0écrit.</p>", LD(Q, R))],
  ["reponse balisee en HTML", page(`<p>${R}</p>`, LD(Q, "<p>Le prix dépend de l'accès.</p> <p>Demandez un devis écrit.</p>"))],
  ["menu, choix d'un formulaire et liste deroulante", page('<form><button aria-expanded="false">Urgence ?</button></form><button role="combobox" aria-expanded="false" aria-controls="z">Canton ?</button>')],
  ["bouton « Voir plus », sans question", page('<button aria-expanded="false" aria-controls="z">Voir plus</button>')],
  ["page sans question", page("<p>Texte.</p>")],
]) {
  const d = defautsDeFaq(html);
  dire(d.length === 0, `vert  ${nom}`, d.map((x) => `${x.defaut} ${x.question}`).join(" | "));
}

/* Une consigne de danger se lit sans clic. */
const replie = (r) => `<details><summary>${Q}</summary><p>${r}</p></details>`;
for (const [nom, html, motif] of [
  ["118 dans une reponse repliee", page(replie("En cas de feu, appelez le 118.")), /« 118 ».*repliee/],
  ["144 dans une reponse repliee", page(replie("Bei Atemnot wählen Sie 144.")), /« 144 »/],
  ["ne montez pas (toiture)", page(replie("Ne montez pas sur le toit après la grêle.")), /ne pas monter/],
  ["steigen Sie nicht", page(replie("Steigen Sie nicht aufs Dach.")), /ne pas monter/],
  ["sortez", page(replie("Sortez avec tout le monde.")), /sortir/],
  ["118, blancs et retours a la ligne", page(`<details>\n  <summary>${Q}</summary>\n  <p>Appelez le 118.</p>\n</details>`), /« 118 »/],
  ["118 dans les donnees structurees seulement", page(`<p>${R}</p>`, LD(Q, "Feu : 118.")), /« 118 ».*donnees structurees/],
  ["panneau `hidden`", page(`${bouton("Que faire", ' aria-controls="p9"')}<div id="p9" hidden><p>Appelez le 118.</p></div>`), /« 118 »/],
  ["118 au pied de page seulement", page(`${replie("Appelez le 118.")}<footer><p>Pompiers : 118</p></footer>`), /« 118 »/],
]) {
  const d = defautsDeFaq(html).filter((x) => /^consigne/.test(x.defaut));
  dire(d.some((x) => motif.test(x.defaut)), `rouge danger, ${nom}`, d.map((x) => x.defaut).join(" | "));
}
for (const [nom, html] of [
  ["la consigne en haut et dans la reponse", page(`<p>Feu : sortez, puis appelez le 118.</p>${replie("Sortez et appelez le 118.")}`)],
  ["la premiere reponse est ouverte", page(replie("Appelez le 118.").replace("<details>", '<details open="">'))],
  ["144 metres carres", page(replie("Une façade de 144 m² demande un échafaudage."))],
  ["sortez les meubles", page(replie("Sortez les meubles de la pièce avant les travaux."))],
  ["aucune consigne", page(replie(R))],
]) {
  const d = defautsDeFaq(html).filter((x) => /^consigne/.test(x.defaut));
  dire(d.length === 0, `vert  danger, ${nom}`, d.map((x) => x.defaut).join(" | "));
}

const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "preuve-faq-"));
const garde = path.join(path.dirname(fileURLToPath(import.meta.url)), "garde-faq.mjs");
const lancer = (...a) => spawnSync(process.execPath, [garde, ...a], { encoding: "utf8" });
dire(lancer(tmp).status === 1, "rouge dossier sans page");
fs.writeFileSync(path.join(tmp, "index.html"), page(`<details><summary>${Q}</summary><p>${R}</p></details>`, LD(Q, R)));
dire(lancer(tmp).status === 0, "vert  en ligne de commande");
for (const p of ["a", "b"]) {
  fs.mkdirSync(path.join(tmp, p));
  fs.writeFileSync(path.join(tmp, p, "index.html"), page(bouton(Q)));
}
const r = controlerFaq(tmp);
dire(r.pages === 3 && r.touchees === 2 && r.defauts.length === 1 && r.defauts[0].pages.join() === "/a/,/b/", "un defaut par question, avec ses pages");
dire(lancer(tmp).status === 1 && /GARDE_FAQ_FAIL 1 question/.test(lancer(tmp).stderr), "rouge en ligne de commande");
fs.rmSync(tmp, { recursive: true, force: true });

console.log(rates ? `\nPREUVE_FAQ_FAIL ${rates}` : "\nPREUVE_FAQ_OK");
process.exit(rates ? 1 : 0);
