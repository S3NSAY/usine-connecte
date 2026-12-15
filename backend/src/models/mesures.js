/**
 * Accès à la table "mesures" (l'historique des valeurs lues).
 */
import { requete } from '../db.js';

/** Enregistre une valeur lue, avec son horodatage. */
export function enregistrerMesure(variableId, valeur, horodatage = new Date()) {
  return requete(
    'INSERT INTO mesures (variable_id, valeur, horodatage) VALUES (?, ?, ?)',
    [variableId, valeur, horodatage],
  );
}

/** Les N dernières mesures d'une variable, de la plus ancienne à la plus récente (pour les graphiques). */
export async function dernieresMesures(variableId, limite = 60) {
  const lignes = await requete(
    `SELECT horodatage, valeur FROM mesures
     WHERE variable_id = ?
     ORDER BY horodatage DESC
     LIMIT ?`,
    [variableId, limite],
  );
  return lignes.reverse();
}

/**
 * Mesures entre deux dates, pour une variable ou pour toutes (variableId = null).
 * Utilisé par la page Historique et par l'export CSV.
 */
export function mesuresEntre(variableId, debut, fin) {
  const filtreVariable = variableId ? 'AND m.variable_id = ?' : '';
  const parametres = variableId ? [debut, fin, variableId] : [debut, fin];
  return requete(
    `SELECT v.id AS variable_id, v.nom, v.unite, m.horodatage, m.valeur
     FROM mesures m
     JOIN variables v ON v.id = m.variable_id
     WHERE m.horodatage BETWEEN ? AND ? ${filtreVariable}
     ORDER BY v.nom, m.horodatage`,
    parametres,
  );
}
