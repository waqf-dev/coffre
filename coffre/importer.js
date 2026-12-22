// Import groupé de documents à partir d'une liste (fichier JSON local), rangés chiffrés comme un ajout à la main.
// Liste : { racine, profil?: {salaries, enfants…}, fichiers: [{ rel, categorie, sous, titre?, date?, piece?, biblio?, restreint? }] }
// Un contenu déjà présent dans le Coffre (même empreinte) n'est pas ajouté une seconde fois : on peut relancer sans risque.
"use strict";
const fs = require("node:fs");
const path = require("node:path");
const crypto = require("node:crypto");

async function importerListe(donnees, fichierListe, progression = () => {}) {
  const liste = JSON.parse(fs.readFileSync(fichierListe, "utf8").replace(/^﻿/, ""));
  if (!liste.racine || !Array.isArray(liste.fichiers)) throw new Error("Liste d'import illisible.");
  const racine = path.resolve(liste.racine), n = liste.fichiers.length;
  const vus = new Set(donnees.tout().documents.map((d) => d.sha256));
  const bilan = { ajoutes: 0, presents: 0, erreurs: [] };
  let i = 0;
  for (const f of liste.fichiers) {
    i++;
    try {
      const p = path.resolve(racine, f.rel);
      if (!p.startsWith(racine + path.sep)) throw new Error("hors du dossier à importer");
      const contenu = fs.readFileSync(p), h = crypto.createHash("sha256").update(contenu).digest("hex");
      if (vus.has(h)) bilan.presents++;
      else { donnees.ajouterDocument(p, { ...f, chemin: f.rel }, { differer: true }); vus.add(h); bilan.ajoutes++; }
    } catch (e) { bilan.erreurs.push(`${f.rel} : ${e.message}`); }
    // Index enregistré par paquets ; la main est rendue à la fenêtre pour afficher l'avancement
    if (i % 20 === 0 || i === n) { donnees.valider(); progression({ i, n }); await new Promise((ok) => setImmediate(ok)); }
  }
  // Situation de l'association (salariés, école…) : complétée seulement si elle n'a jamais été renseignée
  if (liste.profil) {
    const a = donnees.tout().asso, profil = { ...liste.profil, ...(a.profil || {}) };
    donnees.enregistrer("asso", { ...a, profil }, "Situation de l'association complétée à l'import");
  }
  return bilan;
}

module.exports = { importerListe };
