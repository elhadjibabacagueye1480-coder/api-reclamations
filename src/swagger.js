const paths = {};
function add(method, url, tag, summary, body, secured = true) {
  const op = { tags: [tag], summary, responses: { 200: { description: 'Succès' } } };
  if (!secured) op.security = [];
  op.parameters = [...url.matchAll(/\{(\w+)\}/g)]
    .map(m => ({ name: m[1], in: 'path', required: true, schema: { type: 'integer' } }));
  if (body) op.requestBody = { content: { 'application/json': { schema: { type: 'object', example: body } } } };
  (paths[url] ??= {})[method] = op;
  return op;
}
add('post', '/auth/register', 'Auth', 'Inscription', { nom: 'Awa', email: 'awa@example.com', password: 'Passe1234' }, false);
add('post', '/auth/login', 'Auth', 'Connexion', { email: 'admin@example.com', password: 'Admin1234!' }, false);
add('get', '/users/me', 'Utilisateurs', 'Mon profil');
add('put', '/users/me', 'Utilisateurs', 'Modifier mon profil', { nom: 'Awa D.', telephone: '770000000' });
add('get', '/users', 'Utilisateurs', 'Liste (admin, superviseur)');
add('patch', '/users/{id}', 'Utilisateurs', 'Changer rôle ou activation (admin)', { role: 'TECHNICIEN', actif: true });
add('post', '/claims', 'Réclamations', 'Créer', { titre: 'Panne Wi-Fi', description: 'Salle B12', categorie: 'Réseau' });
add('get', '/claims', 'Réclamations', 'Lister').parameters.push(
  ...['statut', 'priorite'].map(name => ({ name, in: 'query', schema: { type: 'string' } })));
add('get', '/claims/{id}', 'Réclamations', 'Détail, commentaires et historique');
add('patch', '/claims/{id}/affectation', 'Interventions', 'Affecter', { technicien_id: 3 });
add('patch', '/claims/{id}/statut', 'Interventions', 'Changer le statut', { statut: 'EN_COURS' });
add('patch', '/claims/{id}/priorite', 'Interventions', 'Changer la priorité', { priorite: 'HAUTE' });
add('post', '/claims/{id}/commentaires', 'Communication', 'Commenter', { message: 'Je passe à 14h' });
add('post', '/claims/{id}/pieces-jointes', 'Réclamations', 'Joindre un fichier').requestBody = {
  content: { 'multipart/form-data': { schema: { type: 'object', properties: { fichier: { type: 'string', format: 'binary' } } } } } };
add('get', '/claims/{id}/pieces-jointes/{pj}', 'Réclamations', 'Télécharger un fichier');
add('get', '/notifications', 'Communication', 'Mes notifications');
add('patch', '/notifications/{id}/lu', 'Communication', 'Marquer comme lue');
add('get', '/dashboard', 'Statistiques', 'Tableau de bord');

module.exports = {
  openapi: '3.0.3',
  info: { title: 'API Réclamations et Incidents', version: '1.0.0' },
  components: { securitySchemes: { bearer: { type: 'http', scheme: 'bearer', bearerFormat: 'JWT' } } },
  security: [{ bearer: [] }],
  paths
};
