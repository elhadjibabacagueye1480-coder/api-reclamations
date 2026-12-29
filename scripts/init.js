require('dotenv').config();
const fs = require('fs'), bcrypt = require('bcrypt');
const db = require('../src/db');
(async () => {
  await db.query(fs.readFileSync('schema.sql', 'utf8'));
  await db.query(`INSERT INTO users(nom,email,password,role) VALUES('Admin',$1,$2,'ADMINISTRATEUR') ON CONFLICT (email) DO NOTHING`,
    [process.env.ADMIN_EMAIL.toLowerCase(), await bcrypt.hash(process.env.ADMIN_PASSWORD, 10)]);
  console.log('Base initialisée');
  await db.end();
})().catch(e => { console.error(e); process.exit(1); });
