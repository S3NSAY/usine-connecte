/**
 * Application Express : déclaration des routes de l'API REST.
 */
import fs from 'node:fs';
import express from 'express';
import { config } from './config.js';
import { requete } from './db.js';
import mesuresRouter from './routes/mesures.js';
import variablesRouter from './routes/variables.js';
import { FREQUENCES, TYPES_DONNEE, TYPES_REGISTRE } from './validation.js';

const app = express();

app.disable('x-powered-by'); // ne pas révéler la technologie du serveur
app.use(express.json());

// État du service (utilisé par Docker pour savoir si le backend fonctionne)
app.get('/api/sante', async (req, res) => {
  try {
    await requete('SELECT 1');
    res.json({ statut: 'ok', base: 'ok', heure: new Date() });
  } catch {
    res.status(503).json({ statut: 'erreur', base: 'injoignable', heure: new Date() });
  }
});

// Valeurs autorisées dans le formulaire (une seule source de vérité : le backend)
app.get('/api/options', (req, res) => {
  res.json({ frequences: FREQUENCES, typesRegistre: TYPES_REGISTRE, typesDonnee: TYPES_DONNEE });
});

app.use('/api/variables', variablesRouter);
app.use('/api/mesures', mesuresRouter);

// Route d'API inconnue
app.use('/api', (req, res) => {
  res.status(404).json({ erreurs: [`Route inconnue : ${req.method} ${req.originalUrl}`] });
});

// En développement (sans Nginx), Express sert aussi les pages du frontend
if (fs.existsSync(config.dossierFrontend)) {
  app.use(express.static(config.dossierFrontend));
}

// Gestion centralisée des erreurs (Express 5 y envoie aussi les erreurs des fonctions async)
app.use((err, req, res, next) => { // eslint-disable-line no-unused-vars
  if (err.type === 'entity.parse.failed') {
    return res.status(400).json({ erreurs: ['Données JSON invalides.'] });
  }
  console.error('[api] Erreur :', err);
  res.status(500).json({ erreurs: ['Erreur interne du serveur.'] });
});

export default app;
