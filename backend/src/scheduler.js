/**
 * Tâches périodiques de supervision (node-cron).
 *
 * Chaque variable active possède SA tâche cron, qui lit l'automate à la
 * fréquence choisie puis enregistre la valeur en base.
 * Quand une variable est ajoutée, modifiée ou supprimée depuis l'interface,
 * sa tâche est recréée ou arrêtée immédiatement : pas besoin de redémarrer le serveur.
 */
import cron from 'node-cron';
import { lireVariable } from './modbus.js';
import { enregistrerMesure } from './models/mesures.js';
import { listerVariablesActives } from './models/variables.js';

/** Tâches en cours : id de variable -> tâche node-cron */
const taches = new Map();

/** Dernier état connu de chaque variable : id -> { valeur, horodatage, erreur, enLigne } */
const etats = new Map();

/**
 * Traduit une fréquence (en secondes) en expression cron à 6 champs
 * (seconde minute heure jour mois jour-de-la-semaine).
 *   5    -> toutes les 5 secondes   "*\/5 * * * * *"
 *   300  -> toutes les 5 minutes    "0 *\/5 * * * *"
 *   3600 -> toutes les heures       "0 0 * * * *"
 */
export function frequenceVersCron(secondes) {
  if (secondes < 60) return secondes === 1 ? '* * * * * *' : `*/${secondes} * * * * *`;
  if (secondes < 3600) {
    const minutes = secondes / 60;
    return minutes === 1 ? '0 * * * * *' : `0 */${minutes} * * * *`;
  }
  return '0 0 * * * *';
}

/** Lit la variable sur l'automate et enregistre la valeur. Appelée par la tâche cron. */
async function lireEtEnregistrer(variable) {
  const horodatage = new Date();
  const precedent = etats.get(variable.id);
  try {
    const { valeur } = await lireVariable(variable);
    await enregistrerMesure(variable.id, valeur, horodatage);
    etats.set(variable.id, { valeur, horodatage, erreur: null, enLigne: true });
    if (precedent && !precedent.enLigne) {
      console.log(`[supervision] "${variable.nom}" : lecture rétablie`);
    }
  } catch (err) {
    etats.set(variable.id, {
      valeur: precedent?.valeur ?? null,
      horodatage: precedent?.horodatage ?? null,
      erreur: err.message,
      enLigne: false,
    });
    // On n'écrit l'erreur qu'une fois (pas à chaque lecture) pour ne pas noyer les logs
    if (!precedent || precedent.enLigne || precedent.erreur !== err.message) {
      console.warn(`[supervision] "${variable.nom}" : ${err.message}`);
    }
  }
}

/** Arrête la tâche d'une variable (si elle existe). */
export function arreterSurveillance(variableId) {
  const tache = taches.get(variableId);
  if (tache) {
    tache.destroy();
    taches.delete(variableId);
  }
}

/** Crée (ou recrée) la tâche d'une variable selon sa configuration actuelle. */
export function planifierVariable(variable) {
  arreterSurveillance(variable.id);
  if (!variable.actif) {
    etats.delete(variable.id);
    return;
  }

  const expression = frequenceVersCron(variable.frequence);
  const tache = cron.schedule(expression, () => lireEtEnregistrer(variable), {
    name: `variable-${variable.id}`,
    noOverlap: true, // si une lecture est encore en cours, on saute la suivante
  });
  taches.set(variable.id, tache);
}

/** Supprime complètement la surveillance d'une variable (après suppression en base). */
export function oublierVariable(variableId) {
  arreterSurveillance(variableId);
  etats.delete(variableId);
}

/** Au démarrage du serveur : charge les variables actives et lance leurs tâches. */
export async function demarrerSupervision() {
  const variables = await listerVariablesActives();
  variables.forEach(planifierVariable);
  console.log(`[supervision] ${variables.length} variable(s) surveillée(s)`);
}

/** Arrête toutes les tâches (à l'arrêt du serveur). */
export function arreterSupervision() {
  [...taches.keys()].forEach(arreterSurveillance);
}

/** État d'une variable pour l'affichage (en ligne, dernière valeur, erreur...). */
export function etatVariable(variable) {
  if (!variable.actif) return { statut: 'inactif', valeur: null, horodatage: null, erreur: null };
  const etat = etats.get(variable.id);
  if (!etat) return { statut: 'attente', valeur: null, horodatage: null, erreur: null };
  return {
    statut: etat.enLigne ? 'en_ligne' : 'hors_ligne',
    valeur: etat.valeur,
    horodatage: etat.horodatage,
    erreur: etat.erreur,
  };
}
