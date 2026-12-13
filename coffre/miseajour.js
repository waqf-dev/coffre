// Mises à jour du logiciel sans réinstallation : à chaque ouverture puis toutes les 6 heures, le logiciel regarde la dernière
// version publiée sur GitHub (waqf-dev/coffre, onglet Releases).
//  · Windows : téléchargement en arrière-plan, installation à la fermeture (ou tout de suite avec « Redémarrer »).
//    Les données (dossier du Coffre) ne sont jamais touchées.
//  · Mac : tant que le logiciel n'est pas signé par Apple, macOS refuse l'installation automatique : le logiciel prévient
//    et ouvre la page de téléchargement (glisser la nouvelle version dans Applications).
"use strict";
const { app, shell } = require("electron");

const PAGE = "https://github.com/waqf-dev/coffre/releases/latest";
let au = null, envoyer = () => {}, etat = { statut: "inactif", version: null, message: "", progression: null };
const maj = (x) => { etat = { ...etat, ...x }; envoyer("majLogiciel", etat); };

function demarrer(env) {
  envoyer = env;
  if (!app.isPackaged) { etat = { statut: "dev", message: "Version de développement : pas de mise à jour automatique." }; return; }
  try { au = require("electron-updater").autoUpdater; } catch (e) { etat = { statut: "erreur", message: "Module de mise à jour absent." }; return; }
  au.autoDownload = process.platform !== "darwin";
  au.autoInstallOnAppQuit = true;
  au.on("checking-for-update", () => maj({ statut: "recherche", message: "Recherche d'une nouvelle version…" }));
  au.on("update-not-available", () => maj({ statut: "a_jour", version: null, message: "Le logiciel est à jour.", verifie_le: new Date().toISOString() }));
  au.on("update-available", (i) => maj({ statut: process.platform === "darwin" ? "a_telecharger" : "telechargement", version: i.version,
    message: process.platform === "darwin" ? `Version ${i.version} disponible : téléchargez-la et glissez-la dans Applications.` : `Version ${i.version} : téléchargement…` }));
  au.on("download-progress", (p) => maj({ progression: Math.round(p.percent) }));
  au.on("update-downloaded", (i) => maj({ statut: "prete", version: i.version, progression: 100, message: `Version ${i.version} prête : elle s'installera à la fermeture du logiciel.` }));
  au.on("error", (e) => maj({ statut: "erreur", message: "Mise à jour impossible pour l'instant (" + String(e && e.message || e).split("\n")[0].slice(0, 140) + ")." }));
  const v = () => au.checkForUpdates().catch(() => {});
  setTimeout(v, 8000); setInterval(v, 6 * 3600e3);
}
async function verifier() { if (!au) return etat; await au.checkForUpdates().catch((e) => maj({ statut: "erreur", message: String(e.message || e).slice(0, 160) })); return etat; }
function installer() {
  if (process.platform === "darwin" || etat.statut !== "prete") { shell.openExternal(PAGE); return "page"; }
  setImmediate(() => au.quitAndInstall(false, true)); return "redemarrage";
}

module.exports = { demarrer, verifier, installer, etat: () => etat };
