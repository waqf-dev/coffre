// Chiffrement des fichiers du Coffre : clé tirée du mot de passe maître (scrypt), AES-256-GCM, contenu compressé (gzip).
// Format d'un fichier : "CF1" (3 octets) | vecteur (12) | étiquette d'authenticité (16) | données chiffrées.
"use strict";
const crypto = require("node:crypto");
const zlib = require("node:zlib");

const PARAMS = { N: 2 ** 15, r: 8, p: 1, maxmem: 64 * 1024 * 1024 };
const MAGIQUE = Buffer.from("CF1");

function deriverCle(mdp, sel) {
  return new Promise((ok, ko) => crypto.scrypt(String(mdp).normalize("NFC"), sel, 32, PARAMS, (e, k) => (e ? ko(e) : ok(k))));
}
function chiffrer(cle, objet) {
  const iv = crypto.randomBytes(12);
  const c = crypto.createCipheriv("aes-256-gcm", cle, iv);
  const corps = Buffer.concat([c.update(zlib.gzipSync(Buffer.from(JSON.stringify(objet), "utf8"))), c.final()]);
  return Buffer.concat([MAGIQUE, iv, c.getAuthTag(), corps]);
}
function dechiffrer(cle, buf) {
  if (!Buffer.isBuffer(buf) || buf.length < 31 || !buf.subarray(0, 3).equals(MAGIQUE)) throw new Error("Fichier du Coffre illisible.");
  const d = crypto.createDecipheriv("aes-256-gcm", cle, buf.subarray(3, 15));
  d.setAuthTag(buf.subarray(15, 31));
  let clair;
  try { clair = Buffer.concat([d.update(buf.subarray(31)), d.final()]); } catch (e) { throw new Error("Mot de passe faux ou fichier abîmé."); }
  return JSON.parse(zlib.gunzipSync(clair).toString("utf8"));
}

module.exports = { deriverCle, chiffrer, dechiffrer };
