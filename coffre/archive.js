// Archive universelle : un dossier EN CLAIR, lisible sans le logiciel (PDF, Word, Excel, CSV), rangé comme le classement
// de l'association, avec un sommaire (00_SOMMAIRE.html) et l'empreinte de chaque fichier (MANIFESTE_SHA256.txt).
// Profils : complète, préfecture, commission de sécurité, contrôle des reçus fiscaux, passation de bureau.
"use strict";
const fs = require("node:fs");
const path = require("node:path");
const crypto = require("node:crypto");

const CATEGORIES = [
  ["01", "Gouvernance", ["Statuts", "PV d'assemblée générale", "PV de CA et de bureau", "Composition du bureau", "Règlement intérieur", "Identité (RNA, SIRET, récépissés)", "Déclarations en préfecture"]],
  ["02", "Pilotage et secrétariat", ["Calendrier", "Comptes rendus de réunion", "Feuilles de route", "Courriers"]],
  ["03", "Trésorerie", ["Banque", "Comptes annuels et budgets", "Reçus fiscaux", "Factures", "Dons et subventions", "Ressources étrangères"]],
  ["04", "Salariés et bénévoles", ["Contrats et avenants", "Bulletins de paie", "URSSAF et déclarations", "Bénévoles"]],
  ["05", "Bâtiment et sécurité", ["Propriété et baux", "Assurances", "Plans", "Sécurité ERP", "Contrats (énergie, téléphonie, entretien)", "Travaux et projets"]],
  ["06", "École", ["Inscriptions", "Règlement intérieur", "Sécurité des enfants", "Déclarations (accueil de mineurs)"]],
  ["07", "Événements", ["Aïd", "Ramadhan", "Manifestations sur la voie publique", "Réservations de salles", "Autres"]],
  ["08", "Relations extérieures", ["Mairie", "Préfecture", "Fédérations", "Partenaires"]],
  ["09", "Communication", ["Logos et chartes", "Affiches", "Présentations"]],
  ["10", "Accès restreint", ["Pièces d'identité", "Signatures", "Autres données sensibles"]],
];
const prochain = (c) => { if (!c.dernier) return ""; const x = new Date(c.dernier + "T12:00:00"); x.setMonth(x.getMonth() + (Number(c.periodicite) || 12)); return x.toISOString().slice(0, 10); };
const effectif = (n) => (Number(n.places) || 0) + Math.floor((Number(n.bancs) || 0) / 0.5) + Math.floor((Number(n.surface) || 0) * 2);
const nomCat = (c) => { const x = CATEGORIES.find((k) => k[0] === c); return x ? `${x[0]} ${x[1]}` : "99 Divers"; };

const PROFILS = {
  complete: { nom: "Complète", filtre: () => true, outils: true },
  prefecture: { nom: "Contrôle préfectoral", filtre: (d) => d.categorie === "01" || (d.categorie === "03" && /Comptes|Ressources|Dons/.test(d.sous)) || (d.categorie === "08" && d.sous === "Préfecture"), outils: false },
  commission: { nom: "Commission de sécurité", filtre: (d) => d.categorie === "05" && /Sécurité|Plans|Assurances/.test(d.sous), outils: false, registreErp: true },
  recus: { nom: "Contrôle des reçus fiscaux", filtre: (d) => d.categorie === "03" && /Reçus|Banque|Comptes/.test(d.sous), outils: false, registreRecus: true },
  passation: { nom: "Passation de bureau", filtre: () => true, outils: true },
};

