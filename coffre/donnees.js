// Données propres au logiciel (pas celles des outils en ligne) : fiche de l'association, diagnostic de conformité,
// registre de sécurité, reçus fiscaux, échéances, index des documents. Un seul fichier chiffré : <racine>/donnees.coffre,
// écrit de façon atomique ; une copie par jour dans <racine>/_Logiciel (30 gardées).
// Chaque document importé est chiffré à part : <racine>/_Documents/<id>.doc (le nom d'origine n'apparaît que dans l'index chiffré).
"use strict";
const fs = require("node:fs");
const path = require("node:path");
const crypto = require("node:crypto");
const { chiffrer, dechiffrer } = require("./chiffre");

const GARDER = 30;
const VIDE = () => ({
  v: 1,
  asso: { nom: "", sigle: "", regime: "1905", rna: "", siret: "", adresse: "", code_postal: "", ville: "", email: "", tel: "", couleur: "#0b3b36",
    president: "", tresorier: "", secretaire: "", exercice: "civil", qualite_cultuelle_le: "", signataire_recus: "",
    nom_usage: "", affiche_nom: "denomination", affiche_menu: "logo_nom", logo_fond: "blanc", accueil: "Assalamou Aleykoum" },
  diagnostic: { reponses: {}, le: null },
  erp: { niveaux: [], commission_derniere: "", controles: [], rondes: [] },
  recus: { liste: [] },
  echeances: [],
  modeles: {},
  documents: [],
  journal: [],
});

const jour = (d = new Date()) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;

class Donnees {
  constructor(racine, cle) { this.racine = racine; this.cle = cle; this.d = null; }
  get fichier() { return path.join(this.racine, "donnees.coffre"); }
  get dossierDocs() { return path.join(this.racine, "_Documents"); }
  get dossierCopies() { return path.join(this.racine, "_Logiciel"); }

  charger() {
    this.d = fs.existsSync(this.fichier) ? { ...VIDE(), ...dechiffrer(this.cle, fs.readFileSync(this.fichier)) } : VIDE();
    for (const [k, v] of Object.entries(VIDE())) if (typeof v === "object" && !Array.isArray(v) && v) this.d[k] = { ...v, ...(this.d[k] || {}) };
    return this.d;
  }
  _ecrire() {
    const t = this.fichier + ".tmp"; fs.writeFileSync(t, chiffrer(this.cle, this.d)); fs.renameSync(t, this.fichier);
    this.copieDuJour();
  }
  copieDuJour() {
    if (!fs.existsSync(this.fichier)) return;
    fs.mkdirSync(this.dossierCopies, { recursive: true });
    const cible = path.join(this.dossierCopies, jour() + ".coffre");
    fs.copyFileSync(this.fichier, cible);
    const l = fs.readdirSync(this.dossierCopies).filter((x) => /^\d{4}-\d\d-\d\d\.coffre$/.test(x)).sort();
    for (const x of l.slice(0, Math.max(0, l.length - GARDER))) fs.unlinkSync(path.join(this.dossierCopies, x));
  }
  copies() { return fs.existsSync(this.dossierCopies) ? fs.readdirSync(this.dossierCopies).filter((x) => x.endsWith(".coffre")).sort().reverse() : []; }

  tout() { return this.d; }
  // Remplace une section entière (asso, diagnostic, erp, echeances) ; les reçus et les documents ont leurs propres fonctions
  enregistrer(section, valeur, action) {
    if (!["asso", "diagnostic", "erp", "echeances", "modeles"].includes(section)) throw new Error("Section inconnue.");
    this.d[section] = valeur; this._noter(action || "Modification : " + section); this._ecrire(); return this.d[section];
  }
  _noter(action) { this.d.journal.unshift({ le: new Date().toISOString(), action: String(action).slice(0, 200) }); this.d.journal = this.d.journal.slice(0, 2000); }

  // ---------------------------------------------------------------- Reçus fiscaux : numérotation continue par année, sans trou
  emettreRecu(r) {
    const montant = Math.round(Number(r.montant) * 100) / 100;
    if (!(montant > 0)) throw new Error("Montant invalide.");
    if (!String(r.donateur_nom || "").trim()) throw new Error("Nom du donateur obligatoire.");
    if (!String(r.donateur_adresse || "").trim()) throw new Error("Adresse du donateur obligatoire sur un reçu fiscal.");
    if (r.contrepartie) throw new Error("Pas de reçu fiscal pour un paiement avec contrepartie (repas, mouton, cours, livre…).");
    if (!r.date_don || r.date_don > jour()) throw new Error("Date du don invalide.");
    const annee = r.date_don.slice(0, 4);
    const n = this.d.recus.liste.filter((x) => x.annee === annee).reduce((m, x) => Math.max(m, x.ordre), 0) + 1;
    const recu = { id: crypto.randomUUID(), annee, ordre: n, numero: `${annee}-${String(n).padStart(4, "0")}`, montant, date_don: r.date_don,
      mode: r.mode || "Espèces", nature: r.nature || "Numéraire", donateur_nom: r.donateur_nom.trim(), donateur_adresse: r.donateur_adresse.trim(),
      emis_le: new Date().toISOString(), annule: false, motif: "" };
    this.d.recus.liste.push(recu); this._noter(`Reçu fiscal ${recu.numero} émis (${montant} €)`); this._ecrire(); return recu;
  }
  annulerRecu(id, motif) {
    const r = this.d.recus.liste.find((x) => x.id === id); if (!r || r.annule) throw new Error("Reçu introuvable ou déjà annulé.");
    if (String(motif || "").trim().length < 3) throw new Error("Motif obligatoire.");
    r.annule = true; r.motif = motif.trim(); r.annule_le = new Date().toISOString(); this._noter(`Reçu fiscal ${r.numero} annulé : ${r.motif}`); this._ecrire(); return r;
  }

