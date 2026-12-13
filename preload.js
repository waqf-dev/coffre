// Pont entre la fenêtre et le Coffre : seules ces fonctions sont accessibles à l'interface.
"use strict";
const { contextBridge, ipcRenderer } = require("electron");
const appel = (canal) => async (...a) => { const r = await ipcRenderer.invoke(canal, ...a); if (!r.ok) throw new Error(r.erreur); return r.v; };
const API = {};
for (const c of ["etat", "creer", "deverrouiller", "verrouiller", "choisirRacine", "outils", "ajouterOutil", "modifierOutil", "retirerOutil", "connecter",
  "validerCode", "sauvegarder", "sauvegardes", "lire", "exporter", "changerMdp", "ouvrirDossier"]) API[c] = appel(c);
API.surProgression = (fn) => ipcRenderer.on("progression", (_e, p) => fn(p));
API.surMaj = (fn) => ipcRenderer.on("maj", () => fn());
contextBridge.exposeInMainWorld("coffre", API);
