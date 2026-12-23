#!/usr/bin/env node
/**
 * PREUVES de la garde de l'adresse : chaque forme fragile refusee, chaque forme
 * juste acceptee, et la ligne corrigee de main.tsx avec et sans « / » final.
 *
 *   TYPESCRIPT_DEPUIS=<dossier>/package.json node ops/garde-socle-v2/preuve-adresse.mjs
 */
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { adressesFragiles } from "./garde-adresse.mjs";

const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "preuve-adresse-"));
let rates = 0;
let n = 0;
const dire = (ok, nom, detail = "") => { if (!ok) rates += 1; console.log(`${ok ? "OK  " : "RATE"} ${nom}${detail ? ` : ${detail}` : ""}`); };
const lire = (fichiers, slash = true) => {
  const site = path.join(tmp, `s${(n += 1)}`);
  for (const [f, code] of Object.entries({ "src/data/config.ts": `export const SITE_CONFIG = { slashFinal: ${slash} };`, ...fichiers })) {
    fs.mkdirSync(path.dirname(path.join(site, f)), { recursive: true });
    fs.writeFileSync(path.join(site, f), code);
  }
  return adressesFragiles(site).fautes;
};
const page = (corps, avant = "") => ({ "src/pages/P.tsx": `import { useLocation } from "wouter";\n${avant}\nexport default function P() { const [location] = useLocation(); ${corps} }` });
const rouge = (nom, fichiers, motif) => { const f = lire(fichiers); dire(f.some((x) => motif.test(x)), `rouge ${nom}`, f[0] ?? "aucun refus"); };
const vert = (nom, fichiers, slash) => { const f = lire(fichiers, slash); dire(f.length === 0, `vert  ${nom}`, f[0]); };

rouge("les pages legales de sanitaer", page('const i = location === "/impressum"; return i;'), /P\.tsx ligne 3 : location === "\/impressum"/);
rouge("les pages legales de plomberie", page('return PAGES[location as keyof typeof PAGES] ?? PAGES["/a"];', 'const PAGES = { "/a": 1 };'), /PAGES\[location/);
rouge("difference", page('return location !== "/merci";'), /!==/);
rouge("lien du menu", page("return LIENS.map((l) => location === l.href);", 'const LIENS = [{ href: "/faq" }];'), /l\.href/);
rouge("liste", page('return ["/faq"].includes(location);'), /includes/);
rouge("table", page("return M.get(location);", "const M = new Map();"), /M\.get/);
rouge("aiguillage", page('switch (location) { case "/faq": return 1; default: return 2; }'), /switch/);
rouge("motif", page("return /^\\/faq$/.test(location);"), /test\(location/);
rouge("motif a un seul niveau", page("return /^\\/services\\/[^/]+$/.test(location);"), /test\(location/);
rouge("dernier morceau", page('return location.split("/").pop();'), /pop/);
rouge("fin de l'adresse", page('return location.endsWith("/contact");'), /endsWith/);
rouge("window.location.pathname", { "src/a.ts": 'export const f = () => window.location.pathname === "/faq";' }, /a\.ts/);
rouge("par une variable", page('const p = location.split("?")[0]; const q = p || "/"; return q === "/faq";'), /q === /);
rouge("par une fonction d'un autre fichier", { "src/main.tsx": 'import { pages } from "./routes";\nconst path = window.location.pathname || "/";\npages(path);', "src/routes.tsx": 'export function pages(url: string) { const path = url.split("?")[0] || "/"; if (path === "/faq") return [1]; return []; }' }, /routes\.tsx ligne 1 : path === "\/faq"/);
rouge("par une propriete de composant", { "src/A.tsx": 'import { useLocation } from "wouter";\nexport function A() { const [l] = useLocation(); return <Fil adresse={l} />; }', "src/Fil.tsx": 'export function Fil({ adresse }: { adresse: string }) { return <b>{adresse === "/faq" ? 1 : 2}</b>; }' }, /Fil\.tsx/);

vert("le « / » final retire", page('const a = location.replace(/(.)\\/+$/, "$1"); return a === "/impressum" || PAGES[a];', "const PAGES = {};"));
vert("retire sur place", page('return PAGES[location.replace(/(.)\\/+$/, "$1")];', "const PAGES = {};"));
vert("retire par une variable reecrite", page('let a = location; if (a.length > 1 && a.endsWith("/")) a = a.slice(0, -1); return a === "/faq";'));
vert("accueil, et adresse ecrite avec « / » final", page('return location === "/" || location === "/faq/";'));
vert("les deux formes", page('return location === "/faq" || location === "/faq/";'));
vert("la page et ses filles", page('return LIENS.map((l) => location === l || location.startsWith(l + "/"));', 'const LIENS = ["/faq"];'));
vert("debut d'adresse", page('return location.startsWith("/services/");'));
vert("adresse d'avant", page("const avant = useRef(location); return avant.current !== location;"));
vert("un autre « location »", { "src/a.ts": 'export const f = (location: string) => location === "Lausanne";' });
vert("exception ecrite", page('// adresse-ok : le serveur retire la barre de cette adresse\n return location === "/api";'));
vert("site servi sans « / » final", page('return location === "/impressum";'), false);

/* La ligne de src/main.tsx, telle qu'elle est dans la documentation. */
const LIGNE = fs.readFileSync(new URL("../../docs/SOCLE-BATIMENT-V2.md", import.meta.url), "utf8").match(/^const path = window\.location\.pathname.*$/m)?.[0];
const nettoyer = (pathname) => new Function("window", `${LIGNE}\nreturn path;`)({ location: { pathname } });
const table = [["/faq/", "/faq"], ["/faq", "/faq"], ["/", "/"], ["", "/"], ["/services/a/", "/services/a"], ["/services/a", "/services/a"], ["/faq//", "/faq"]];
dire(Boolean(LIGNE) && table.every(([de, vers]) => nettoyer(de) === vers), "vert  main.tsx corrige, avec et sans « / » final", LIGNE);
const routes = 'export const pages = (url: string) => { const path = url.split("?")[0] || "/"; return path === "/faq" ? [1] : []; };';
vert("main.tsx corrige, lu par la garde", { "src/main.tsx": `import { pages } from "./routes";\n${LIGNE}\npages(path);`, "src/routes.tsx": routes });

fs.rmSync(tmp, { recursive: true, force: true });
console.log(rates ? `\nPREUVE_ADRESSE_FAIL ${rates}` : "\nPREUVE_ADRESSE_OK");
process.exit(rates ? 1 : 0);
