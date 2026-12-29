const router = require('express').Router();
const fs = require('fs'), path = require('path'), multer = require('multer');
const db = require('../db');
const { auth, roles } = require('../auth');

const DIR = path.resolve('uploads');
fs.mkdirSync(DIR, { recursive: true });
const upload = multer({
  dest: DIR, limits: { fileSize: 5 * 1024 * 1024 },
  fileFilter: (req, f, cb) => cb(null, ['image/png', 'image/jpeg', 'application/pdf'].includes(f.mimetype))
});

const U = 'UTILISATEUR', T = 'TECHNICIEN', S = 'SUPERVISEUR', A = 'ADMINISTRATEUR';
// Transitions autorisées : statut actuel -> nouveau statut -> rôles (l'administrateur a aussi ce droit)
const TRANSITIONS = {
  OUVERTE: { REJETEE: [S] },
  AFFECTEE: { EN_COURS: [T], REJETEE: [S] },
  EN_COURS: { RESOLUE: [T] },
  RESOLUE: { CLOTUREE: [U, S], EN_COURS: [U, S] }
};

const log = (c, claim, user, action) =>
  c.query('INSERT INTO history(claim_id,user_id,action) VALUES($1,$2,$3)', [claim, user, action]);

// Notifie le déclarant et le technicien, sauf l'auteur de l'action
const notify = (c, claim, actor, message) => c.query(
  `INSERT INTO notifications(user_id,claim_id,message)
   SELECT id,$1,$2 FROM users WHERE id IN ($3,$4) AND id<>$5`,
  [claim.id, message, claim.user_id, claim.technicien_id, actor]);

// Charge la réclamation et vérifie que l'utilisateur a le droit de la voir
async function load(req, res, next) {
  const { rows: [c] } = await db.query('SELECT * FROM claims WHERE id=$1', [req.params.id]);
  if (!c) return res.status(404).json({ erreur: 'Réclamation introuvable' });
  const { role, id } = req.user;
  if ((role === U && c.user_id !== id) || (role === T && c.technicien_id !== id))
    return res.status(403).json({ erreur: 'Accès refusé' });
  req.claim = c;
  next();
}

router.use(auth);

router.post('/', async (req, res) => {
  const { titre, description, categorie } = req.body;
  if (!titre || !description) return res.status(400).json({ erreur: 'titre et description requis' });
  const claim = await db.tx(async c => {
    const { rows: [r] } = await c.query(
      'INSERT INTO claims(titre,description,categorie,user_id) VALUES($1,$2,$3,$4) RETURNING *',
      [titre, description, categorie, req.user.id]);
    await log(c, r.id, req.user.id, 'Création');
    await c.query(`INSERT INTO notifications(user_id,claim_id,message)
      SELECT id,$1,'Nouvelle réclamation' FROM users WHERE role=$2 AND actif`, [r.id, S]);
    return r;
  });
  res.status(201).json(claim);
});

router.get('/', async (req, res) => {
  const { statut, priorite } = req.query;
  const { role, id } = req.user;
  const { rows } = await db.query(
    `SELECT * FROM claims WHERE ($1::text IS NULL OR statut=$1) AND ($2::text IS NULL OR priorite=$2)
     AND ($3::int IS NULL OR user_id=$3) AND ($4::int IS NULL OR technicien_id=$4) ORDER BY id DESC`,
    [statut || null, priorite || null, role === U ? id : null, role === T ? id : null]);
  res.json(rows);
});

router.get('/:id', load, async (req, res) => {
  const q = async sql => (await db.query(sql, [req.claim.id])).rows;
  res.json({ ...req.claim,
    pieces_jointes: await q('SELECT id,nom,created_at FROM attachments WHERE claim_id=$1 ORDER BY id'),
    commentaires: await q(`SELECT m.id,u.nom AS auteur,u.role,m.message,m.created_at FROM comments m
      JOIN users u ON u.id=m.user_id WHERE claim_id=$1 ORDER BY m.id`),
    historique: await q(`SELECT u.nom AS auteur,h.action,h.created_at FROM history h
      JOIN users u ON u.id=h.user_id WHERE claim_id=$1 ORDER BY h.id`) });
});

