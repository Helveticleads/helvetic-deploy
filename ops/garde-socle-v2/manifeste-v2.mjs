#!/usr/bin/env node
/**
 * Fabrique `socle/batiment-v2/MANIFESTE.json`. A relancer apres toute
 * modification d'un fichier du socle v2 ou de ses gardes.
 *
 * Meme forme que le manifeste v1 : la garde v1.6.7 du site lit celui-ci sans
 * changement. Les fichiers de la v1 y sont designes par leur place d'origine
 * (`../batiment/...`) : une seule copie dans le depot. Header.tsx,
 * StickyMobileCTA.tsx et csp-batiment.conf changent de source ; HeroForm.tsx cede la place a Formulaire.tsx.
 */
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { empreinte } from "./verifier-v2.mjs";

const racine = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");
const socle = path.join(racine, "socle/batiment-v2");
const v1 = JSON.parse(fs.readFileSync(path.join(racine, "socle/batiment/MANIFESTE.json"), "utf8"));

const V2 = [
  "deploy/csp-batiment.conf",
  "src/components/layout/Header.tsx",
  "src/components/layout/Pied.tsx",
  "src/components/layout/StickyMobileCTA.tsx",
  "src/components/socle/ChampVille.tsx",
  "src/components/socle/Formulaire.tsx",
  "src/components/socle/Lien.tsx",
  "src/components/socle/cantons.svg",
  "src/components/socle/champs.ts",
  "src/components/socle/consignes.ts",
  "src/components/socle/contrat.ts",
  "src/components/socle/formulaire.css",
  "src/components/socle/ouvrir-formulaire.ts",
  "src/components/socle/socle-v2.css",
  "src/components/socle/textes.ts",
];
/* Tenus identiques quand le site les a ; un site sans l'espace fine n'en a pas besoin. */
const FACULTATIFS = ["src/components/socle/Tableau.tsx", "src/components/socle/tableau.css", "src/lib/fine.ts", "src/lib/fine-jsx/jsx-runtime.ts", "src/lib/fine-jsx/jsx-dev-runtime.ts"];
const GARDES = [
  ["verifier-v2.mjs", "garde-socle-v2.mjs"],
  ["garde-liens.mjs", "garde-liens.mjs"],
  ["garde-premier-rendu.mjs", "garde-premier-rendu.mjs"],
  ["garde-adresse.mjs", "garde-adresse.mjs"],
  ["garde-affichage.mjs", "garde-affichage.mjs"],
  ["garde-faq.mjs", "garde-faq.mjs"],
  ["lastmod.mjs", "lastmod.mjs"],
  ["garde-promesses.mjs", "garde-promesses-commune.mjs"],
];

const fichiers = [
  ...v1.fichiers
    .filter((f) => !V2.includes(f.chemin) && f.chemin !== "src/components/HeroForm.tsx")
    .map((f) => ({ source: path.posix.join("../batiment", f.source), chemin: f.chemin })),
  ...V2.map((chemin) => ({ source: chemin, chemin })),
  ...FACULTATIFS.map((chemin) => ({ source: chemin, chemin, optionnel: true })),
  ...GARDES.map(([de, vers]) => ({ source: `../../ops/garde-socle-v2/${de}`, chemin: `scripts/${vers}` })),
].map((f) => ({ ...f, empreinte: empreinte(fs.readFileSync(path.join(socle, f.source), "utf8")) }));

fs.writeFileSync(
  path.join(socle, "MANIFESTE.json"),
  `${JSON.stringify({ socle: "batiment-v2", version: 1, base: `batiment version ${v1.version}`, note: "Refaire avec : node ops/garde-socle-v2/manifeste-v2.mjs", fichiers }, null, 2)}\n`,
);
console.log(`MANIFESTE.json v2 ecrit : ${fichiers.length} fichiers`);
