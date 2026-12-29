const jwt = require('jsonwebtoken');
const db = require('./db');

// Le rôle est relu en base : un changement de rôle ou une désactivation prend effet immédiatement
async function auth(req, res, next) {
  let payload;
  try {
    payload = jwt.verify((req.headers.authorization || '').replace('Bearer ', ''), process.env.JWT_SECRET);
  } catch { return res.status(401).json({ erreur: 'Token manquant ou invalide' }); }
  const { rows } = await db.query('SELECT id,nom,role FROM users WHERE id=$1 AND actif', [payload.id]);
  if (!rows[0]) return res.status(401).json({ erreur: 'Compte inactif' });
  req.user = rows[0];
  next();
}
const roles = (...allowed) => (req, res, next) =>
  allowed.includes(req.user.role) ? next() : res.status(403).json({ erreur: 'Accès refusé' });
module.exports = { auth, roles };
