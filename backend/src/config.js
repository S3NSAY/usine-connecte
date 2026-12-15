/**
 * Configuration du backend, lue dans les variables d'environnement.
 *
 * - Avec Docker : les variables sont fournies par docker-compose.yml.
 * - En développement (npm run dev) : elles sont lues dans le fichier .env
 *   à la racine du projet (grâce à dotenv).
 */
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import dotenv from 'dotenv';

const dossier = path.dirname(fileURLToPath(import.meta.url));

// On cherche un .env à la racine du projet puis dans le dossier backend.
// S'il n'existe pas (cas Docker), ce n'est pas une erreur.
dotenv.config({
  path: [path.resolve(dossier, '../../.env'), path.resolve(dossier, '../.env')],
  quiet: true,
});

const nombre = (valeur, parDefaut) => {
  const n = Number(valeur);
  return Number.isFinite(n) && valeur !== '' && valeur !== undefined ? n : parDefaut;
};

export const config = {
  port: nombre(process.env.PORT, 3000),

  db: {
    host: process.env.DB_HOST || 'localhost',
    port: nombre(process.env.DB_PORT, 3306),
    database: process.env.DB_NAME || 'usine_connectee',
    user: process.env.DB_USER || 'usine',
    password: process.env.DB_PASSWORD || 'usine_pwd',
  },

  modbus: {
    // Temps maximum (ms) pour se connecter à un automate ou obtenir une réponse
    timeout: nombre(process.env.MODBUS_TIMEOUT_MS, 2000),
  },

  // Dossier du frontend servi par Express en développement (inutile avec Docker/Nginx)
  dossierFrontend: path.resolve(dossier, '../../frontend'),
};
