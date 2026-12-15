/**
 * Accès à la table "variables" (les paramètres de surveillance).
 */
import { requete } from '../db.js';

const COLONNES = `id, nom, ip, port, unit_id, type_registre, registre, type_donnee,
  coefficient, unite, frequence, seuil_min, seuil_max, actif, created_at, updated_at`;

/** MariaDB renvoie les BOOLEAN sous forme 0/1 : on les convertit en true/false. */
const formater = (ligne) => (ligne ? { ...ligne, actif: Boolean(ligne.actif) } : null);

export async function listerVariables() {
  const lignes = await requete(`SELECT ${COLONNES} FROM variables ORDER BY nom`);
  return lignes.map(formater);
}

export async function listerVariablesActives() {
  const lignes = await requete(`SELECT ${COLONNES} FROM variables WHERE actif = TRUE`);
  return lignes.map(formater);
}

export async function trouverVariable(id) {
  const lignes = await requete(`SELECT ${COLONNES} FROM variables WHERE id = ?`, [id]);
  return formater(lignes[0]);
}

export async function creerVariable(v) {
  const resultat = await requete(
    `INSERT INTO variables
      (nom, ip, port, unit_id, type_registre, registre, type_donnee, coefficient, unite, frequence, seuil_min, seuil_max, actif)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    [v.nom, v.ip, v.port, v.unit_id, v.type_registre, v.registre, v.type_donnee,
      v.coefficient, v.unite, v.frequence, v.seuil_min, v.seuil_max, v.actif],
  );
  return trouverVariable(resultat.insertId);
}

export async function modifierVariable(id, v) {
  const resultat = await requete(
    `UPDATE variables SET
      nom = ?, ip = ?, port = ?, unit_id = ?, type_registre = ?, registre = ?, type_donnee = ?,
      coefficient = ?, unite = ?, frequence = ?, seuil_min = ?, seuil_max = ?, actif = ?
     WHERE id = ?`,
    [v.nom, v.ip, v.port, v.unit_id, v.type_registre, v.registre, v.type_donnee,
      v.coefficient, v.unite, v.frequence, v.seuil_min, v.seuil_max, v.actif, id],
  );
  return resultat.affectedRows ? trouverVariable(id) : null;
}

/** Supprime la variable ; ses mesures sont supprimées automatiquement (ON DELETE CASCADE). */
export async function supprimerVariable(id) {
  const resultat = await requete('DELETE FROM variables WHERE id = ?', [id]);
  return resultat.affectedRows > 0;
}
