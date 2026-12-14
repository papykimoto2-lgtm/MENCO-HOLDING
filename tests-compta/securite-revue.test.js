const { test, after } = require('node:test');
const assert = require('node:assert/strict');
const { ouvrirApp, fermerNavigateur } = require('./harness');
after(fermerNavigateur);

const PREP = function () {
  DATA.users = [
    { id: 'a', nom: 'A', login: 'abiba', role: 'admin', statut: 'actif', pwd_algo: 'pbkdf2', derniere_connexion: '2026-01-01' },
    { id: 'b', nom: 'B', login: 'ABIBA', role: 'admin', statut: 'actif', derniere_connexion: '2026-01-01' },
    { id: 'c', nom: 'C', login: 'c', role: 'admin', statut: 'actif', pwd_algo: 'pbkdf2' },
    { id: 'd', nom: 'D', login: 'd', role: 'admin', statut: 'actif', pwd_algo: 'pbkdf2', derniere_connexion: '2026-01-01' },
    { id: 'e', nom: 'E', login: 'e', role: 'comptable', statut: 'inactif' }
  ];
  APP.currentUser = DATA.users[0];
};

test('S8-S10 détection : faibles, admins, dormants, doublons', async () => {
  const app = await ouvrirApp();
  try {
    const r = await app.page.evaluate(`(${PREP})(), secDiagnostic().map(function (x) { return x.code + ':' + x.nb; })`);
    assert.deepEqual(r, ['S8:1', 'S9:4', 'S10:1', 'S10b:1', 'S11:0', 'S12:0']);
  } finally { await app.fermer(); }
});

test('S8 forcer le changement : refus sans confirmation, effet sur confirmation seulement', async () => {
  const app = await ouvrirApp();
  try {
    const r = await app.page.evaluate(`(async function () {
      (${PREP})(); window.toast = function () {}; window.hasRole = function () { return true; };
      window.confirm = function () { return false; }; await secForcerChangement('S8'); var non = !!DATA.users[1].must_change;
      window.confirm = function () { return true; }; await secForcerChangement('S8');
      return { non: non, oui: DATA.users[1].must_change === true, autre: !!DATA.users[0].must_change };
    })()`);
    assert.deepEqual(r, { non: false, oui: true, autre: false });
  } finally { await app.fermer(); }
});
