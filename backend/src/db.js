/**
 * Connexion à la base MariaDB (pool de connexions partagé par toute l'application).
 */
import mariadb from 'mariadb';
import { config } from './config.js';

export const pool = mariadb.createPool({
  ...config.db,
  connectionLimit: 5,
  bigIntAsNumber: true, // COUNT(*), BIGINT... renvoyés en nombres JavaScript
  insertIdAsNumber: true, // id des lignes insérées renvoyé en nombre
});

/** Exécute une requête SQL paramétrée (les "?" protègent des injections SQL). */
export function requete(sql, parametres = []) {
  return pool.query(sql, parametres);
}

const pause = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

/**
 * Au démarrage avec Docker, MariaDB peut mettre quelques secondes à être prête.
 * On réessaie donc plusieurs fois avant d'abandonner.
 */
export async function attendreBase(tentatives = 30, delaiMs = 2000) {
  for (let i = 1; i <= tentatives; i++) {
    try {
      await pool.query('SELECT 1');
      console.log('[db] Connecté à MariaDB');
      return;
    } catch (err) {
      console.log(`[db] Base pas encore prête (${i}/${tentatives}) : ${err.code || err.message}`);
      await pause(delaiMs);
    }
  }
  throw new Error('Impossible de se connecter à la base de données');
}