router.patch('/:id/affectation', roles(S, A), load, async (req, res) => {
  const { claim, user } = req;
  if (!['OUVERTE', 'AFFECTEE', 'EN_COURS'].includes(claim.statut))
    return res.status(409).json({ erreur: 'Affectation impossible à ce statut' });
  const { rows: [tech] } = await db.query('SELECT id,nom FROM users WHERE id=$1 AND role=$2 AND actif',
    [req.body.technicien_id, T]);
  if (!tech) return res.status(400).json({ erreur: 'technicien_id invalide' });
  const updated = await db.tx(async c => {
    const { rows: [r] } = await c.query(
      `UPDATE claims SET technicien_id=$1, statut='AFFECTEE' WHERE id=$2 RETURNING *`, [tech.id, claim.id]);
    await log(c, r.id, user.id, `Affectation à ${tech.nom}`);
    await notify(c, r, user.id, `Réclamation #${r.id} affectée à ${tech.nom}`);
    return r;
  });
  res.json(updated);
});

router.patch('/:id/statut', load, async (req, res) => {
  const { claim, user } = req;
  const { statut } = req.body;
  const allowed = TRANSITIONS[claim.statut]?.[statut];
  if (!allowed) return res.status(409).json({ erreur: `Transition ${claim.statut} -> ${statut} interdite` });
  if (user.role !== A && !allowed.includes(user.role)) return res.status(403).json({ erreur: 'Accès refusé' });
  const updated = await db.tx(async c => {
    const { rows: [r] } = await c.query(
      `UPDATE claims SET statut=$1::text, resolved_at=CASE WHEN $1::text='RESOLUE' THEN now()
       WHEN $1::text='CLOTUREE' THEN resolved_at ELSE NULL END WHERE id=$2 RETURNING *`, [statut, claim.id]);
    await log(c, r.id, user.id, `Statut : ${claim.statut} -> ${statut}`);
    await notify(c, r, user.id, `Réclamation #${r.id} : ${statut}`);
    return r;
  });
  res.json(updated);
});

router.patch('/:id/priorite', roles(S, A), load, async (req, res) => {
  const { priorite } = req.body;
  if (!priorite) return res.status(400).json({ erreur: 'priorite requise' });
  const updated = await db.tx(async c => {
    const { rows: [r] } = await c.query('UPDATE claims SET priorite=$1 WHERE id=$2 RETURNING *',
      [priorite, req.claim.id]);
    await log(c, r.id, req.user.id, `Priorité : ${priorite}`);
    await notify(c, r, req.user.id, `Réclamation #${r.id} : priorité ${priorite}`);
    return r;
  });
  res.json(updated);
});

router.post('/:id/commentaires', load, async (req, res) => {
  if (!req.body.message) return res.status(400).json({ erreur: 'message requis' });
  const { rows: [m] } = await db.query(
    'INSERT INTO comments(claim_id,user_id,message) VALUES($1,$2,$3) RETURNING *',
    [req.claim.id, req.user.id, req.body.message]);
  await notify(db, req.claim, req.user.id, `Nouveau commentaire sur la réclamation #${req.claim.id}`);
  res.status(201).json(m);
});

router.post('/:id/pieces-jointes', load, upload.single('fichier'), async (req, res) => {
  if (!req.file) return res.status(400).json({ erreur: 'Fichier PNG, JPEG ou PDF requis (champ "fichier")' });
  const { rows: [a] } = await db.query(
    'INSERT INTO attachments(claim_id,nom,fichier) VALUES($1,$2,$3) RETURNING id,nom',
    [req.claim.id, req.file.originalname, req.file.filename]);
  res.status(201).json(a);
});

router.get('/:id/pieces-jointes/:pj', load, async (req, res) => {
  const { rows: [a] } = await db.query('SELECT * FROM attachments WHERE id=$1 AND claim_id=$2',
    [req.params.pj, req.claim.id]);
  a ? res.download(path.join(DIR, a.fichier), a.nom) : res.status(404).json({ erreur: 'Fichier introuvable' });
});
module.exports = router;
