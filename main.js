// Coffre : logiciel de bureau (Windows, Mac) de l'association. Toutes les opérations sensibles (mot de passe maître, réseau,
// fichiers) se font ici ; la fenêtre n'a accès qu'aux fonctions exposées par preload.js.
"use strict";
const { app, BrowserWindow, ipcMain, dialog, shell, Menu, Notification } = require("electron");
const path = require("node:path");
const fs = require("node:fs");
const os = require("node:os");
const { Coffre } = require("./coffre/coffre");
const { OUTILS } = require("./coffre/outils");
const { exporter } = require("./coffre/export");
const { exporterArchive, CATEGORIES, PROFILS } = require("./coffre/archive");
const MAJ = require("./coffre/miseajour");
const { extraireTexte } = require("./coffre/texte");
const { importerListe } = require("./coffre/importer");

const REGLAGES = path.join(app.getPath("userData"), "emplacement.json");
const racineParDefaut = () => process.env.COFFRE_RACINE || path.join(app.getPath("documents"), "Coffre");
const lireRacine = () => { try { return JSON.parse(fs.readFileSync(REGLAGES, "utf8")).racine || racineParDefaut(); } catch (e) { return racineParDefaut(); } };
let coffre = new Coffre(lireRacine());
let fenetre = null, minuteur = null, enCours = false;
// « --importer=<liste.json> » : documents rangés dès que le Coffre est ouvert (mot de passe maître tapé par la personne)
const argImport = (argv) => { const a = argv.find((x) => x.startsWith("--importer=")); return a ? a.slice("--importer=".length) : null; };
let aImporter = argImport(process.argv);
async function importerSiDemande() {
  if (!aImporter || !coffre.ouvert()) return;
  const liste = aImporter; aImporter = null;
  let bilan;
  try { bilan = await importerListe(coffre.donnees, liste, (p) => envoyer("importation", p)); }
  catch (e) { bilan = { erreur: e.message }; }
  envoyer("importation", { fini: bilan });
}
const fenetresAdmin = new Map();

if (!app.requestSingleInstanceLock()) app.quit();
app.on("second-instance", (_e, argv) => { aImporter = argImport(argv) || aImporter; setTimeout(importerSiDemande, 300); if (fenetre) { if (fenetre.isMinimized()) fenetre.restore(); fenetre.focus(); } });

