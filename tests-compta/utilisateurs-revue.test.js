const { test, after } = require('node:test');
const assert = require('node:assert/strict');
const { ouvrirApp, fermerNavigateur } = require('./harness');
after(fermerNavigateur);

test('U4 mots de passe posés en PBKDF2 (changement, création)', async () => {
  const app = await ouvrirApp();
  try {
    const r = await app.page.evaluate(async function () {
      const u = { id: 'u1', login: 'a', nom: 'A', role: 'admin', salt: 'x', password_hash: 'old', pwd_algo: null };
      await _poserMotDePasse(u, 'Abcdef1!');
      const ok = (await pbkdf2Client('Abcdef1!', u.salt, u.pwd_iter)) === u.password_hash;
      return { algo: u.pwd_algo, iter: u.pwd_iter, ok: ok, clair: 'password' in u };
    });
    assert.equal(r.algo, 'pbkdf2'); assert.equal(r.iter, 210000); assert.equal(r.ok, true); assert.equal(r.clair, false);
  } finally { await app.fermer(); }
});

test('U7 dernier admin actif : suppression et désactivation refusées', async () => {
  const app = await ouvrirApp();
  try {
    const r = await app.page.evaluate(async function () {
      window.TOASTS = []; window.toast = function (m) { TOASTS.push(m); }; window.confirm = function () { return true; };
      window.hasRole = function () { return true; };
      DATA.users = [{ id: 'a1', nom: 'A', login: 'a', role: 'admin', statut: 'actif' }, { id: 'b1', nom: 'B', login: 'b', role: 'admin', statut: 'actif' }, { id: 'c1', nom: 'C', login: 'c', role: 'comptable', statut: 'actif' }];
      APP.currentUser = DATA.users[2];
      await toggleUserStatut('a1'); const apres1 = DATA.users[0].statut;       // 2 admins : permis
      await toggleUserStatut('b1'); const apres2 = DATA.users[1].statut;       // dernier : refusé
      await deleteUser('b1'); const reste = DATA.users.some(function (x) { return x.id === 'b1'; });
      return { apres1: apres1, apres2: apres2, reste: reste };
    });
    assert.equal(r.apres1, 'inactif'); assert.equal(r.apres2, 'actif'); assert.equal(r.reste, true);
  } finally { await app.fermer(); }
});

test('U3 compte inactif refusé quelle que soit la casse saisie', async () => {
  const app = await ouvrirApp();
  try {
    const r = await app.page.evaluate(async function () {
      DATA.users = [{ id: 'z1', nom: 'Z', login: 'ABIBA', role: 'comptable', statut: 'inactif', password_hash: 'h', salt: 's' }];
      document.getElementById('login-user').value = 'abiba'; document.getElementById('login-pass').value = 'x';
      await doLogin();
      return document.getElementById('login-error').textContent;
    });
    assert.match(r, /désactivé/);
  } finally { await app.fermer(); }
});

test('U9 la connexion renseigne derniere_connexion', async () => {
  const app = await ouvrirApp();
  try {
    const r = await app.page.evaluate(async function () {
      const u = { id: 'q1', nom: 'Q', login: 'q', role: 'comptable', statut: 'actif', password_hash: 'h' };
      DATA.users = [u];
      await startSession(u);
      return !!u.derniere_connexion;
    });
    assert.equal(r, true);
  } finally { await app.fermer(); }
});
