/* Dépôt de fichiers du portail : garde-fous SQL (contrôle statique du script, à rejouer sur chaque projet — il n'est pas exécutable ici). */
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs'), path = require('path');
const sql = fs.readFileSync(path.join(__dirname, '..', 'supabase', 'foncier_depot_fichiers_portail.sql'), 'utf8');
const corps = (nom) => { const m = sql.match(new RegExp('create or replace function public\\.' + nom + '\\([\\s\\S]*?\\$fn\\$[\\s\\S]*?\\$fn\\$')); assert.ok(m, nom + ' introuvable'); return m[0]; };

test('fc_depot_valider : le fichier doit exister dans le stockage (taille et type annoncés) AVANT toute écriture', () => {
  const f = corps('fc_depot_valider'), garde = f.indexOf("from storage.objects o"), ecriture = f.indexOf('insert into public.pi_pieces_foncieres');
  assert.ok(garde > 0, 'contrôle d\'existence dans storage.objects absent');
  assert.ok(ecriture > garde, 'le contrôle doit précéder toute insertion');
  assert.match(f, /o\.bucket_id = 'pieces-foncieres' and o\.name = v_chemin/); assert.match(f, /\(o\.metadata ->> 'size'\) = p_taille::text/); assert.match(f, /o\.metadata ->> 'mimetype'.*= p_type/);
  assert.match(f, /Fichier introuvable dans le stockage/);
  assert.equal((f.match(/insert into public\.pi_pieces_foncieres/g) || []).length, 2, 'les deux branches (souscripteur, livrable) passent après le contrôle');
  assert.ok(f.lastIndexOf('insert into public.pi_pieces_foncieres') > garde);
  assert.ok(f.indexOf('fc_intervenant_deposer') > garde, 'le livrable de l\'intervenant est aussi protégé');
});

test('fc_portail_piece_chemin : consultation journalisée, sans inonder le journal', () => {
  const f = corps('fc_portail_piece_chemin');
  assert.match(f, /\bvolatile\b/); assert.doesNotMatch(f, /\bstable\b/);
  assert.match(f, /'piece_consultee_portail'/); assert.match(f, /interval '10 minutes'/);
  const refus = f.lastIndexOf('return v_refus'), journal = f.indexOf("'piece_consultee_portail'");
  assert.ok(journal > refus, 'on ne journalise que les consultations autorisées');
  assert.ok(f.indexOf("return jsonb_build_object('ok', true") > journal);
});

test('droits inchangés : jamais d\'accès anon, fonctions du dépôt réservées aux jetons authentifiés', () => {
  assert.match(sql, /revoke all on function public\.' \|\| f \|\| ' from public, anon/); assert.match(sql, /'fc_portail_piece_chemin\(text\)'/);
  assert.match(sql, /revoke all on function public\.fc__depot_controle\(jsonb\) from public, anon, authenticated/);
});
