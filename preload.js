// Pont entre la fenêtre et le Coffre : seules ces fonctions sont accessibles à l'interface.
"use strict";
const { contextBridge, ipcRenderer, webUtils } = require("electron");
const appel = (canal) => async (...a) => { const r = await ipcRenderer.invoke(canal, ...a); if (!r.ok) throw new Error(r.erreur); return r.v; };
const API = {};
for (const c of ["etat", "creer", "deverrouiller", "verrouiller", "choisirRacine", "outils", "ajouterOutil", "modifierOutil", "retirerOutil", "connecter",
  "validerCode", "sauvegarder", "sauvegardes", "lire", "exporter", "ouvrirAdmin", "oublierConnexionAdmin", "donnees", "enregistrer", "emettreRecu", "annulerRecu",
  "ajouterDocuments", "ajouterFichiers", "modifierDocument", "supprimerDocument", "texteDocument", "contenuDocument", "ouvrirDocument", "enregistrerDocumentSous", "pdf", "archive", "copiesLogiciel",
  "changerMdp", "ouvrirDossier", "notifier", "majVerifier", "majInstaller", "majAuto"]) API[c] = appel(c);
// Fichiers glissés dans la fenêtre : chemin sur le disque (rangés ensuite, chiffrés, par le processus principal)
API.cheminDe = (f) => webUtils.getPathForFile(f);
API.surProgression = (fn) => ipcRenderer.on("progression", (_e, p) => fn(p));
API.surImport = (fn) => ipcRenderer.on("importation", (_e, p) => fn(p));
API.surMaj = (fn) => ipcRenderer.on("maj", () => fn());
API.surMajLogiciel = (fn) => ipcRenderer.on("majLogiciel", (_e, x) => fn(x));
contextBridge.exposeInMainWorld("coffre", API);
