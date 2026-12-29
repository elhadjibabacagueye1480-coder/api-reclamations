# API de gestion des réclamations et incidents

Node.js, Express 5, PostgreSQL (pg), JWT, bcrypt, Swagger.

## Installation
1. Créer la base : `createdb -U postgres reclamations` (ou `CREATE DATABASE reclamations;`)
2. Copier `.env.example` en `.env` et adapter le mot de passe et JWT_SECRET
3. `npm install`
4. `npm run db:init` (tables + compte administrateur)
5. `npm start`, puis ouvrir http://localhost:3000/docs

## Postman
Import > Link : `http://localhost:3000/openapi.json`. Mettre le token dans Authorization > Bearer Token.

## Scénario de démonstration
1. Inscrire trois comptes (utilisateur, technicien, superviseur)
2. Admin : se connecter, attribuer les rôles avec `PATCH /users/{id}`
3. Utilisateur : créer une réclamation et joindre un fichier
4. Superviseur : priorité HAUTE puis affectation au technicien
5. Technicien : statut EN_COURS, commentaire, puis RESOLUE
6. Utilisateur : notifications puis statut CLOTUREE
7. Admin : `GET /dashboard`

## Cycle de vie
OUVERTE → AFFECTEE → EN_COURS → RESOLUE → CLOTUREE (REJETEE possible avant intervention ; réouverture depuis RESOLUE)
