const router = require('express').Router();
const bcrypt = require('bcrypt'), jwt = require('jsonwebtoken');
const db = require('../db');
const { auth, roles } = require('../auth');
const COLS = 'id,nom,email,telephone,role,actif,created_at';

router.post('/auth/register', async (req, res) => {
  const { nom, email, password, telephone } = req.body;
  if (!nom || !email || typeof password !== 'string' || password.length < 8)
    return res.status(400).json({ erreur: 'nom, email et password (8 caractères min.) requis' });
  const { rows } = await db.query(
    `INSERT INTO users(nom,email,password,telephone) VALUES($1,lower($2),$3,$4) RETURNING ${COLS}`,
    [nom, email, await bcrypt.hash(password, 10), telephone]);
  res.status(201).json(rows[0]);
});

router.post('/auth/login', async (req, res) => {
  const { email, password } = req.body;
  const { rows: [u] } = await db.query('SELECT * FROM users WHERE email=lower($1) AND actif', [email]);
  if (!u || !(await bcrypt.compare(String(password), u.password)))
    return res.status(401).json({ erreur: 'Identifiants incorrects' });
  res.json({ token: jwt.sign({ id: u.id }, process.env.JWT_SECRET, { expiresIn: '8h' }), role: u.role });
});

router.get('/users/me', auth, async (req, res) => {
  const { rows } = await db.query(`SELECT ${COLS} FROM users WHERE id=$1`, [req.user.id]);
  res.json(rows[0]);
});

router.put('/users/me', auth, async (req, res) => {
  const { nom, telephone } = req.body;
  const { rows } = await db.query(
    `UPDATE users SET nom=COALESCE($1,nom), telephone=COALESCE($2,telephone) WHERE id=$3 RETURNING ${COLS}`,
    [nom, telephone, req.user.id]);
  res.json(rows[0]);
});

router.get('/users', auth, roles('ADMINISTRATEUR', 'SUPERVISEUR'), async (req, res) => {
  const { rows } = await db.query(`SELECT ${COLS} FROM users ORDER BY id`);
  res.json(rows);
});

router.patch('/users/:id', auth, roles('ADMINISTRATEUR'), async (req, res) => {
  const { role, actif } = req.body;
  const { rows } = await db.query(
    `UPDATE users SET role=COALESCE($1,role), actif=COALESCE($2,actif) WHERE id=$3 RETURNING ${COLS}`,
    [role, actif, req.params.id]);
  rows[0] ? res.json(rows[0]) : res.status(404).json({ erreur: 'Utilisateur introuvable' });
});
module.exports = router;
