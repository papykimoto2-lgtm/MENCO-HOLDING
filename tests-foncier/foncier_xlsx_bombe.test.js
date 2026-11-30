/* Lecteur .xlsx : plafonds anti « bombe de décompression ». Un classeur qui annonce peu mais contient beaucoup est refusé SANS saturer la mémoire. */
const { test, after } = require('node:test');
const assert = require('node:assert/strict');
const zlib = require('node:zlib');
const { ouvrirApp, fermerNavigateur } = require('../tests-compta/harness');
after(fermerNavigateur);
/* ZIP minimal (une partie par entrée, compression deflate brute) ; `annonce` = taille décompressée écrite dans les en-têtes (peut mentir). */
function zip(entrees) {
  const loc = [], cen = []; let off = 0;
  entrees.forEach((e) => {
    const nom = Buffer.from(e.nom), data = e.meth === 0 ? e.contenu : zlib.deflateRawSync(e.contenu), usz = e.annonce !== undefined ? e.annonce : e.contenu.length;
    const h = Buffer.alloc(30); h.writeUInt32LE(0x04034b50, 0); h.writeUInt16LE(20, 4); h.writeUInt16LE(e.meth === 0 ? 0 : 8, 8); h.writeUInt32LE(data.length, 18); h.writeUInt32LE(usz, 22); h.writeUInt16LE(nom.length, 26);
    const c = Buffer.alloc(46); c.writeUInt32LE(0x02014b50, 0); c.writeUInt16LE(20, 4); c.writeUInt16LE(20, 6); c.writeUInt16LE(e.meth === 0 ? 0 : 8, 10); c.writeUInt32LE(data.length, 20); c.writeUInt32LE(usz, 24); c.writeUInt16LE(nom.length, 28); c.writeUInt32LE(off, 42);
    loc.push(h, nom, data); cen.push(c, nom); off += 30 + nom.length + data.length;
  });
  const cd = Buffer.concat(cen), fin = Buffer.alloc(22); fin.writeUInt32LE(0x06054b50, 0); fin.writeUInt16LE(entrees.length, 8); fin.writeUInt16LE(entrees.length, 10); fin.writeUInt32LE(cd.length, 12); fin.writeUInt32LE(off, 16);
  return Buffer.concat([...loc, cd, fin]).toString('base64');
}
const Mo = 1024 * 1024;
const lire = async (page, b64) => page.evaluate(async (b) => {
  const bin = atob(b), u = new Uint8Array(bin.length); for (let i = 0; i < bin.length; i++) u[i] = bin.charCodeAt(i);
  const t0 = performance.now(); let err = ''; try { await fonXlsxLire(u.buffer); } catch (e) { err = e.message; } return { err, ms: Math.round(performance.now() - t0) };
}, b64);
test('bombe : 40 Mo réels annoncés pour 1 Ko → refusé, vite, avant de saturer la mémoire', async () => {
  const app = await ouvrirApp();
  try {
    const r = await lire(app.page, zip([{ nom: 'xl/workbook.xml', contenu: Buffer.alloc(40 * Mo), annonce: 1000 }]));
    assert.match(r.err, /Classeur anormal \(partie plus volumineuse que la taille annoncée\)/); assert.ok(r.ms < 5000, 'trop lent : ' + r.ms + ' ms');
  } finally { await app.fermer(); }
});
test('plafonds : partie annoncée à plus de 30 Mo, total annoncé à plus de 100 Mo, taille réelle supérieure d\'un octet à l\'annonce, trop de parties', async () => {
  const app = await ouvrirApp();
  try {
    const grosse = await lire(app.page, zip([{ nom: 'xl/workbook.xml', contenu: Buffer.from('x'), annonce: 31 * Mo }]));
    const total = await lire(app.page, zip(['a', 'b', 'c', 'd', 'e'].map((n) => ({ nom: 'xl/' + n + '.xml', contenu: Buffer.from('x'), annonce: 25 * Mo }))));
    const unOctet = await lire(app.page, zip([{ nom: 'xl/workbook.xml', contenu: Buffer.from('<a>xxxxxxxxxxxxxxxxxxxx</a>'), annonce: 10 }]));
    const stocke = await lire(app.page, zip([{ nom: 'xl/workbook.xml', meth: 0, contenu: Buffer.from('<a>xxxxxxxxxxxxxxxxxxxx</a>'), annonce: 10 }]));
    assert.match(grosse.err, /partie trop volumineuse/); assert.match(total.err, /taille totale annoncée/); assert.match(unOctet.err, /plus volumineuse que la taille annoncée/); assert.match(stocke.err, /plus volumineuse que la taille annoncée/);
  } finally { await app.fermer(); }
});
test('un classeur honnête volumineux n\'est pas refusé pour sa taille (la lecture échoue plus loin, sur le contenu)', async () => {
  const app = await ouvrirApp();
  try {
    const r = await lire(app.page, zip([{ nom: 'xl/workbook.xml', contenu: Buffer.alloc(5 * Mo) }]));
    assert.doesNotMatch(r.err, /Classeur anormal/); assert.match(r.err, /XML illisible|pas un classeur/);
  } finally { await app.fermer(); }
});
