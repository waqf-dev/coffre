// Exports d'une sauvegarde (en clair, dans un dossier choisi) :
//   · Excel : une feuille par table ;  · JSON : tout le contenu ;
//   · restauration.sql : à exécuter dans l'éditeur SQL d'un NOUVEAU projet Supabase où l'outil vient d'être installé.
"use strict";
const fs = require("node:fs");
const path = require("node:path");
const XLSX = require("xlsx");
const { OUTILS } = require("./outils");

function valeurSql(v, tableau) {
  if (v === null || v === undefined) return "null";
  if (typeof v === "boolean") return v ? "true" : "false";
  if (typeof v === "number") return Number.isFinite(v) ? String(v) : "null";
  if (Array.isArray(v) && tableau) return "'" + ("{" + v.map((x) => (x === null ? "NULL" : '"' + String(x).replace(/\\/g, "\\\\").replace(/"/g, '\\"') + '"')).join(",") + "}").replace(/'/g, "''") + "'";
  if (typeof v === "object") return "'" + JSON.stringify(v).replace(/'/g, "''") + "'";
  return "'" + String(v).replace(/'/g, "''") + "'";
}

function restaurationSql(c) {
  const def = OUTILS[c.type] || { tables: Object.keys(c.tables), tableaux: {} };
  // Chaque table est restaurée à part : si l'une échoue (ex. profils Madrassa sans les comptes), les autres sont gardées
  // et la liste des tables non restaurées s'affiche à la fin.
  const corps = [];
  const ordre = [...def.tables.filter((t) => c.tables[t]), ...Object.keys(c.tables).filter((t) => !def.tables.includes(t))];
  for (const t of ordre) {
    const lignes = c.tables[t]; if (!lignes.length) continue;
    const cols = [...new Set(lignes.flatMap((l) => Object.keys(l)))];
    const tab = (def.tableaux && def.tableaux[t]) || [];
    // Avec une colonne id : la ligne restaurée remplace celle créée à l'installation (ex. réglages de la structure)
    const fin = cols.includes("id") && cols.length > 1 ? `on conflict (id) do update set ${cols.filter((x) => x !== "id").map((x) => `"${x}" = excluded."${x}"`).join(", ")};` : "on conflict do nothing;";
    const B = [`-- ${t} : ${lignes.length} ligne(s)`, "do $TAG$ begin", `  alter table public.${t} disable trigger user;`];
    for (let i = 0; i < lignes.length; i += 200)
      B.push(`  insert into public.${t} (${cols.map((x) => '"' + x + '"').join(", ")}) values\n` + lignes.slice(i, i + 200).map((l) => "  (" + cols.map((x) => valeurSql(l[x], tab.includes(x))).join(", ") + ")").join(",\n") + "\n  " + fin);
    B.push(`  alter table public.${t} enable trigger user;`, `exception when others then insert into _coffre_echecs values ('${t}', sqlerrm);`, "end $TAG$;", "");
    corps.push(B.join("\n"));
  }
  let texte = corps.join("\n"), tag = "coffre";
  while (texte.includes("$" + tag + "$")) tag = "coffre" + Math.random().toString(36).slice(2, 8);
  texte = texte.split("$TAG$").join("$" + tag + "$");
  return [`-- Coffre : restauration de « ${String(c.outil).replace(/[\r\n]/g, " ")} » (sauvegarde du ${new Date(c.le).toLocaleString("fr-FR")})`,
    "-- À exécuter dans Supabase → SQL Editor d'un NOUVEAU projet, APRÈS l'installation de l'outil (première mise à jour automatique faite).",
    "-- Une ligne de même id est remplacée (réglages créés à l'installation) ; les autres sont ajoutées. Les comptes ne sont pas restaurés :",
    "-- recréez le compte administrateur dans l'outil, puis les autres comptes.",
    ...(c.type === "madrassa" ? ["-- Madrassa : les profils (et ce qui en dépend) ne passent qu'une fois les comptes recréés ; relancez alors ce fichier."] : []),
    "", "create temp table if not exists _coffre_echecs (table_non_restauree text, raison text);", "truncate _coffre_echecs;", "",
    texte,
    "select coalesce(nullif((select string_agg(table_non_restauree || ' : ' || raison, E'\n') from _coffre_echecs), ''), 'Restauration terminée : toutes les tables sont restaurées.') as resultat;", ""].join("\n");
}

function classeur(c) {
  const wb = XLSX.utils.book_new();
  const noms = new Set();
  const feuille = (nom, lignes) => {
    let n = nom.replace(/[\\/?*[\]:]/g, "-").slice(0, 31), k = 2; while (noms.has(n.toLowerCase())) n = nom.slice(0, 28) + "-" + k++; noms.add(n.toLowerCase());
    const plates = lignes.map((l) => Object.fromEntries(Object.entries(l).map(([k2, v]) => [k2, v !== null && typeof v === "object" ? JSON.stringify(v) : v])));
    XLSX.utils.book_append_sheet(wb, plates.length ? XLSX.utils.json_to_sheet(plates) : XLSX.utils.aoa_to_sheet([["(vide)"]]), n);
  };
  feuille("Sauvegarde", [{ outil: c.outil, type: c.type, le: c.le, site: c.site, projet: c.projet }, ...Object.entries(c.notes || {}).map(([t, n]) => ({ outil: "table " + t, type: n }))]);
  for (const [t, l] of Object.entries(c.tables)) feuille(t, l);
  if (c.comptes) feuille("comptes", c.comptes);
  return wb;
}

function exporter(c, dossier, formats = ["xlsx", "json", "sql"]) {
  const d0 = new Date(c.le), z = (n) => String(n).padStart(2, "0");
  const base = `${String(c.outil).replace(/[\\/:*?"<>|]+/g, "-")} ${d0.getFullYear()}-${z(d0.getMonth() + 1)}-${z(d0.getDate())} ${z(d0.getHours())}h${z(d0.getMinutes())}`;
  const d = path.join(dossier, base); fs.mkdirSync(d, { recursive: true });
  const faits = [];
  if (formats.includes("xlsx")) { XLSX.writeFile(classeur(c), path.join(d, "donnees.xlsx")); faits.push("donnees.xlsx"); }
  if (formats.includes("json")) { fs.writeFileSync(path.join(d, "donnees.json"), JSON.stringify(c, null, 1)); faits.push("donnees.json"); }
  if (formats.includes("sql")) { fs.writeFileSync(path.join(d, "restauration.sql"), restaurationSql(c)); faits.push("restauration.sql"); }
  fs.writeFileSync(path.join(d, "LISEZ-MOI.txt"), [
    "Export en clair d'une sauvegarde du Coffre : ces fichiers contiennent des données personnelles.",
    "Gardez-les en lieu sûr et supprimez-les quand vous n'en avez plus besoin.", "",
    "donnees.xlsx : une feuille par table.  donnees.json : tout le contenu.",
    "restauration.sql : remettre les données dans une nouvelle installation de l'outil :",
    "  1. installez l'outil sur un nouveau projet Supabase (guide d'installation), attendez la première mise à jour automatique ;",
    "  2. Supabase → SQL Editor → New query → collez le contenu de restauration.sql → Run ;",
    "  3. recréez le compte administrateur dans l'outil, puis les autres comptes.",
  ].join("\r\n"));
  return { dossier: d, fichiers: faits };
}

module.exports = { exporter, restaurationSql, classeur, valeurSql };
