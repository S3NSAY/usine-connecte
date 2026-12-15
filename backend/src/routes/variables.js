/**
 * Routes /api/variables : gestion des paramètres de surveillance.
 *
 *   GET    /api/variables               liste des variables + leur état en direct
 *   GET    /api/variables/:id           une variable
 *   POST   /api/variables               ajouter une variable
 *   PUT    /api/variables/:id           modifier une variable
 *   DELETE /api/variables/:id           supprimer une variable (et ses mesures)
 *   POST   /api/variables/test          tester une lecture sans rien enregistrer
 *   GET    /api/variables/:id/mesures   dernières valeurs (graphique temps réel)
 */
import { Router } from 'express';
import { lireVariable } from '../modbus.js';
import { dernieresMesures } from '../models/mesures.js';
import {
  creerVariable, listerVariables, modifierVariable, supprimerVariable, trouverVariable,
} from '../models/variables.js';
import { etatVariable, oublierVariable, planifierVariable } from '../scheduler.js';
import { validerVariable } from '../validation.js';

const router = Router();

/** Ajoute l'état en direct (en ligne, dernière valeur, alerte) à une variable. */
function avecEtat(variable) {
  const etat = etatVariable(variable);
  let alerte = null;
  if (etat.valeur !== null) {
    if (variable.seuil_max !== null && etat.valeur > variable.seuil_max) alerte = 'haute';
    else if (variable.seuil_min !== null && etat.valeur < variable.seuil_min) alerte = 'basse';
  }
  return { ...variable, etat: { ...etat, alerte } };
}

/** Lit l'id dans l'URL ; renvoie null s'il n'est pas valide. */
function lireId(req) {
  const id = Number(req.params.id);
  return Number.isInteger(id) && id > 0 ? id : null;
}

router.get('/', async (req, res) => {
  const variables = await listerVariables();
  res.json(variables.map(avecEtat));
});

// Déclarée avant "/:id" pour que "test" ne soit pas pris pour un id
router.post('/test', async (req, res) => {
  const { erreurs, donnees } = validerVariable({ nom: 'test', ...req.body });
  if (erreurs.length) return res.status(400).json({ erreurs });
  try {
    const { valeur, brute } = await lireVariable(donnees);
    res.json({ ok: true, valeur, brute });
  } catch (err) {
    res.status(502).json({ ok: false, erreurs: [err.message] });
  }
});

router.get('/:id', async (req, res) => {
  const id = lireId(req);
  const variable = id && await trouverVariable(id);
  if (!variable) return res.status(404).json({ erreurs: ['Variable introuvable.'] });
  res.json(avecEtat(variable));
});

router.post('/', async (req, res) => {
  const { erreurs, donnees } = validerVariable(req.body);
  if (erreurs.length) return res.status(400).json({ erreurs });
  const variable = await creerVariable(donnees);
  planifierVariable(variable); // la surveillance démarre tout de suite
  res.status(201).json(avecEtat(variable));
});

router.put('/:id', async (req, res) => {
  const id = lireId(req);
  if (!id) return res.status(404).json({ erreurs: ['Variable introuvable.'] });
  const { erreurs, donnees } = validerVariable(req.body);
  if (erreurs.length) return res.status(400).json({ erreurs });
  const variable = await modifierVariable(id, donnees);
  if (!variable) return res.status(404).json({ erreurs: ['Variable introuvable.'] });
  planifierVariable(variable); // la tâche est recréée avec les nouveaux paramètres
  res.json(avecEtat(variable));
});

router.delete('/:id', async (req, res) => {
  const id = lireId(req);
  const supprimee = id && await supprimerVariable(id);
  if (!supprimee) return res.status(404).json({ erreurs: ['Variable introuvable.'] });
  oublierVariable(id); // la tâche est arrêtée
  res.status(204).end();
});

router.get('/:id/mesures', async (req, res) => {
  const id = lireId(req);
  if (!id) return res.status(404).json({ erreurs: ['Variable introuvable.'] });
  const limite = Math.min(Math.max(Number(req.query.limit) || 60, 1), 1000);
  const mesures = await dernieresMesures(id, limite);
  res.json(mesures);
});

export default router;
