// Coffre : logiciel de bureau (Windows, Mac). Toutes les opérations sensibles (mot de passe maître, réseau, fichiers)
// se font ici ; la fenêtre n'a accès qu'aux fonctions exposées par preload.js.
"use strict";
const { app, BrowserWindow, ipcMain, dialog, shell, Menu } = require("electron");
const path = require("node:path");
const fs = require("node:fs");
const { Coffre } = require("./coffre/coffre");
const { OUTILS } = require("./coffre/outils");
const { exporter } = require("./coffre/export");

const REGLAGES = path.join(app.getPath("userData"), "emplacement.json");
const racineParDefaut = () => process.env.COFFRE_RACINE || path.join(app.getPath("documents"), "Coffre");
const lireRacine = () => { try { return JSON.parse(fs.readFileSync(REGLAGES, "utf8")).racine || racineParDefaut(); } catch (e) { return racineParDefaut(); } };
let coffre = new Coffre(lireRacine());
let fenetre = null, minuteur = null, enCours = false;

function creerFenetre() {
  fenetre = new BrowserWindow({
    width: 1240, height: 860, minWidth: 900, minHeight: 600, title: "Coffre", backgroundColor: "#fbf7ef",
    icon: path.join(__dirname, "icones", "icone.png"),
    webPreferences: { preload: path.join(__dirname, "preload.js"), contextIsolation: true, nodeIntegration: false, sandbox: true },
  });
  fenetre.loadFile(path.join(__dirname, "ui", "index.html"));
  // Aucun chargement de page extérieure dans la fenêtre : les liens s'ouvrent dans le navigateur
  fenetre.webContents.setWindowOpenHandler(({ url }) => { if (/^https:\/\//.test(url)) shell.openExternal(url); return { action: "deny" }; });
  fenetre.webContents.on("will-navigate", (e) => e.preventDefault());
}
Menu.setApplicationMenu(null);
app.whenReady().then(creerFenetre);
app.on("window-all-closed", () => app.quit());

const envoyer = (canal, x) => { if (fenetre && !fenetre.isDestroyed()) fenetre.webContents.send(canal, x); };

// Sauvegarde automatique : une fois par jour et par outil, tant que le Coffre est ouvert (vérifié toutes les heures)
async function sauvegardesDuJour() {
  if (!coffre.ouvert() || enCours) return;
  enCours = true;
  try {
    for (const o of coffre.outils()) {
      if (!o.connecte || coffre.aJourAujourdhui(o) || (o.derniere && o.derniere.echec_le && Date.now() - new Date(o.derniere.echec_le) < 3600e3)) continue;
      try { await coffre.sauvegarder(o.id, (p) => envoyer("progression", p)); } catch (e) { /* noté dans l'outil */ }
      envoyer("maj", null);
    }
  } finally { enCours = false; envoyer("progression", null); }
}

const R = (fn) => async (_e, ...a) => { try { return { ok: true, v: await fn(...a) } } catch (e) { return { ok: false, erreur: e.message } } };
ipcMain.handle("etat", R(() => ({ existe: coffre.existe(), ouvert: coffre.ouvert(), racine: coffre.racine, version: app.getVersion(),
  types: Object.fromEntries(Object.entries(OUTILS).map(([k, v]) => [k, { nom: v.nom, aide: v.aide }])) })));
ipcMain.handle("creer", R(async (mdp) => { await coffre.creer(mdp); minuteur = setInterval(sauvegardesDuJour, 3600e3); }));
ipcMain.handle("deverrouiller", R(async (mdp) => { await coffre.deverrouiller(mdp); clearInterval(minuteur); minuteur = setInterval(sauvegardesDuJour, 3600e3); setTimeout(sauvegardesDuJour, 1500); }));
ipcMain.handle("verrouiller", R(() => { clearInterval(minuteur); coffre.verrouiller(); }));
ipcMain.handle("choisirRacine", R(async () => {
  if (coffre.ouvert()) throw new Error("Verrouillez d'abord le Coffre.");
  const r = await dialog.showOpenDialog(fenetre, { title: "Dossier du Coffre", properties: ["openDirectory", "createDirectory"] });
  if (r.canceled || !r.filePaths[0]) return coffre.racine;
  const p = path.basename(r.filePaths[0]).toLowerCase() === "coffre" || fs.existsSync(path.join(r.filePaths[0], "coffre.json")) ? r.filePaths[0] : path.join(r.filePaths[0], "Coffre");
  fs.mkdirSync(path.dirname(REGLAGES), { recursive: true }); fs.writeFileSync(REGLAGES, JSON.stringify({ racine: p }));
  coffre = new Coffre(p); return p;
}));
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
ipcMain.handle("changerMdp", R((a, n) => coffre.changerMotDePasse(a, n)));
ipcMain.handle("ouvrirDossier", R(() => shell.openPath(coffre.racine)));
