/**
 * Routes /api/mesures : consultation et export de l'historique.
 *
 *   GET /api/mesures?variable_id=1&debut=...&fin=...         mesures sur une période (JSON)
 *   GET /api/mesures/export?variable_id=1&debut=...&fin=...  même chose en fichier CSV
 *       (variable_id=toutes pour exporter toutes les variables)
 */
import { Router } from 'express';
import { asString, generateCsv, mkConfig } from 'export-to-csv';
import { mesuresEntre } from '../models/mesures.js';
import { lireDate } from '../validation.js';

const router = Router();

/** Nombre maximum de points renvoyés pour un graphique (au-delà, on échantillonne). */
const POINTS_MAX_GRAPHIQUE = 2000;

/** Lit et vérifie les paramètres communs : variable et période. */
function lirePeriode(req, res) {
  const debut = lireDate(req.query.debut);
  const fin = lireDate(req.query.fin);
  const toutes = req.query.variable_id === 'toutes';
  const variableId = toutes ? null : Number(req.query.variable_id);

  const erreurs = [];
  if (!toutes && !(Number.isInteger(variableId) && variableId > 0)) erreurs.push('Choisissez une variable.');
  if (!debut || !fin) erreurs.push('Les dates de début et de fin sont obligatoires.');
  else if (debut >= fin) erreurs.push('La date de début doit être avant la date de fin.');

  if (erreurs.length) {
    res.status(400).json({ erreurs });
    return null;
  }
  return { variableId, debut, fin };
}

/** Formate une date en "2026-12-10 08:30:15" (heure locale), lisible dans Excel. */
function formaterDate(date) {
  const d = new Date(date);
  const deux = (n) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${deux(d.getMonth() + 1)}-${deux(d.getDate())} `
    + `${deux(d.getHours())}:${deux(d.getMinutes())}:${deux(d.getSeconds())}`;
}

router.get('/', async (req, res) => {
  const periode = lirePeriode(req, res);
  if (!periode) return;

  const lignes = await mesuresEntre(periode.variableId, periode.debut, periode.fin);

  // Si la période contient énormément de points, on en garde un sur N pour le graphique
  const pas = Math.ceil(lignes.length / POINTS_MAX_GRAPHIQUE) || 1;
  const points = lignes
    .filter((_, i) => i % pas === 0)
    .map((l) => ({ horodatage: l.horodatage, valeur: l.valeur }));

  // Statistiques calculées sur toutes les mesures (pas seulement les points affichés)
  let statistiques = { nombre: 0, min: null, max: null, moyenne: null };
  if (lignes.length) {
    let min = Infinity;
    let max = -Infinity;
    let somme = 0;
    for (const { valeur } of lignes) {
      min = Math.min(min, valeur);
      max = Math.max(max, valeur);
      somme += valeur;
    }
    const moyenne = Math.round((somme / lignes.length) * 1000) / 1000;
    statistiques = { nombre: lignes.length, min, max, moyenne };
  }

  res.json({ statistiques, echantillonne: pas > 1, points });
});

router.get('/export', async (req, res) => {
  const periode = lirePeriode(req, res);
  if (!periode) return;

  const lignes = await mesuresEntre(periode.variableId, periode.debut, periode.fin);
  if (!lignes.length) {
    return res.status(404).json({ erreurs: ['Aucune mesure sur cette période.'] });
  }

  const donnees = lignes.map((l) => ({
    variable: l.nom,
    horodatage: formaterDate(l.horodatage),
    valeur: l.valeur,
    unite: l.unite ?? '',
  }));

  // Séparateur ";" et virgule décimale : le fichier s'ouvre directement dans Excel en français
  const configCsv = mkConfig({
    fieldSeparator: ';',
    decimalSeparator: ',',
    useBom: true,
    columnHeaders: [
      { key: 'variable', displayLabel: 'Variable' },
      { key: 'horodatage', displayLabel: 'Horodatage' },
      { key: 'valeur', displayLabel: 'Valeur' },
      { key: 'unite', displayLabel: 'Unité' },
    ],
  });
  const csv = asString(generateCsv(configCsv)(donnees));

  const nomFichier = `mesures_${formaterDate(periode.debut).replace(/[ :]/g, '-')}`
    + `_${formaterDate(periode.fin).replace(/[ :]/g, '-')}.csv`;
  res.setHeader('Content-Type', 'text/csv; charset=utf-8');
  res.setHeader('Content-Disposition', `attachment; filename="${nomFichier}"`);
  res.send(csv);
});

export default router;
