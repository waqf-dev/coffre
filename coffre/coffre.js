// Le Coffre : un dossier sur l'ordinateur, protégé par un mot de passe maître.
//   <racine>/coffre.json                 réglages (outils, adresses) ; secrets de connexion chiffrés
//   <racine>/<Nom de l'outil>/AAAA-MM-JJ_HHhMM.coffre   une sauvegarde chiffrée (toutes les tables lues)
"use strict";
const fs = require("node:fs");
const path = require("node:path");
const crypto = require("node:crypto");
const { deriverCle, chiffrer, dechiffrer } = require("./chiffre");
const SB = require("./supabase");
const { OUTILS } = require("./outils");
const { Donnees } = require("./donnees");

const GARDER = 30;
const dossierDe = (o) => (o.nom || o.type).replace(/[\\/:*?"<>|.]+/g, "-").trim().slice(0, 60) || o.id;
const horodatage = (d = new Date()) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}_${String(d.getHours()).padStart(2, "0")}h${String(d.getMinutes()).padStart(2, "0")}`;

class Coffre {
  constructor(racine) { this.racine = racine; this.cle = null; this.conf = null; this.sessions = new Map(); this.donnees = null; }
  _ouvrirDonnees() { this.donnees = new Donnees(this.racine, this.cle); this.donnees.charger(); }
  get fichierConf() { return path.join(this.racine, "coffre.json"); }
  existe() { return fs.existsSync(this.fichierConf); }
  ouvert() { return !!this.cle; }
  _ecrireConf() { const t = this.fichierConf + ".tmp"; fs.writeFileSync(t, JSON.stringify(this.conf, null, 2)); fs.renameSync(t, this.fichierConf); }

  async creer(mdp) {
    if (this.existe()) throw new Error("Un Coffre existe déjà dans ce dossier.");
    if (String(mdp || "").length < 10) throw new Error("Mot de passe maître trop court (10 caractères minimum).");
    fs.mkdirSync(this.racine, { recursive: true });
    const sel = crypto.randomBytes(16);
    this.cle = await deriverCle(mdp, sel);
    this.conf = { v: 1, sel: sel.toString("base64"), verif: chiffrer(this.cle, { coffre: true }).toString("base64"), garder: GARDER, outils: [], cree_le: new Date().toISOString() };
    this._ecrireConf(); this._ouvrirDonnees();
  }
  async deverrouiller(mdp) {
    const conf = JSON.parse(fs.readFileSync(this.fichierConf, "utf8"));
    const cle = await deriverCle(mdp, Buffer.from(conf.sel, "base64"));
    try { dechiffrer(cle, Buffer.from(conf.verif, "base64")); } catch (e) { throw new Error("Mot de passe maître incorrect."); }
    this.cle = cle; this.conf = conf; this._ouvrirDonnees();
  }
  verrouiller() { this.cle = null; this.conf = null; this.donnees = null; this.sessions.clear(); }
  _exiger() { if (!this.cle) throw new Error("Coffre verrouillé."); }

  // ---------------------------------------------------------------- Outils
  outils() { this._exiger(); return this.conf.outils.map(({ secret, ...o }) => ({ ...o, connecte: !!secret, type_nom: OUTILS[o.type]?.nom || o.type })); }
  _outil(id) { const o = this.conf.outils.find((x) => x.id === id); if (!o) throw new Error("Outil introuvable."); return o; }
  async ajouterOutil({ type, nom, site, url, cle }) {
    this._exiger();
    if (!OUTILS[type]) throw new Error("Type d'outil inconnu.");
    nom = String(nom || "").trim() || OUTILS[type].nom;
    if (this.conf.outils.some((o) => dossierDe(o).toLowerCase() === dossierDe({ nom }).toLowerCase())) throw new Error("Un outil porte déjà ce nom : choisissez-en un autre.");
    let p = { site: site || "", url: (url || "").trim().replace(/\/+$/, ""), cle: (cle || "").trim() };
    if (!p.url && site) p = { ...p, ...(await SB.detecterProjet(site)) };
    if (!/^https:\/\/[a-z0-9]{20}\.supabase\.co$/.test(p.url || "")) throw new Error("Adresse du projet introuvable : indiquez l'adresse Supabase (https://xxxx.supabase.co) et la clé publiable.");
    if (!p.cle) throw new Error("Clé publiable manquante.");
    if (/secret|service_role/i.test(p.cle)) throw new Error("Il faut la clé PUBLIABLE, jamais la clé secrète.");
    const o = { id: crypto.randomUUID(), type, nom, site: p.site || "", url: p.url, cle: p.cle, cree_le: new Date().toISOString(), derniere: null };
    this.conf.outils.push(o); this._ecrireConf();
    return { ...o };
  }
  modifierOutil(id, { nom, site }) {
    this._exiger(); const o = this._outil(id); const ancien = path.join(this.racine, dossierDe(o));
    if (site !== undefined) {
      const s = String(site || "").trim().replace(/\/+$/, "").replace(/^(?!https?:\/\/)(?=.)/, "https://");
      if (s && !/^https:\/\/[^\s/]+/.test(s)) throw new Error("Adresse du site invalide (https://…).");
      o.site = s; if (nom === undefined) { this._ecrireConf(); return; }
    }
    const n = String(nom || "").trim(); if (!n) throw new Error("Nom obligatoire.");
    if (this.conf.outils.some((x) => x.id !== id && dossierDe(x).toLowerCase() === dossierDe({ nom: n }).toLowerCase())) throw new Error("Un outil porte déjà ce nom.");
    o.nom = n; const nouveau = path.join(this.racine, dossierDe(o));
    if (fs.existsSync(ancien) && ancien !== nouveau) fs.renameSync(ancien, nouveau);
    this._ecrireConf();
  }
  retirerOutil(id) { this._exiger(); this.conf.outils = this.conf.outils.filter((o) => o.id !== id); this.sessions.delete(id); this._ecrireConf(); }

  _garderSecret(o, s) {
    o.secret = chiffrer(this.cle, { renouv: s.renouv }).toString("base64");
    this.sessions.set(o.id, s); this._ecrireConf();
  }
  async connecter(id, identifiant, mdp) {
    this._exiger(); const o = this._outil(id);
    const r = await SB.connexion(o.url, o.cle, OUTILS[o.type].email(identifiant), mdp);
    if (r.mfa) { this.sessions.set(id, { ...r.session, attenteCode: true }); return { code: true }; }
    this._garderSecret(o, r.session); return { code: false };
  }
  async validerCode(id, code) {
    this._exiger(); const o = this._outil(id); const s = this.sessions.get(id);
    if (!s || !s.attenteCode) throw new Error("Reconnectez-vous d'abord.");
    this._garderSecret(o, await SB.verifierCode(o.url, o.cle, s, code)); return true;
  }
  async _acces(o) {
    let s = this.sessions.get(o.id);
    if (s && !s.attenteCode && s.expire > Date.now()) return s.acces;
    if (!o.secret) throw new Error("Outil non connecté : cliquez « Se connecter ».");
    const { renouv } = dechiffrer(this.cle, Buffer.from(o.secret, "base64"));
    s = await SB.renouveler(o.url, o.cle, renouv);
    this._garderSecret(o, s);      // le jeton de renouvellement change à chaque usage
    return s.acces;
  }

  // ---------------------------------------------------------------- Sauvegardes
  async sauvegarder(id, progression = () => {}) {
    this._exiger(); const o = this._outil(id); const def = OUTILS[o.type];
    const debut = new Date();
    try {
      const acces = await this._acces(o);
      const tables = {}, notes = {};
      for (const [i, t] of def.tables.entries()) {
        progression({ outil: id, table: t, i: i + 1, n: def.tables.length });
        const r = await SB.lireTable(o.url, o.cle, await this._acces(o), t, def.ordre[t]);
        if (r.lignes) tables[t] = r.lignes; else notes[t] = r.absente || r.refus;
      }
      if (!Object.values(tables).some((l) => l.length) && Object.keys(notes).length === def.tables.length) throw new Error("Aucune table lisible : ce compte n'a pas les droits d'administration.");
      const comptes = def.comptes ? await SB.rpc(o.url, o.cle, acces, def.comptes) : null;
      const contenu = { coffre: 1, type: o.type, outil: o.nom, site: o.site, projet: o.url, le: debut.toISOString(), tables, notes, comptes };
      const dossier = path.join(this.racine, dossierDe(o)); fs.mkdirSync(dossier, { recursive: true });
      let nom = horodatage(debut) + ".coffre", k = 2;
      while (fs.existsSync(path.join(dossier, nom))) nom = horodatage(debut) + "-" + k++ + ".coffre";
      fs.writeFileSync(path.join(dossier, nom), chiffrer(this.cle, contenu));
      this._purger(dossier);
      const nb = Object.values(tables).reduce((s, l) => s + l.length, 0);
      o.derniere = { le: debut.toISOString(), ok: true, fichier: nom, lignes: nb, tables: Object.keys(tables).length, notes: Object.keys(notes).length };
      this._ecrireConf();
      return o.derniere;
    } catch (e) {
      o.derniere = { ...(o.derniere || {}), echec_le: debut.toISOString(), ok: false, erreur: e.message };
      this._ecrireConf(); throw e;
    }
  }
  _purger(dossier) {
    const f = fs.readdirSync(dossier).filter((x) => x.endsWith(".coffre")).sort();
    for (const x of f.slice(0, Math.max(0, f.length - (this.conf.garder || GARDER)))) fs.unlinkSync(path.join(dossier, x));
  }
  aJourAujourdhui(o) { const d = o.derniere && o.derniere.ok && new Date(o.derniere.le); const n = new Date(); return d && d.toDateString() === n.toDateString(); }
  sauvegardes(id) {
    this._exiger(); const d = path.join(this.racine, dossierDe(this._outil(id)));
    if (!fs.existsSync(d)) return [];
    return fs.readdirSync(d).filter((x) => x.endsWith(".coffre")).sort().reverse().map((x) => ({ fichier: x, taille: fs.statSync(path.join(d, x)).size }));
  }
  lire(id, fichier) {
    this._exiger(); const o = this._outil(id);
    if (!/^[\w-]+\.coffre$/.test(fichier)) throw new Error("Nom de fichier invalide.");
    return dechiffrer(this.cle, fs.readFileSync(path.join(this.racine, dossierDe(o), fichier)));
  }
  // Ouvrir un fichier .coffre copié d'ailleurs (même Coffre, donc même mot de passe maître)
  lireFichier(chemin) { this._exiger(); return dechiffrer(this.cle, fs.readFileSync(chemin)); }

  async changerMotDePasse(ancien, nouveau) {
    this._exiger();
    if (String(nouveau || "").length < 10) throw new Error("Mot de passe maître trop court (10 caractères minimum).");
    const conf = JSON.parse(fs.readFileSync(this.fichierConf, "utf8"));
    const verif = await deriverCle(ancien, Buffer.from(conf.sel, "base64"));
    try { dechiffrer(verif, Buffer.from(conf.verif, "base64")); } catch (e) { throw new Error("Mot de passe maître actuel incorrect."); }
    const sel = crypto.randomBytes(16), cle = await deriverCle(nouveau, sel);
    // Réchiffrer d'abord toutes les sauvegardes (fichiers .tmp), puis remplacer d'un coup
    const fichiers = [];
    for (const o of this.conf.outils) {
      const d = path.join(this.racine, dossierDe(o)); if (!fs.existsSync(d)) continue;
      for (const x of fs.readdirSync(d).filter((y) => y.endsWith(".coffre"))) {
        const p = path.join(d, x); fs.writeFileSync(p + ".tmp", chiffrer(cle, dechiffrer(this.cle, fs.readFileSync(p)))); fichiers.push(p);
      }
    }
    const outils = this.conf.outils.map((o) => (o.secret ? { ...o, secret: chiffrer(cle, dechiffrer(this.cle, Buffer.from(o.secret, "base64"))).toString("base64") } : o));
    const validerDonnees = this.donnees.rechiffrer(cle);
    for (const p of fichiers) fs.renameSync(p + ".tmp", p);
    validerDonnees();
    this.conf = { ...this.conf, sel: sel.toString("base64"), verif: chiffrer(cle, { coffre: true }).toString("base64"), outils };
    this.cle = cle; this._ecrireConf();
  }
}

module.exports = { Coffre, dossierDe };
