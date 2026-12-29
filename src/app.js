require('dotenv').config();
const express = require('express');
const swagger = require('swagger-ui-express');
const spec = require('./swagger');
if (!process.env.JWT_SECRET) throw new Error('JWT_SECRET manquant dans .env');

const app = express();
app.use(express.json());
app.use((req, res, next) => { req.body ??= {}; next(); });
app.use('/docs', swagger.serve, swagger.setup(spec));
app.get('/openapi.json', (req, res) => res.json(spec));
app.use(require('./routes/users'));
app.use('/claims', require('./routes/claims'));
app.use(require('./routes/dashboard'));
app.use((req, res) => res.status(404).json({ erreur: 'Route inconnue' }));

// Express 5 transmet ici les erreurs des fonctions async
app.use((err, req, res, next) => {
  const codes = { '23505': [409, 'Cette valeur existe déjà'], '23514': [400, 'Valeur non autorisée'],
    '22P02': [400, 'Format invalide'], LIMIT_FILE_SIZE: [413, 'Fichier trop volumineux (5 Mo max.)'] };
  const [status, message] = codes[err.code] || [err.status || 500, 'Erreur serveur'];
  if (status === 500) console.error(err);
  res.status(status).json({ erreur: message });
});

const port = process.env.PORT || 3000;
app.listen(port, () => console.log(`API : http://localhost:${port}  |  Swagger : /docs`));
