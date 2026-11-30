/* Parcours foncier : aide « Comment lire ce tableau », générée depuis les étapes et les états réels. */
const { test, after } = require('node:test');
const assert = require('node:assert/strict');
const { ouvrirApp, fermerNavigateur } = require('./harness');
after(fermerNavigateur);

test('l\'aide liste les 9 étapes et les 5 états réels, explique le pourcentage et l\'usage', async () => {
  const app = await ouvrirApp();
  const r = await app.page.evaluate(() => {
    var h = fonParcoursAideHtml(), div = document.createElement('div'); div.innerHTML = h;
    return { h: h, nbEtapes: div.querySelectorAll('ol li').length, nbEtats: div.querySelectorAll('ul li').length, titres: FON_ETAPES.map((e) => e.titre), libs: Object.keys(FON_ETATS).map((k) => FON_ETATS[k][2]) };
  });
  assert.equal(r.nbEtapes, 9); assert.equal(r.nbEtats, 5); r.titres.forEach((t) => assert.ok(r.h.includes(t.replace(/'/g, '&#39;')) || r.h.includes(t), 'étape absente : ' + t));
  r.libs.forEach((l) => assert.ok(r.h.includes(l), 'état absent : ' + l)); assert.match(r.h, /Comment lire ce tableau/); assert.match(r.h, /étapes <i>faites<\/i> ÷ étapes qui s'appliquent/); assert.match(r.h, /sans objet/); assert.match(r.h, /Fiche 360°/);
});

test('l\'aide apparaît dans le parcours foncier', async () => {
  const app = await ouvrirApp();
  const r = await app.page.evaluate(() => {
    window.toast = function () {}; var root = document.getElementById('fon-parcours-root') || (function () { var d = document.createElement('div'); d.id = 'fon-parcours-root'; document.body.appendChild(d); return d; })();
    DATA.parcelles = [{ id: 'p1', ref: 'P1', statut: 'prospection' }]; try { fonParcoursRender(); } catch (e) { return { err: String(e), root: root.innerHTML.length }; }
    return { h: root.innerHTML.indexOf('Comment lire ce tableau') >= 0, details: root.querySelectorAll('details').length };
  });
  if (r.err) { const alt = await app.page.evaluate(() => { var ids = Array.prototype.map.call(document.querySelectorAll('[id*=parcours]'), (e) => e.id); return ids; }); assert.fail(r.err + ' ' + JSON.stringify(alt)); }
  assert.equal(r.h, true); assert.ok(r.details >= 1);
});