function creerFenetre() {
  fenetre = new BrowserWindow({
    width: 1320, height: 880, minWidth: 960, minHeight: 620, title: "Coffre", backgroundColor: "#eef1ef",
    icon: path.join(__dirname, "icones", "icone.png"),
    webPreferences: { preload: path.join(__dirname, "preload.js"), contextIsolation: true, nodeIntegration: false, sandbox: true },
  });
  fenetre.loadFile(path.join(__dirname, "ui", "index.html"));
  // Aucun chargement de page extérieure dans la fenêtre principale : les liens s'ouvrent dans le navigateur
  fenetre.webContents.setWindowOpenHandler(({ url }) => { if (/^https:\/\//.test(url)) shell.openExternal(url); return { action: "deny" }; });
  fenetre.webContents.on("will-navigate", (e) => e.preventDefault());
  fenetre.on("closed", () => { for (const w of fenetresAdmin.values()) if (!w.isDestroyed()) w.close(); });
}
Menu.setApplicationMenu(null);
app.whenReady().then(() => { creerFenetre(); MAJ.demarrer(envoyer); });
app.on("window-all-closed", () => app.quit());

const envoyer = (canal, x) => { if (fenetre && !fenetre.isDestroyed()) fenetre.webContents.send(canal, x); };

// Sauvegarde automatique : une fois par jour et par outil, tant que le Coffre est ouvert (vérifié toutes les heures)
async function sauvegardesDuJour() {
  if (!coffre.ouvert() || enCours) return;
  enCours = true;
  try {
    coffre.donnees.copieDuJour();
    for (const o of coffre.outils()) {
      if (!o.connecte || coffre.aJourAujourdhui(o) || (o.derniere && o.derniere.echec_le && Date.now() - new Date(o.derniere.echec_le) < 3600e3)) continue;
      try { await coffre.sauvegarder(o.id, (p) => envoyer("progression", p)); } catch (e) { /* noté dans l'outil */ }
      envoyer("maj", null);
    }
  } finally { enCours = false; envoyer("progression", null); }
}
function lancerMinuteur() { clearInterval(minuteur); minuteur = setInterval(sauvegardesDuJour, 3600e3); setTimeout(sauvegardesDuJour, 1500); }

const R = (fn) => async (_e, ...a) => { try { return { ok: true, v: await fn(...a) } } catch (e) { return { ok: false, erreur: e.message } } };
const exiger = () => { if (!coffre.ouvert()) throw new Error("Coffre verrouillé."); return coffre.donnees; };

ipcMain.handle("etat", R(() => ({ existe: coffre.existe(), ouvert: coffre.ouvert(), racine: coffre.racine, version: app.getVersion(), plateforme: process.platform,
  types: Object.fromEntries(Object.entries(OUTILS).map(([k, v]) => [k, { nom: v.nom, aide: v.aide }])),
  categories: CATEGORIES, profils: Object.fromEntries(Object.entries(PROFILS).map(([k, v]) => [k, v.nom])), maj: MAJ.etat() })));
ipcMain.handle("creer", R(async (mdp) => { await coffre.creer(mdp); lancerMinuteur(); setTimeout(importerSiDemande, 800); }));
ipcMain.handle("deverrouiller", R(async (mdp) => { await coffre.deverrouiller(mdp); lancerMinuteur(); setTimeout(importerSiDemande, 800); }));
ipcMain.handle("verrouiller", R(() => { clearInterval(minuteur); coffre.verrouiller(); for (const w of fenetresAdmin.values()) if (!w.isDestroyed()) w.close(); }));
ipcMain.handle("choisirRacine", R(async () => {
  if (coffre.ouvert()) throw new Error("Verrouillez d'abord le Coffre.");
  const r = await dialog.showOpenDialog(fenetre, { title: "Dossier du Coffre", properties: ["openDirectory", "createDirectory"] });
  if (r.canceled || !r.filePaths[0]) return coffre.racine;
  const p = path.basename(r.filePaths[0]).toLowerCase() === "coffre" || fs.existsSync(path.join(r.filePaths[0], "coffre.json")) ? r.filePaths[0] : path.join(r.filePaths[0], "Coffre");
  fs.mkdirSync(path.dirname(REGLAGES), { recursive: true }); fs.writeFileSync(REGLAGES, JSON.stringify({ racine: p }));
  coffre = new Coffre(p); return p;
}));

// ---- Outils en ligne
ipcMain.handle("outils", R(() => coffre.outils()));
ipcMain.handle("ajouterOutil", R((p) => coffre.ajouterOutil(p)));
ipcMain.handle("modifierOutil", R((id, p) => coffre.modifierOutil(id, p)));
ipcMain.handle("retirerOutil", R((id) => coffre.retirerOutil(id)));
ipcMain.handle("connecter", R((id, ident, mdp) => coffre.connecter(id, ident, mdp)));
ipcMain.handle("validerCode", R((id, code) => coffre.validerCode(id, code)));
ipcMain.handle("sauvegarder", R(async (id) => { if (enCours) throw new Error("Une sauvegarde est déjà en cours."); enCours = true; try { return await coffre.sauvegarder(id, (p) => envoyer("progression", p)); } finally { enCours = false; envoyer("progression", null); } }));
ipcMain.handle("sauvegardes", R((id) => coffre.sauvegardes(id)));
ipcMain.handle("lire", R((id, f) => coffre.lire(id, f)));
ipcMain.handle("exporter", R(async (id, f, formats) => {
  const r = await dialog.showOpenDialog(fenetre, { title: "Où enregistrer l'export (en clair) ?", properties: ["openDirectory", "createDirectory"] });
  if (r.canceled || !r.filePaths[0]) return null;
  const x = exporter(coffre.lire(id, f), r.filePaths[0], formats); shell.openPath(x.dossier); return x;
}));
// Espace d'administration de l'outil, dans une fenêtre à part : session propre à chaque outil, gardée d'une fois sur l'autre
// (on se connecte une fois sur le site de l'outil ; le Coffre ne voit ni ne garde ce mot de passe).
ipcMain.handle("ouvrirAdmin", R((id) => {
  exiger(); const o = coffre.outils().find((x) => x.id === id); if (!o) throw new Error("Outil introuvable.");
  if (!/^https:\/\//.test(o.site || "")) throw new Error("Adresse du site de l'outil inconnue : indiquez-la (bouton « Adresse du site »).");
  const w0 = fenetresAdmin.get(id); if (w0 && !w0.isDestroyed()) { w0.focus(); return; }
  const w = new BrowserWindow({ width: 1240, height: 860, title: o.nom, autoHideMenuBar: true, icon: path.join(__dirname, "icones", "icone.png"),
    webPreferences: { partition: "persist:outil-" + id, contextIsolation: true, nodeIntegration: false, sandbox: true } });
  const origine = new URL(o.site).origin;
  w.webContents.setWindowOpenHandler(({ url }) => { if (/^https:\/\//.test(url)) shell.openExternal(url); return { action: "deny" }; });
  w.webContents.on("will-navigate", (e, url) => { if (!url.startsWith(origine)) { e.preventDefault(); if (/^https:\/\//.test(url)) shell.openExternal(url); } });
  w.webContents.session.setPermissionRequestHandler((_wc, perm, ok) => ok(["clipboard-sanitized-write", "notifications"].includes(perm)));
  w.loadURL(o.site); fenetresAdmin.set(id, w); w.on("closed", () => fenetresAdmin.delete(id));
}));
ipcMain.handle("oublierConnexionAdmin", R(async (id) => { const { session } = require("electron"); await session.fromPartition("persist:outil-" + id).clearStorageData(); }));

// ---- Données locales (association, conformité, registre, reçus, échéances, documents)
ipcMain.handle("donnees", R(() => exiger().tout()));
ipcMain.handle("enregistrer", R((section, valeur, action) => exiger().enregistrer(section, valeur, action)));
ipcMain.handle("emettreRecu", R((r) => exiger().emettreRecu(r)));
ipcMain.handle("annulerRecu", R((id, motif) => exiger().annulerRecu(id, motif)));
ipcMain.handle("ajouterDocuments", R(async (meta) => {
  const D = exiger();
  const r = await dialog.showOpenDialog(fenetre, { title: "Documents à ranger dans le Coffre", properties: ["openFile", "multiSelections"] });
  if (r.canceled) return [];
  return r.filePaths.map((p) => D.ajouterDocument(p, meta));
}));
ipcMain.handle("ajouterFichiers", R((chemins, meta) => { const D = exiger(); return (chemins || []).filter((p) => typeof p === "string" && fs.existsSync(p) && fs.statSync(p).isFile()).map((p) => D.ajouterDocument(p, meta)); }));
ipcMain.handle("modifierDocument", R((id, meta) => exiger().modifierDocument(id, meta)));
ipcMain.handle("supprimerDocument", R((id) => exiger().supprimerDocument(id)));
// Texte du document (PDF, Word…), lu en mémoire pour la vérification : rien n'est écrit en clair sur le disque
// Contenu du document, pour l'afficher dans la visionneuse de vérification (en mémoire seulement)
ipcMain.handle("contenuDocument", R((id) => exiger().lireDocument(id).contenu));
ipcMain.handle("texteDocument", R(async (id) => { const { doc, contenu } = exiger().lireDocument(id); return extraireTexte(contenu, doc.nom); }));
// Ouvrir : copie EN CLAIR dans un dossier temporaire, effacée à la fermeture du logiciel
const TEMP = path.join(os.tmpdir(), "coffre-ouverts-" + process.pid);
app.on("will-quit", () => { try { fs.rmSync(TEMP, { recursive: true, force: true }); } catch (e) { /* rien */ } });
ipcMain.handle("ouvrirDocument", R(async (id) => {
  const { doc, contenu } = exiger().lireDocument(id);
  fs.mkdirSync(TEMP, { recursive: true });
  const p = path.join(TEMP, doc.id.slice(0, 8) + "-" + doc.nom.replace(/[\\/:*?"<>|]+/g, "-"));
  fs.writeFileSync(p, contenu); const e = await shell.openPath(p); if (e) throw new Error(e);
}));
ipcMain.handle("enregistrerDocumentSous", R(async (id) => {
  const { doc, contenu } = exiger().lireDocument(id);
  const r = await dialog.showSaveDialog(fenetre, { defaultPath: doc.nom }); if (r.canceled || !r.filePath) return null;
  fs.writeFileSync(r.filePath, contenu); return r.filePath;
}));

// ---- PDF (actes, reçus, affiches, registre) : la fenêtre fournit le HTML complet, rendu dans une fenêtre cachée sans réseau ni script
ipcMain.handle("pdf", R(async (html, nom, options = {}) => {
  exiger();
  const nomFichier = (nom || "document").replace(/[\\/:*?"<>|]+/g, "-") + ".pdf";
  // COFFRE_PDF_DOSSIER (tests automatiques seulement) : enregistre sans boîte de dialogue
  const r = process.env.COFFRE_PDF_DOSSIER ? { filePath: path.join(process.env.COFFRE_PDF_DOSSIER, nomFichier) } : await dialog.showSaveDialog(fenetre, { defaultPath: nomFichier, filters: [{ name: "PDF", extensions: ["pdf"] }] });
  if (r.canceled || !r.filePath) return null;
  const w = new BrowserWindow({ show: false, webPreferences: { sandbox: true, javascript: false, partition: "pdf-sans-reseau" } });
  w.webContents.session.webRequest.onBeforeRequest((d, ok) => ok({ cancel: !/^data:/.test(d.url) }));
  try {
    await w.loadURL("data:text/html;charset=utf-8," + encodeURIComponent(html));
    const pdf = await w.webContents.printToPDF({ pageSize: options.format || "A4", landscape: !!options.paysage, printBackground: true, margins: { marginType: "none" } });
    fs.writeFileSync(r.filePath, pdf);
  } finally { w.destroy(); }
  if (options.ranger) exiger().ajouterDocument(r.filePath, options.ranger);
  if (!process.env.COFFRE_PDF_DOSSIER) shell.openPath(r.filePath); return r.filePath;
}));

// ---- Archive universelle
ipcMain.handle("archive", R(async (profil, restreint) => {
  const D = exiger();
  const r = await dialog.showOpenDialog(fenetre, { title: "Où créer l'archive (en clair) ?", properties: ["openDirectory", "createDirectory"] });
  if (r.canceled || !r.filePaths[0]) return null;
  const exportsOutils = coffre.outils().filter((o) => o.derniere && o.derniere.fichier).map((o) => ({ nom: o.nom,
    ecrire: (dos) => { const x = exporter(coffre.lire(o.id, o.derniere.fichier), dos, ["xlsx"]); return x.fichiers.map((f) => path.join(x.dossier, f)); } }));
  const x = exporterArchive({ donnees: D.tout(), lireDoc: (id) => D.lireDocument(id).contenu, cible: r.filePaths[0], profil, restreint, exportsOutils });
  shell.openPath(x.dossier); return x;
}));
ipcMain.handle("copiesLogiciel", R(() => exiger().copies()));

ipcMain.handle("changerMdp", R((a, n) => coffre.changerMotDePasse(a, n)));
ipcMain.handle("ouvrirDossier", R(() => shell.openPath(coffre.racine)));
ipcMain.handle("notifier", R((titre, corps) => { if (Notification.isSupported()) new Notification({ title: titre, body: corps }).show(); }));

// ---- Mises à jour du logiciel
ipcMain.handle("majVerifier", R(() => MAJ.verifier()));
ipcMain.handle("majInstaller", R(() => MAJ.installer()));
ipcMain.handle("majAuto", R((oui) => MAJ.definirAuto(oui)));
