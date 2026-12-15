/**
 * Point d'entrée du backend.
 *  1. attend que la base de données soit prête ;
 *  2. lance les tâches de supervision des variables actives ;
 *  3. démarre l'API REST.
 */
import app from './app.js';
import { config } from './config.js';
import { attendreBase, pool } from './db.js';
import { fermerToutesConnexions } from './modbus.js';
import { arreterSupervision, demarrerSupervision } from './scheduler.js';

async function demarrer() {
  await attendreBase();
  await demarrerSupervision();

  const serveur = app.listen(config.port, '0.0.0.0', () => {
    console.log(`[api] Backend démarré sur le port ${config.port}`);
  });

  // Arrêt propre (docker compose down, Ctrl+C...)
  const arreter = async (signal) => {
    console.log(`[api] Arrêt demandé (${signal})`);
    arreterSupervision();
    fermerToutesConnexions();
    serveur.close();
    await pool.end().catch(() => {});
    process.exit(0);
  };
  process.on('SIGINT', arreter);
  process.on('SIGTERM', arreter);
}

demarrer().catch((err) => {
  console.error('[api] Démarrage impossible :', err.message);
  process.exit(1);
});
