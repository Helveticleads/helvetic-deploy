#!/usr/bin/env node
/**
 * GARDE DU PREMIER RENDU (decision R26 du 23.12.2026).
 *
 * Le HTML servi est ecrit une fois, a la construction. Au premier affichage,
 * React doit ecrire la meme chose. Une valeur qui change entre les deux casse la
 * reprise : date, heure, « ouvert ou ferme », hasard, taille d'ecran, memoire du
 * navigateur, langue, fuseau. Vecu : l'annee du pied, fausse le 1er janvier.
 *
 * La garde lit le code que la page charge vraiment (depuis src/App.tsx) et
 * refuse ces valeurs quand elles servent au premier rendu : dans le corps d'un
 * composant ou d'un hook, dans un calcul initial, au chargement d'un module, ou
 * par une fonction appelee de la. Elles sont permises dans un effet, un geste du
 * visiteur, une minuterie ou une reponse du reseau.
 *
 * La bonne forme : un etat vide au depart, rempli dans useEffect, et la place
 * de la valeur reservee pour que rien ne bouge.
 *
 * Exception, si la valeur ne parait pas a l'ecran : sur la ligne ou juste
 * au-dessus, `premier-rendu-ok : la raison`.
 *
 *   node garde-premier-rendu.mjs [dossier du paquet]
 *
 * Elle lit le code avec le TypeScript du site.
 */
import fs from "node:fs";
import { createRequire } from "node:module";
import path from "node:path";
import { fileURLToPath } from "node:url";

const ENTREES = ["src/App.tsx", "src/entry-server.tsx"];
const SUFFIXES = ["", ".tsx", ".ts", ".jsx", ".js", ".mjs", "/index.tsx", "/index.ts"];
const GLOBAUX = new Set(["window", "globalThis", "self"]);
const ECRAN = new Set(["innerWidth", "innerHeight", "outerWidth", "outerHeight", "devicePixelRatio", "scrollX", "scrollY", "screen", "visualViewport", "matchMedia"]);
const MEMOIRE = new Set(["localStorage", "sessionStorage"]);
const HEURE_LOCALE = /^get(?:Date|Day|Month|FullYear|Hours|Minutes|Seconds|Milliseconds|TimezoneOffset)$/;
/** Une fonction donnee a l'un de ces appels ne tourne pas pendant le rendu. */
const DIFFERE = /^(?:useEffect|useLayoutEffect|useInsertionEffect|useCallback|useImperativeHandle|useSyncExternalStore|useRef|setTimeout|setInterval|requestAnimationFrame|requestIdleCallback|queueMicrotask|addEventListener|removeEventListener|then|catch|finally|startTransition|(?:Mutation|Intersection|Resize|Performance)Observer)$/;

export function chargerTypescript(site) {
  for (const depuis of [path.join(site, "package.json"), process.env.TYPESCRIPT_DEPUIS]) {
    if (!depuis) continue;
    try { return createRequire(depuis)("typescript"); } catch { /* suivant */ }
  }
  return null;
}

