/* Carte du Territoire : le texte de la bulle doit rester lisible (le cadre est sombre, la bulle est blanche). */
const { test, after } = require('node:test');
const assert = require('node:assert/strict');
const { ouvrirApp, fermerNavigateur } = require('./harness');
after(fermerNavigateur);

test('bulle de la carte : texte foncé sur fond blanc, contraste ≥ 7', async () => {
  const app = await ouvrirApp();
  const r = await app.page.evaluate(() => {
    var base = document.createElement('style'); base.textContent = '.maplibregl-popup-content{background:#fff;padding:15px}'; document.head.appendChild(base);   /* base de maplibre-gl.css (non chargée ici) */
    var h = document.createElement('div'); h.innerHTML = fonTerritoireCarteCadre(); document.body.appendChild(h);
    var pop = document.createElement('div'); pop.className = 'maplibregl-popup'; pop.innerHTML = '<div class="maplibregl-popup-content">' + fonTerPopupZone({ nom: 'ZAD 9', categorie: 'sous_condition' }, { nom: 'SDUGA', version: '1', statut: 'officiel', source: 'Plan', date_source: '2025-09-06' }) + '</div>';
    h.querySelector('#fon-ter-map').appendChild(pop);
    var lum = function (c) { var v = c.match(/\d+(\.\d+)?/g).slice(0, 3).map(function (x) { x /= 255; return x <= 0.03928 ? x / 12.92 : Math.pow((x + 0.055) / 1.055, 2.4); }); return 0.2126 * v[0] + 0.7152 * v[1] + 0.0722 * v[2]; };
    var ratio = function (el) { var a = lum(getComputedStyle(el).color), b = lum(getComputedStyle(pop.firstChild).backgroundColor), hi = Math.max(a, b), lo = Math.min(a, b); return (hi + 0.05) / (lo + 0.05); };
    return { corps: ratio(pop.firstChild), titre: ratio(pop.querySelector('b')), source: ratio(pop.querySelector('small')) };
  });
  for (const k of Object.keys(r)) assert.ok(r[k] >= 7, k + ' : contraste ' + r[k].toFixed(1));
});
