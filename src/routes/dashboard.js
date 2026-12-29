const router = require('express').Router();
const db = require('../db');
const { auth, roles } = require('../auth');

router.get('/notifications', auth, async (req, res) => {
  const { rows } = await db.query('SELECT * FROM notifications WHERE user_id=$1 ORDER BY id DESC', [req.user.id]);
  res.json(rows);
});

router.patch('/notifications/:id/lu', auth, async (req, res) => {
  const { rows: [n] } = await db.query('UPDATE notifications SET lu=TRUE WHERE id=$1 AND user_id=$2 RETURNING *',
    [req.params.id, req.user.id]);
  n ? res.json(n) : res.status(404).json({ erreur: 'Notification introuvable' });
});

router.get('/dashboard', auth, roles('ADMINISTRATEUR', 'SUPERVISEUR'), async (req, res) => {
  const q = async sql => (await db.query(sql)).rows;
  const [totaux] = await q(`SELECT count(*)::int AS total,
    count(*) FILTER (WHERE statut IN ('AFFECTEE','EN_COURS'))::int AS en_cours,
    count(*) FILTER (WHERE statut IN ('RESOLUE','CLOTUREE'))::int AS resolues FROM claims`);
  res.json({ ...totaux,
    par_statut: await q('SELECT statut, count(*)::int AS nombre FROM claims GROUP BY statut'),
    par_priorite: await q('SELECT priorite, count(*)::int AS nombre FROM claims GROUP BY priorite'),
    techniciens: await q(`SELECT u.id, u.nom, count(c.id)::int AS affectees,
      count(c.resolved_at)::int AS resolues,
      round((avg(extract(epoch FROM c.resolved_at - c.created_at))/3600)::numeric, 2) AS delai_moyen_heures
      FROM users u LEFT JOIN claims c ON c.technicien_id=u.id
      WHERE u.role='TECHNICIEN' GROUP BY u.id ORDER BY resolues DESC`) });
});
module.exports = router;
