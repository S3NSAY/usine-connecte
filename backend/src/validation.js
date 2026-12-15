/**
 * Vérification des données envoyées par le formulaire de configuration.
 * On ne fait jamais confiance au navigateur : tout est revérifié ici.
 */

/** Fréquences de lecture proposées (en secondes). */
export const FREQUENCES = [1, 2, 5, 10, 15, 30, 60, 120, 300, 600, 900, 1800, 3600];

export const TYPES_REGISTRE = ['holding', 'input'];
export const TYPES_DONNEE = ['int16', 'uint16', 'float32', 'float32_inverse'];

// Adresse IPv4 (ex : 192.168.1.10) ou nom d'hôte (ex : simulateur, automate-ligne1.local)
const REGEX_IPV4 = /^(25[0-5]|2[0-4]\d|1?\d?\d)(\.(25[0-5]|2[0-4]\d|1?\d?\d)){3}$/;
const REGEX_HOTE = /^[a-zA-Z0-9]([a-zA-Z0-9-]{0,61}[a-zA-Z0-9])?(\.[a-zA-Z0-9]([a-zA-Z0-9-]{0,61}[a-zA-Z0-9])?)*$/;

const estVide = (v) => v === undefined || v === null || String(v).trim() === '';

function entier(valeur, min, max) {
  const n = Number(valeur);
  return Number.isInteger(n) && n >= min && n <= max ? n : null;
}

function decimal(valeur) {
  const n = Number(String(valeur).replace(',', '.'));
  return Number.isFinite(n) ? n : null;
}

/**
 * Valide une variable et renvoie { erreurs, donnees }.
 * - erreurs : liste de messages lisibles (vide si tout est correct)
 * - donnees : objet nettoyé, prêt à être enregistré
 */
export function validerVariable(corps = {}) {
  const erreurs = [];
  const d = {};

  d.nom = String(corps.nom ?? '').trim();
  if (!d.nom) erreurs.push('Le nom est obligatoire.');
  else if (d.nom.length > 100) erreurs.push('Le nom ne doit pas dépasser 100 caractères.');

  d.ip = String(corps.ip ?? '').trim();
  if (!d.ip) erreurs.push("L'adresse IP de l'automate est obligatoire.");
  else {
    // Que des chiffres et des points : ce doit être une IPv4 complète et correcte
    const ressembleAUneIp = /^[\d.]+$/.test(d.ip);
    const valide = ressembleAUneIp ? REGEX_IPV4.test(d.ip) : REGEX_HOTE.test(d.ip);
    if (!valide) erreurs.push("L'adresse IP n'est pas valide (ex : 192.168.1.10).");
  }

  d.port = estVide(corps.port) ? 502 : entier(corps.port, 1, 65535);
  if (d.port === null) erreurs.push('Le port doit être un entier entre 1 et 65535.');

  d.unit_id = estVide(corps.unit_id) ? 1 : entier(corps.unit_id, 0, 255);
  if (d.unit_id === null) erreurs.push("L'identifiant Modbus (unit ID) doit être entre 0 et 255.");

  d.type_registre = corps.type_registre || 'holding';
  if (!TYPES_REGISTRE.includes(d.type_registre)) erreurs.push('Type de registre inconnu.');

  d.registre = entier(corps.registre, 0, 65535);
  if (d.registre === null) erreurs.push("L'adresse du registre doit être un entier entre 0 et 65535.");

  d.type_donnee = corps.type_donnee || 'int16';
  if (!TYPES_DONNEE.includes(d.type_donnee)) erreurs.push('Type de donnée inconnu.');

  d.coefficient = estVide(corps.coefficient) ? 1 : decimal(corps.coefficient);
  if (d.coefficient === null || d.coefficient === 0) erreurs.push('Le coefficient doit être un nombre différent de 0.');

  d.unite = estVide(corps.unite) ? null : String(corps.unite).trim();
  if (d.unite && d.unite.length > 20) erreurs.push("L'unité ne doit pas dépasser 20 caractères.");

  d.frequence = Number(corps.frequence ?? 5);
  if (!FREQUENCES.includes(d.frequence)) erreurs.push('Fréquence de lecture non autorisée.');

  d.seuil_min = estVide(corps.seuil_min) ? null : decimal(corps.seuil_min);
  d.seuil_max = estVide(corps.seuil_max) ? null : decimal(corps.seuil_max);
  if (!estVide(corps.seuil_min) && d.seuil_min === null) erreurs.push('Le seuil minimum doit être un nombre.');
  if (!estVide(corps.seuil_max) && d.seuil_max === null) erreurs.push('Le seuil maximum doit être un nombre.');
  if (d.seuil_min !== null && d.seuil_max !== null && d.seuil_min >= d.seuil_max) {
    erreurs.push('Le seuil minimum doit être inférieur au seuil maximum.');
  }

  d.actif = corps.actif === undefined ? true : corps.actif === true || corps.actif === 'true' || corps.actif === 1;

  return { erreurs, donnees: d };
}

/**
 * Lit une date envoyée par le navigateur (ex : "2026-12-10T08:30").
 * Sans fuseau précisé, elle est interprétée à l'heure locale du serveur.
 */
export function lireDate(valeur) {
  if (estVide(valeur)) return null;
  const date = new Date(valeur);
  return Number.isNaN(date.getTime()) ? null : date;
}