  // ---------------------------------------------------------------- Documents
  // differer : l'index n'est pas réécrit tout de suite (import groupé) ; appeler valider() ensuite
  valider() { this._ecrire(); }
  ajouterDocument(chemin, meta, { differer = false } = {}) {
    const contenu = fs.readFileSync(chemin);
    if (contenu.length > 200 * 1024 * 1024) throw new Error("Fichier trop gros (200 Mo au plus).");
    fs.mkdirSync(this.dossierDocs, { recursive: true });
    const id = crypto.randomUUID();
    const t = path.join(this.dossierDocs, id + ".doc.tmp");
    fs.writeFileSync(t, chiffrer(this.cle, { b: contenu.toString("base64") })); fs.renameSync(t, path.join(this.dossierDocs, id + ".doc"));
    const nom = path.basename(chemin);
    const doc = { id, nom, ext: path.extname(nom).slice(1).toLowerCase(), taille: contenu.length, sha256: crypto.createHash("sha256").update(contenu).digest("hex"),
      categorie: meta.categorie || "99", sous: meta.sous || "", titre: meta.titre || nom.replace(/\.[^.]+$/, ""), date: meta.date || "", echeance: meta.echeance || "",
      note: meta.note || "", restreint: !!meta.restreint, piece: meta.piece || "",
      biblio: !!meta.biblio && !meta.piece, chemin: meta.chemin || "", ajoute_le: new Date().toISOString() };
    this.d.documents.push(doc); this._noter(`Document ajouté : ${doc.titre}`); if (!differer) this._ecrire(); return doc;
  }
  modifierDocument(id, meta) {
    const doc = this.d.documents.find((x) => x.id === id); if (!doc) throw new Error("Document introuvable.");
    for (const k of ["categorie", "sous", "titre", "date", "echeance", "note", "restreint", "piece", "biblio"]) if (k in meta) doc[k] = k === "restreint" || k === "biblio" ? !!meta[k] : String(meta[k] || "");
    if (doc.piece) doc.biblio = false; // une pièce du dossier n'est jamais dans la Bibliothèque
    // Résultat de la dernière vérification du contenu (points trouvés ou non, version des règles)
    if ("verif" in meta) doc.verif = meta.verif && typeof meta.verif === "object" ? JSON.parse(JSON.stringify(meta.verif)) : null;
    this._noter(`Document modifié : ${doc.titre}`); this._ecrire(); return doc;
  }
  supprimerDocument(id) {
    const doc = this.d.documents.find((x) => x.id === id); if (!doc) return;
    this.d.documents = this.d.documents.filter((x) => x.id !== id);
    const f = path.join(this.dossierDocs, id + ".doc"); if (fs.existsSync(f)) fs.unlinkSync(f);
    this._noter(`Document supprimé : ${doc.titre}`); this._ecrire();
  }
  lireDocument(id) {
    const doc = this.d.documents.find((x) => x.id === id); if (!doc) throw new Error("Document introuvable.");
    return { doc, contenu: Buffer.from(dechiffrer(this.cle, fs.readFileSync(path.join(this.dossierDocs, id + ".doc"))).b, "base64") };
  }

  // Changement du mot de passe maître : tout est rechiffré avec la nouvelle clé (fichiers .tmp d'abord)
  rechiffrer(nouvelle) {
    const fichiers = [];
    if (fs.existsSync(this.dossierDocs)) for (const x of fs.readdirSync(this.dossierDocs).filter((y) => y.endsWith(".doc"))) {
      const p = path.join(this.dossierDocs, x); fs.writeFileSync(p + ".tmp", chiffrer(nouvelle, dechiffrer(this.cle, fs.readFileSync(p)))); fichiers.push(p);
    }
    for (const x of this.copies()) { const p = path.join(this.dossierCopies, x); fs.writeFileSync(p + ".tmp", chiffrer(nouvelle, dechiffrer(this.cle, fs.readFileSync(p)))); fichiers.push(p); }
    if (fs.existsSync(this.fichier)) { fs.writeFileSync(this.fichier + ".tmp", chiffrer(nouvelle, this.d)); fichiers.push(this.fichier); }
    return () => { for (const p of fichiers) fs.renameSync(p + ".tmp", p); this.cle = nouvelle; };
  }
}

module.exports = { Donnees, VIDE, jour };
