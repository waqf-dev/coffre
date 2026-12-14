// Texte d'un document (PDF, Word .docx, texte), pour vérifier son contenu et y retrouver sa date.
// Un PDF scanné (images seules) n'a pas de texte : la vérification indique alors qu'elle est impossible.
"use strict";
const zlib = require("zlib");
const path = require("path");

const MAX = 400000; // caractères gardés au plus

// Lit un fichier dans une archive zip (format des .docx) sans dépendance
function lireZip(buf, nom) {
  let fin = -1;
  for (let i = buf.length - 22; i >= Math.max(0, buf.length - 65557); i--) if (buf.readUInt32LE(i) === 0x06054b50) { fin = i; break; }
  if (fin < 0) return null;
  const nb = buf.readUInt16LE(fin + 10); let p = buf.readUInt32LE(fin + 16);
  for (let k = 0; k < nb && p + 46 <= buf.length; k++) {
    if (buf.readUInt32LE(p) !== 0x02014b50) return null;
    const methode = buf.readUInt16LE(p + 10), taille = buf.readUInt32LE(p + 20), ln = buf.readUInt16LE(p + 28), le = buf.readUInt16LE(p + 30), lc = buf.readUInt16LE(p + 32);
    const local = buf.readUInt32LE(p + 42), n = buf.toString("utf8", p + 46, p + 46 + ln);
    if (n === nom) {
      const d = local + 30 + buf.readUInt16LE(local + 26) + buf.readUInt16LE(local + 28), brut = buf.subarray(d, d + taille);
      return methode === 0 ? brut : methode === 8 ? zlib.inflateRawSync(brut) : null;
    }
    p += 46 + ln + le + lc;
  }
  return null;
}

const entites = (t) => t.replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&quot;/g, '"').replace(/&apos;/g, "'").replace(/&#(\d+);/g, (_, n) => String.fromCodePoint(+n)).replace(/&amp;/g, "&");

function texteDocx(buf) {
  const x = lireZip(buf, "word/document.xml"); if (!x) return "";
  return entites(x.toString("utf8").replace(/<w:tab\/>/g, " ").replace(/<\/w:p>|<w:br\/>/g, "\n").replace(/<[^>]+>/g, ""));
}

async function textePdf(buf) {
  const pdfjs = await import("pdfjs-dist/legacy/build/pdf.mjs");
  if (!pdfjs.GlobalWorkerOptions.workerSrc) pdfjs.GlobalWorkerOptions.workerSrc = require.resolve("pdfjs-dist/legacy/build/pdf.worker.mjs");
  const doc = await pdfjs.getDocument({ data: new Uint8Array(buf), isEvalSupported: false, disableFontFace: true, useSystemFonts: false, verbosity: 0 }).promise;
  let t = "";
  try {
    for (let i = 1; i <= doc.numPages && t.length < MAX; i++) {
      const page = await doc.getPage(i), c = await page.getTextContent();
      let y = null;
      for (const it of c.items) { if (!("str" in it)) continue; const ny = it.transform ? Math.round(it.transform[5]) : null; t += (y !== null && ny !== y ? "\n" : "") + it.str + (it.hasEOL ? "\n" : ""); y = ny; }
      t += "\n\n";
    }
  } finally { await doc.destroy(); }
  return { texte: t, pages: doc.numPages };
}

// → { texte, lisible, pages, format }
async function extraireTexte(contenu, nom) {
  const ext = path.extname(nom || "").slice(1).toLowerCase();
  let texte = "", pages = 0, format = ext;
  if (ext === "pdf") { const r = await textePdf(contenu); texte = r.texte; pages = r.pages; }
  else if (ext === "docx" || ext === "docm") texte = texteDocx(contenu);
  else if (["txt", "md", "csv", "html", "htm"].includes(ext)) texte = contenu.toString("utf8").replace(/<[^>]+>/g, " ");
  else return { texte: "", lisible: false, pages: 0, format, raison: "format" };
  texte = texte.replace(/ /g, " ").replace(/[ \t]+/g, " ").slice(0, MAX);
  const lettres = (texte.match(/[a-zà-ÿ]/gi) || []).length;
  return { texte, lisible: lettres > 80, pages, format, raison: lettres > 80 ? "" : "scan" };
}

module.exports = { extraireTexte, lireZip };
