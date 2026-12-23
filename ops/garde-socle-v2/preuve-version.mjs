#!/usr/bin/env node
/**
 * PREUVE : sans `garde_socle_version`, le deploiement est exactement celui
 * d'avant. Complete `ops/garde-socle/preuve-opt-in.mjs`, qui prouve la meme
 * chose pour `garde_socle`.
 *
 * Methode : le workflow d'aujourd'hui, une fois
 *   1. ses deux etapes conditionnees a `batiment-v2` sautees,
 *   2. l'entree `garde_socle_version` et ses commentaires retires,
 *   3. la seule expression qui la lit remplacee par sa valeur par defaut,
 * doit etre EGAL, OCTET POUR OCTET, au workflow de la base.
 *
 *   node ops/garde-socle-v2/preuve-version.mjs [ref-base]   (defaut : main)
 */
import { execFileSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const racine = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");
const CHEMIN = ".github/workflows/deploy-infomaniak.yml";
const base = process.argv[2] ?? "main";
const apres = fs.readFileSync(path.join(racine, CHEMIN), "utf8");
const avant = execFileSync("git", ["-C", racine, "show", `${base}:${CHEMIN}`], { encoding: "utf8" });
const CONDITION = "if: ${{ inputs.garde_socle && inputs.garde_socle_version == 'batiment-v2' }}";

/** Le workflow tel que GitHub l'execute pour cette valeur de l'entree. */
export function rendu(yaml, version) {
  const v2 = version === "batiment-v2";
  const blocs = yaml.split(/(?=^ {6}- (?:name|uses): )/m);
  const gardes = blocs.filter((b) => v2 || !b.includes(CONDITION));
  return gardes.join("")
    .replace(/\$\{\{ inputs\.garde_socle_version == 'batiment-v2' && '([^']+)' \|\| '([^']+)' \}\}/g, (_, oui, non) => (v2 ? oui : non));
}

/** Retire ce que l'entree ajoute au texte : sa declaration et son commentaire. */
const sansEntree = (yaml) => yaml
  .replace(/^ {6}garde_socle_version:\n(?: {8}.*\n)+/m, "")
  .replace(/^ {6}# OPT-IN bâtiment v2\.[^\n]*\n(?: {6}#[^\n]*\n)+/m, "");

const defauts = [];
const entree = apres.match(/^ {6}garde_socle_version:\n((?: {8}.*\n)+)/m)?.[1] ?? "";
if (!/required: false/.test(entree) || !/default: "batiment"/.test(entree)) defauts.push("garde_socle_version doit etre facultative, avec « batiment » par defaut");
if (sansEntree(rendu(apres, "batiment")) !== avant) defauts.push(`sans l'entree, le workflow n'est pas celui de ${base}`);
const v2 = rendu(apres, "batiment-v2");
if (!v2.includes('--reference "$GITHUB_WORKSPACE/_socle_batiment_v2/socle/batiment-v2"')) defauts.push("avec batiment-v2, la reference n'est pas le socle v2");
if ((v2.match(/verifier-v2\.mjs/g) ?? []).length !== 1 || (v2.match(/garde-socle\/verifier\.mjs/g) ?? []).length !== 1) defauts.push("avec batiment-v2, les deux gardes doivent tourner, une fois chacune");
/* Contre-epreuve : la methode voit bien une ligne changee ailleurs. */
if (sansEntree(rendu(apres.replace("version: 9.15.0", "version: 9.15.1"), "batiment")) === avant) defauts.push("la preuve ne voit pas un changement pose ailleurs");

if (defauts.length) {
  console.error(`PREUVE_VERSION_FAIL\n${defauts.map((d) => `  - ${d}`).join("\n")}`);
  process.exit(1);
}
console.log(`PREUVE_VERSION_OK sans garde_socle_version, deploy-infomaniak.yml est celui de ${base}, octet pour octet (${avant.length} caracteres) ; avec batiment-v2, les deux gardes tournent sur le socle v2`);