export function premierRendu(site, ts = chargerTypescript(site)) {
  if (!ts) throw new Error("TypeScript introuvable depuis le site : installer ses dependances");
  const K = ts.SyntaxKind;
  const src = path.join(site, "src");
  const resoudre = (de, m) => {
    const base = m.startsWith("@/") ? path.join(src, m.slice(2)) : m.startsWith(".") ? path.resolve(path.dirname(de), m) : null;
    if (!base) return null;
    return SUFFIXES.map((s) => base + s).find((p) => /\.[cm]?[jt]sx?$/.test(p) && fs.existsSync(p) && fs.statSync(p).isFile()) ?? null;
  };

  /* 1. Les fichiers que la page charge, et ce que chacun importe. */
  const fichiers = new Map();
  const file = ENTREES.map((e) => path.join(site, e)).filter((p) => fs.existsSync(p));
  while (file.length) {
    const f = file.pop();
    if (fichiers.has(f)) continue;
    const texte = fs.readFileSync(f, "utf8");
    const arbre = ts.createSourceFile(f, texte, ts.ScriptTarget.Latest, true, /x$/.test(f) ? ts.ScriptKind.TSX : ts.ScriptKind.TS);
    const imports = new Map();
    const reexports = [];
    const suivre = (m) => { const p = resoudre(f, m); if (p) file.push(p); return p; };
    (function voir(n) {
      if (ts.isImportDeclaration(n) && ts.isStringLiteral(n.moduleSpecifier) && !n.importClause?.isTypeOnly) {
        const p = suivre(n.moduleSpecifier.text);
        const c = n.importClause;
        if (p && c?.name) imports.set(c.name.text, [p, "default"]);
        if (p && c?.namedBindings && ts.isNamedImports(c.namedBindings)) for (const e of c.namedBindings.elements) imports.set(e.name.text, [p, (e.propertyName ?? e.name).text]);
      } else if (ts.isExportDeclaration(n) && n.moduleSpecifier && !n.isTypeOnly) {
        const p = suivre(n.moduleSpecifier.text);
        if (p) reexports.push(n.exportClause && ts.isNamedExports(n.exportClause) ? [p, new Map(n.exportClause.elements.map((e) => [e.name.text, (e.propertyName ?? e.name).text]))] : [p, null]);
      } else if (ts.isCallExpression(n) && n.expression.kind === K.ImportKeyword && ts.isStringLiteral(n.arguments[0])) suivre(n.arguments[0].text);
      ts.forEachChild(n, voir);
    })(arbre);
    fichiers.set(f, { arbre, lignes: texte.split("\n"), imports, reexports });
  }

  /* 2. Ou tourne ce morceau de code ? */
  const nomDe = (fn) => {
    if (fn.name && ts.isIdentifier(fn.name)) return fn.name.text;
    let p = fn.parent;
    while (p && (ts.isParenthesizedExpression(p) || ts.isAsExpression(p) || (ts.isCallExpression(p) && /^(?:memo|forwardRef)$/.test(nomAppel(p))))) p = p.parent;
    if (p && ts.isVariableDeclaration(p) && ts.isIdentifier(p.name)) return p.name.text;
    if (p && ts.isPropertyAssignment(p)) return "";
    if (p && ts.isExportAssignment(p)) return "default";
    return null;
  };
  const nomAppel = (n) => (ts.isIdentifier(n.expression) ? n.expression.text : ts.isPropertyAccessExpression(n.expression) ? n.expression.name.text : "");
  const estFonction = (n) => ts.isFunctionDeclaration(n) || ts.isFunctionExpression(n) || ts.isArrowFunction(n);
  /** « rendu » ; null si le code est differe ; sinon la fonction qui le contient. */
  const contexte = (noeud) => {
    for (let n = noeud, p = n.parent; p; n = p, p = p.parent) {
      if ((ts.isCallExpression(p) || ts.isNewExpression(p)) && p.expression !== n && DIFFERE.test(nomAppel(p))) return null;
      if (ts.isTypeNode(p) || ts.isMethodDeclaration(p) || ts.isClassDeclaration(p)) return null;
      if (!estFonction(p)) continue;
      const nom = nomDe(p);
      if (nom === null) {
        const q = p.parent;
        if (ts.isJsxExpression(q)) return ts.isJsxAttribute(q.parent) ? null : { rendu: "affichage" };
        if (ts.isArrowFunction(q) || ts.isReturnStatement(q)) return null; /* une fonction rendue : appelee plus tard */
        continue; /* donnee a map, useState, useMemo, ou appelee sur place */
      }
      if (nom === "") return null;
      if (/^use[A-Z]/.test(nom)) return { rendu: `hook ${nom}` };
      if (/^[A-Z]/.test(nom) || nom === "default") return { rendu: `composant ${nom}` };
      return { fonction: nom };
    }
    return { rendu: "chargement du module" };
  };

  const dates = (n) => ts.isPropertyAccessExpression(n) && ts.isIdentifier(n.expression) && n.expression.text === "Date" && n.name.text === "now";
  const options = (n, i) => n.arguments?.[i]?.getText() ?? "";
  /** La valeur changeante que ce noeud lit, ou null. */
  const changeant = (n) => {
    if (ts.isNewExpression(n) && n.expression.getText() === "Date" && !(n.arguments?.length > 0)) return "la date du jour";
    if (ts.isCallExpression(n)) {
      const e = n.expression;
      if (dates(e) || (ts.isIdentifier(e) && e.text === "Date")) return "la date du jour";
      const t = e.getText();
      if (/^(?:window\.|globalThis\.)?performance\.now$/.test(t)) return "l'heure";
      if (/^(?:window\.|globalThis\.)?(?:Math\.random|crypto\.(?:randomUUID|getRandomValues))$/.test(t)) return "le hasard";
      if (ts.isPropertyAccessExpression(e)) {
        const m = e.name.text;
        if (HEURE_LOCALE.test(m) && n.arguments.length === 0) return `une date lue dans le fuseau du visiteur (${m})`;
        if (/^toLocale(?:Date|Time)String$/.test(m) && !/timeZone/.test(options(n, 1))) return `une date ecrite dans le fuseau du visiteur (${m} sans timeZone)`;
        if (/^toLocale(?:Date|Time)?String$/.test(m) && n.arguments.length === 0) return `la langue du navigateur (${m} sans langue)`;
      }
    }
    if ((ts.isCallExpression(n) || ts.isNewExpression(n)) && /^Intl\.DateTimeFormat$/.test(n.expression.getText()) && !/timeZone/.test(options(n, 1))) return "une date ecrite dans le fuseau du visiteur (Intl.DateTimeFormat sans timeZone)";
    if (ts.isPropertyAccessExpression(n) && ts.isIdentifier(n.expression)) {
      const [o, m] = [n.expression.text, n.name.text];
      if (GLOBAUX.has(o) && ECRAN.has(m)) return `la taille de l'ecran (${m})`;
      if (GLOBAUX.has(o) && MEMOIRE.has(m)) return `la memoire du navigateur (${m})`;
      if (o === "document" && m === "cookie") return "la memoire du navigateur (cookie)";
      if (o === "navigator" || (GLOBAUX.has(o) && m === "navigator")) return "le navigateur du visiteur (navigator)";
    }
    if (ts.isIdentifier(n) && (MEMOIRE.has(n.text) || n.text === "matchMedia" || n.text === "innerWidth") && !(ts.isPropertyAccessExpression(n.parent) && n.parent.name === n) && !ts.isPropertyAssignment(n.parent) && !ts.isTypeQueryNode(n.parent) && !ts.isTypeOfExpression(n.parent)) return MEMOIRE.has(n.text) ? `la memoire du navigateur (${n.text})` : `la taille de l'ecran (${n.text})`;
    return null;
  };

  /* 3. Les lectures directes, puis les fonctions qui en font une, de proche en proche. */
  const fautes = new Map();
  const volatiles = new Map();
  const permis = (f, n) => {
    const { arbre, lignes } = fichiers.get(f);
    const l = arbre.getLineAndCharacterOfPosition(n.getStart()).line;
    return /premier-rendu-ok\s*:\s*\S/.test(`${lignes[l - 1] ?? ""}\n${lignes[l]}`);
  };
  const classer = (f, n, quoi) => {
    if (permis(f, n)) return false;
    const c = contexte(n);
    if (!c) return false;
    const ligne = fichiers.get(f).arbre.getLineAndCharacterOfPosition(n.getStart()).line + 1;
    if (c.rendu) { fautes.set(`${f}:${ligne}`, `${path.relative(site, f)} ligne ${ligne} : ${quoi}, au premier rendu (${c.rendu})`); return false; }
    const cle = `${f}#${c.fonction}`;
    if (volatiles.has(cle)) return false;
    volatiles.set(cle, quoi);
    return true;
  };
  for (const [f, { arbre }] of fichiers) (function voir(n) { const q = changeant(n); if (q) classer(f, n, q); ts.forEachChild(n, voir); })(arbre);

  const origine = (f, nom, vus = new Set()) => {
    if (vus.has(f)) return null;
    vus.add(f);
    if (volatiles.has(`${f}#${nom}`)) return `${f}#${nom}`;
    for (const [p, noms] of fichiers.get(f)?.reexports ?? []) {
      const o = noms ? (noms.has(nom) ? origine(p, noms.get(nom), vus) : null) : origine(p, nom, vus);
      if (o) return o;
    }
    return null;
  };
  for (let encore = true; encore; ) {
    encore = false;
    for (const [f, { arbre, imports }] of fichiers) (function voir(n) {
      const appel = ts.isCallExpression(n) && ts.isIdentifier(n.expression) ? n.expression : null;
      const donnee = ts.isIdentifier(n) && ts.isCallExpression(n.parent) && n.parent.expression !== n && /^use(?:State|Memo|Reducer)$/.test(nomAppel(n.parent)) ? n : null;
      const id = appel ?? donnee;
      if (id) {
        const i = imports.get(id.text);
        const o = i ? origine(i[0], i[1]) : volatiles.has(`${f}#${id.text}`) ? `${f}#${id.text}` : null;
        if (o && classer(f, n, `${volatiles.get(o).replace(/, par .*/, "")}, par ${id.text}()`)) encore = true;
      }
      ts.forEachChild(n, voir);
    })(arbre);
  }
  return { fautes: [...fautes.values()].sort(), fichiers: fichiers.size };
}

if (process.argv[1] && fs.realpathSync(process.argv[1]) === fileURLToPath(import.meta.url)) {
  try {
    const { fautes, fichiers } = premierRendu(path.resolve(process.argv[2] ?? "."));
    if (fautes.length) {
      console.error(`PREMIER_RENDU_FAIL ${fautes.length} valeur(s) changeante(s) :\n${fautes.map((x) => `  - ${x}`).join("\n")}\n\nLa remplir dans useEffect, sa place reservee : docs/SOCLE-BATIMENT-V2.md, § 13, du depot helvetic-deploy.`);
      process.exit(1);
    }
    console.log(`PREMIER_RENDU_OK ${fichiers} fichier(s) lus, aucune valeur changeante au premier rendu`);
  } catch (e) {
    console.error(`PREMIER_RENDU_FAIL ${e.message}`);
    process.exit(1);
  }
}
