const { test, after } = require('node:test');
const assert = require('node:assert/strict');
const crypto = require('node:crypto');
const fs = require('node:fs');
const path = require('node:path');
const { ouvrirApp, fermerNavigateur } = require('./harness');
after(fermerNavigateur);

test('P7 : un code posé est en PBKDF2 avec échéance, vérifiable, et jamais en clair', async () => {
  const app = await ouvrirApp();
  try {
    const r = await app.page.evaluate(`(async function () {
      var rec = { id: 'x', code_acces: '123456', mot_de_passe: 'z' };
      await codeAccesPoser(rec, '48271936');
      var bon = await verifierCodeAcces('48271936', rec), mauvais = await verifierCodeAcces('48271937', rec);
      var salt = generateSalt(), vieux = { code_acces_hash: await hashPassword('111222', salt), code_acces_salt: salt };
      return { rec: rec, bon: bon, mauvais: mauvais, vieuxBon: await verifierCodeAcces('111222', vieux), vieuxMauvais: await verifierCodeAcces('111223', vieux), jours: Math.round((new Date(rec.code_expiration) - Date.now()) / 86400000) };
    })()`);
    assert.equal(r.rec.code_acces_algo, 'pbkdf2'); assert.equal(r.rec.code_acces_iter, 150000);
    assert.equal(r.rec.code_acces_hash, crypto.pbkdf2Sync('48271936', r.rec.code_acces_salt, 150000, 32, 'sha256').toString('hex'));
    assert.equal(r.rec.code_acces, undefined); assert.equal(r.rec.mot_de_passe, undefined);
    assert.ok(r.jours >= 179 && r.jours <= 181, 'échéance ~180 jours : ' + r.jours);
    assert.deepEqual([r.bon, r.mauvais, r.vieuxBon, r.vieuxMauvais], [true, false, true, false]);
  } finally { await app.fermer(); }
});

test('P6 : codes sans échéance détectés, échéance posée sur confirmation seulement', async () => {
  const app = await ouvrirApp();
  try {
    const r = await app.page.evaluate(`(async function () {
      window.toast = function () {}; window.hasRole = function () { return true; };
      DATA.clients = [{ id: 'c1', code_acces_hash: 'h', code_acces_salt: 's' }, { id: 'c2', code_acces_hash: 'h', code_acces_salt: 's', code_expiration: '2030-01-01T23:59:59Z', code_acces_algo: 'pbkdf2' }, { id: 'c3' }, { id: 'c4', _deleted: 'true', code_acces_hash: 'h' }];
      DATA.apporteurs = [{ id: 'a1', code_acces_hash: 'h', code_acces_salt: 's' }];
      DATA.af_operations = [{ id: 'o1', proprietaires: [{ id: 'p1', code_acces_hash: 'h', code_acces_salt: 's' }, { id: 'p2' }] }];
      var avant = secDiagnostic().filter(function (x) { return x.code === 'S11' || x.code === 'S12'; }).map(function (x) { return x.code + ':' + x.nb; });
      window.confirm = function () { return false; }; await secPoserEcheances(); var non = !!DATA.clients[0].code_expiration;
      window.confirm = function () { return true; }; await secPoserEcheances();
      var apres = secDiagnostic().filter(function (x) { return x.code === 'S11'; })[0].nb;
      return { avant: avant, non: non, c1: !!DATA.clients[0].code_expiration, c2: DATA.clients[1].code_expiration, c3: !!DATA.clients[2].code_expiration, a1: !!DATA.apporteurs[0].code_expiration, p1: !!DATA.af_operations[0].proprietaires[0].code_expiration, p2: !!DATA.af_operations[0].proprietaires[1].code_expiration, apres: apres };
    })()`);
    assert.deepEqual(r.avant, ['S11:3', 'S12:3']);
    assert.equal(r.non, false);
    assert.deepEqual([r.c1, r.c3, r.a1, r.p1, r.p2, r.apres], [true, false, true, true, false, 0]);
    assert.equal(r.c2, '2030-01-01T23:59:59Z', 'une échéance existante n\'est jamais écrasée');
  } finally { await app.fermer(); }
});

test('P10 : escJs neutralise l\'apostrophe dans onclick, Leaflet auto-hébergé, CSP couvre les médias', () => {
  const dir = path.join(__dirname, '..');
  const t = fs.readFileSync(path.join(dir, 'portail-unique.html'), 'utf8');
  const esc = eval('(' + t.match(/function esc\(s\)\{.*\}\n/)[0].replace('function esc', 'function') + ')');
  const escJs = new Function('esc', t.match(/function escJs\(s\)\{.*\}\n/)[0] + ';return escJs;')(esc);
  const evil = "x');alert(1);//\"<b>&";
  const dec = escJs(evil).replace(/&quot;/g, '"').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&amp;/g, '&');
  assert.equal(new Function("return '" + dec + "'")(), evil, 'la valeur ressort intacte sans sortir de la chaîne');
  assert.equal((t.match(/\\''\+esc\(/g) || []).length, 0, 'plus aucun onclick avec esc() seul');
  assert.ok(!/cdnjs\.cloudflare\.com\/ajax\/libs\/leaflet/.test(t));
  assert.ok(fs.existsSync(path.join(dir, 'vendor/leaflet/leaflet.js')) && fs.existsSync(path.join(dir, 'vendor/leaflet/images/marker-icon.png')));
  const csp = JSON.parse(fs.readFileSync(path.join(dir, 'vercel.json'), 'utf8')).headers.find(x => x.source === '/(.*)').headers.find(x => x.key === 'Content-Security-Policy-Report-Only').value;
  assert.match(csp, /frame-src[^;]*youtube-nocookie\.com[^;]*www\.google\.com/);
});