const propre = (s) => String(s || "").replace(/[\\/:*?"<>|]+/g, "-").replace(/\s+/g, " ").trim().slice(0, 90) || "sans titre";
const csv = (lignes) => "﻿" + lignes.map((l) => l.map((v) => { const t = String(v ?? ""); return /[;"\n\r]/.test(t) ? `"${t.replace(/"/g, '""')}"` : t; }).join(";")).join("\r\n");
const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);
const jour = (d = new Date()) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;

// lireDoc(id) → Buffer ; exportsOutils : [{nom, ecrire(dossier)}] ; renvoie {dossier, fichiers}
function exporterArchive({ donnees, lireDoc, cible, profil, restreint, exportsOutils = [] }) {
  const P = PROFILS[profil]; if (!P) throw new Error("Profil inconnu.");
  const d = donnees, asso = d.asso || {};
  const racine = path.join(cible, propre(`Archive ${asso.nom || "association"} - ${P.nom} - ${jour()}`));
  if (fs.existsSync(racine)) throw new Error("Une archive du même jour existe déjà dans ce dossier.");
  fs.mkdirSync(racine, { recursive: true });
  const ecrits = [];
  const ecrire = (rel, contenu) => { const p = path.join(racine, rel); fs.mkdirSync(path.dirname(p), { recursive: true }); fs.writeFileSync(p, contenu); ecrits.push(rel); };

  // Documents
  // Les contrôles (préfecture, sécurité, reçus) ne reçoivent pas la Bibliothèque (brouillons, documents de travail)
  const docs = d.documents.filter((x) => P.filtre(x) && (P.outils || !x.biblio) && (restreint || (!x.restreint && x.categorie !== "10")));
  const pris = new Set();
  for (const x of docs.sort((a, b) => String(a.date).localeCompare(String(b.date)))) {
    let rel = path.join(propre(nomCat(x.categorie)), x.sous ? propre(x.sous) : "", propre((x.date ? x.date + " - " : "") + x.titre) + (x.ext ? "." + x.ext : ""));
    for (let k = 2; pris.has(rel.toLowerCase()); k++) rel = rel.replace(/(\.[^.]+)?$/, ` (${k})$1`);
    pris.add(rel.toLowerCase()); ecrire(rel, lireDoc(x.id)); x._rel = rel;
  }

  // Registres (CSV lisibles dans Excel)
  ecrire(path.join("00 Registres", "Fiche de l'association.csv"), csv([["Champ", "Valeur"], ...Object.entries(asso).filter(([k]) => k !== "logo").map(([k, v]) => [k, v])]));
  if (P.registreErp || P.outils) {
    ecrire(path.join("00 Registres", "Registre de sécurité - contrôles.csv"), csv([["Contrôle", "Dernier contrôle", "Périodicité (mois)", "Prochain", "Prestataire", "Résultat", "Observations levées", "Observations"],
      ...(d.erp.controles || []).filter((c) => c.actif !== false).map((c) => [c.nom, c.dernier, c.periodicite, prochain(c), c.prestataire, c.resultat, c.leve ? "oui" : "non", c.observations])]));
    ecrire(path.join("00 Registres", "Registre de sécurité - rondes.csv"), csv([["Date", "Par", "Points vérifiés", "Anomalies"], ...(d.erp.rondes || []).map((r) => [r.le, r.par, r.ok, r.anomalies])]));
    ecrire(path.join("00 Registres", "Établissement (effectif).csv"), csv([["Niveau", "Places assises", "Bancs (m)", "Surface sans sièges (m²)", "Effectif"], ...(d.erp.niveaux || []).map((n) => [n.nom, n.places, n.bancs, n.surface, effectif(n)])]));
  }
  if (P.registreRecus || P.outils) {
    ecrire(path.join("00 Registres", "Registre des reçus fiscaux.csv"), csv([["Numéro", "Date du don", "Donateur", "Adresse", "Montant", "Mode", "Nature", "Émis le", "Annulé", "Motif"],
      ...d.recus.liste.map((r) => [r.numero, r.date_don, r.donateur_nom, r.donateur_adresse, String(r.montant).replace(".", ","), r.mode, r.nature, r.emis_le.slice(0, 10), r.annule ? "oui" : "", r.motif])]));
  }
  if (P.outils) {
    ecrire(path.join("00 Registres", "Échéances.csv"), csv([["Date", "Échéance", "Catégorie", "Faite"], ...(d.echeances || []).map((e) => [e.date, e.titre, e.categorie, e.faite ? "oui" : ""])]));
    ecrire(path.join("00 Registres", "Journal des actions.csv"), csv([["Le", "Action"], ...(d.journal || []).map((j) => [j.le, j.action])]));
    for (const o of exportsOutils) { const dos = path.join(racine, "11 Outils en ligne", propre(o.nom)); fs.mkdirSync(dos, { recursive: true });
      for (const f of o.ecrire(dos)) ecrits.push(path.relative(racine, f)); }
  }

  // Sommaire et manifeste
  const lignes = ecrits.map((rel) => ({ rel, h: crypto.createHash("sha256").update(fs.readFileSync(path.join(racine, rel))).digest("hex") }));
  ecrire("MANIFESTE_SHA256.txt", "Empreintes SHA-256 des fichiers de l'archive (pour vérifier qu'aucun n'a été modifié).\r\n\r\n" + lignes.map((l) => `${l.h}  ${l.rel.replace(/\\/g, "/")}`).join("\r\n") + "\r\n");
  const groupes = new Map(); for (const l of lignes) { const g = l.rel.split(path.sep)[0]; if (!groupes.has(g)) groupes.set(g, []); groupes.get(g).push(l.rel); }
  ecrire("00_SOMMAIRE.html", `<!doctype html><html lang="fr"><meta charset="utf-8"><title>Archive ${esc(asso.nom)}</title>
<style>body{font:15px/1.5 system-ui,sans-serif;max-width:900px;margin:30px auto;padding:0 16px;color:#14201e}h1{font-size:24px}h2{font-size:17px;margin-top:22px;border-bottom:1px solid #ddd}li{margin:2px 0}a{color:#0b3b36}.m{color:#667}</style>
<h1>Archive « ${esc(P.nom)} » — ${esc(asso.nom || "Association")}</h1>
<p class="m">Créée le ${new Date().toLocaleString("fr-FR")} par le logiciel Coffre. ${ecrits.length} fichier(s). Ces fichiers sont en clair : rangez cette archive en lieu sûr.
L'empreinte de chaque fichier est dans MANIFESTE_SHA256.txt.</p>
${[...groupes.entries()].map(([g, l]) => `<h2>${esc(g)}</h2><ul>${l.map((r) => `<li><a href="${esc(r.replace(/\\/g, "/").split("/").map(encodeURIComponent).join("/"))}">${esc(r.split(path.sep).slice(1).join(" / ") || r)}</a></li>`).join("")}</ul>`).join("")}
</html>`);
  return { dossier: racine, fichiers: ecrits.length };
}

module.exports = { exporterArchive, CATEGORIES, PROFILS, csv };
