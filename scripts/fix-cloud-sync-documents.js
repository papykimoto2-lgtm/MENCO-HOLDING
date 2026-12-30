const fs = require('fs');
const p = 'menko-immo.html';
let s = fs.readFileSync(p, 'utf8');
const old = "    var table = p[0], store = p[1];\n    var local = (DATA[store] || []).length;";
const neu = "    var table = p[0], store = p[1];\n    /* Documents : comparer la liste légère, jamais la table binaire de plusieurs Go.\n       pi_documents_meta contient les mêmes identifiants et horodatages sans les blobs. */\n    if (store === 'documents') table = 'pi_documents_meta';\n    var local = (DATA[store] || []).length;";
if (!s.includes(old)) throw new Error('Bloc renderSyncStatus introuvable; patch annulé.');
s = s.replace(old, neu);
fs.writeFileSync(p, s);
console.log('Patch documents metadata appliqué.');
