/**
 * Page Configuration : ajouter, modifier, tester, mettre en pause et supprimer
 * les variables à surveiller.
 */
import { api } from './api.js';
import {
  echapper, formaterNombre, libelleFrequence, LIBELLES_DONNEE, LIBELLES_REGISTRE,
  LIBELLES_STATUT, notifier,
} from './commun.js';

/** Variables du simulateur, pour remplir le formulaire en un clic pendant la démo. */
const EXEMPLES = [
  { nom: 'Température four', unite: '°C', registre: 0, type_donnee: 'int16', coefficient: 0.1, frequence: 1, seuil_max: 225 },
  { nom: 'Pression ligne', unite: 'bar', registre: 1, type_donnee: 'int16', coefficient: 0.01, frequence: 2, seuil_min: 4.5, seuil_max: 5.6 },
  { nom: 'Vitesse moteur', unite: 'tr/min', registre: 2, type_donnee: 'int16', coefficient: 1, frequence: 1 },
  { nom: 'Niveau cuve', unite: '%', registre: 3, type_donnee: 'int16', coefficient: 0.1, frequence: 5, seuil_min: 25, seuil_max: 85 },
  { nom: 'Température ambiante', unite: '°C', type_registre: 'input', registre: 4, type_donnee: 'int16', coefficient: 0.1, frequence: 10 },
  { nom: 'Débit', unite: 'm³/h', registre: 10, type_donnee: 'float32', coefficient: 1, frequence: 2 },
  { nom: 'Énergie consommée', unite: 'kWh', registre: 12, type_donnee: 'float32', coefficient: 1, frequence: 10 },
].map((e) => ({
  ip: 'simulateur', port: 502, unit_id: 1, type_registre: 'holding', seuil_min: '', seuil_max: '', ...e,
}));

const formulaire = document.getElementById('formulaire');
const zoneMessage = document.getElementById('zone-message');
const titreFormulaire = document.getElementById('titre-formulaire');
const boutonAnnuler = document.getElementById('bouton-annuler');
const boutonTester = document.getElementById('bouton-tester');
const boutonEnregistrer = document.getElementById('bouton-enregistrer');
const corpsTableau = document.getElementById('corps-tableau');
const modaleSuppression = new window.bootstrap.Modal('#modale-suppression');

let variables = [];
let idEnEdition = null;
let idASupprimer = null;

/* ------------------------------------------------------------------ */
/*  Formulaire                                                         */
/* ------------------------------------------------------------------ */

/** Remplit une liste déroulante à partir d'un tableau de valeurs. */
function remplirSelect(id, valeurs, libelle) {
  document.getElementById(id).innerHTML = valeurs
    .map((v) => `<option value="${v}">${echapper(libelle(v))}</option>`)
    .join('');
}

/** Lit les champs du formulaire et renvoie un objet prêt à envoyer à l'API. */
function lireFormulaire() {
  const donnees = Object.fromEntries(new FormData(formulaire));
  donnees.actif = document.getElementById('actif').checked;
  donnees.frequence = Number(donnees.frequence);
  return donnees;
}

/** Remplit le formulaire avec une variable (modification ou exemple). */
function remplirFormulaire(v) {
  const texte = (valeur) => (valeur === null || valeur === undefined ? '' : String(valeur));
  ['nom', 'unite', 'ip', 'port', 'unit_id', 'type_registre', 'registre', 'type_donnee', 'frequence']
    .forEach((champ) => { formulaire.elements[champ].value = texte(v[champ]); });
  // Champs décimaux : affichés avec une virgule, à la française (0,1)
  ['coefficient', 'seuil_min', 'seuil_max']
    .forEach((champ) => { formulaire.elements[champ].value = texte(v[champ]).replace('.', ','); });
  document.getElementById('actif').checked = v.actif !== false;
}

function afficherMessage(type, html) {
  zoneMessage.innerHTML = `<div class="alert alert-${type} mb-0 py-2 small">${html}</div>`;
}

function afficherErreurs(erreurs) {
  const liste = erreurs.map((e) => `<li>${echapper(e)}</li>`).join('');
  afficherMessage('danger', `<ul class="mb-0 ps-3">${liste}</ul>`);
}

function reinitialiserFormulaire() {
  idEnEdition = null;
  formulaire.reset();
  formulaire.elements.frequence.value = '5';
  zoneMessage.innerHTML = '';
  titreFormulaire.innerHTML = '<i class="bi bi-plus-circle me-2"></i>Nouvelle variable';
  boutonEnregistrer.innerHTML = '<i class="bi bi-check-lg me-1"></i>Enregistrer';
  boutonAnnuler.classList.add('d-none');
  afficherTableau();
}

function commencerModification(id) {
  const variable = variables.find((v) => v.id === id);
  if (!variable) return;
  idEnEdition = id;
  remplirFormulaire(variable);
  zoneMessage.innerHTML = '';
  titreFormulaire.innerHTML = `<i class="bi bi-pencil me-2"></i>Modifier : ${echapper(variable.nom)}`;
  boutonEnregistrer.innerHTML = '<i class="bi bi-check-lg me-1"></i>Mettre à jour';
  boutonAnnuler.classList.remove('d-none');
  afficherTableau();
  formulaire.scrollIntoView({ behavior: 'smooth', block: 'start' });
  formulaire.elements.nom.focus({ preventScroll: true });
}

async function enregistrer(evenement) {
  evenement.preventDefault();
  boutonEnregistrer.disabled = true;
  try {
    const donnees = lireFormulaire();
    if (idEnEdition) {
      await api.put(`/variables/${idEnEdition}`, donnees);
      notifier(`« ${donnees.nom} » mise à jour. La surveillance a été relancée.`);
    } else {
      await api.post('/variables', donnees);
      notifier(`« ${donnees.nom} » ajoutée. La surveillance démarre.`);
    }
    reinitialiserFormulaire();
    await chargerVariables();
  } catch (err) {
    afficherErreurs(err.erreurs ?? [err.message]);
  } finally {
    boutonEnregistrer.disabled = false;
  }
}

async function tester() {
  boutonTester.disabled = true;
  afficherMessage('secondary', '<span class="spinner-border spinner-border-sm me-2"></span>Lecture de l\'automate en cours…');
  try {
    const donnees = lireFormulaire();
    const resultat = await api.post('/variables/test', donnees);
    const unite = donnees.unite ? ` ${echapper(donnees.unite)}` : '';
    afficherMessage('success', `<i class="bi bi-check-circle me-1"></i>Lecture réussie : <strong>${formaterNombre(resultat.valeur)}${unite}</strong>
      <span class="text-body-secondary">(valeur brute ${formaterNombre(resultat.brute, 4)})</span>`);
  } catch (err) {
    afficherErreurs(err.erreurs ?? [err.message]);
  } finally {
    boutonTester.disabled = false;
  }
}

/* ------------------------------------------------------------------ */
/*  Tableau des variables                                              */
/* ------------------------------------------------------------------ */
function badgeEtat(v) {
  const statut = v.etat.statut;
  const classes = {
    en_ligne: 'text-bg-success', hors_ligne: 'text-bg-danger', attente: 'text-bg-warning', inactif: 'text-bg-secondary',
  };
  const titre = statut === 'hors_ligne' ? ` title="${echapper(v.etat.erreur)}"` : '';
  return `<span class="badge ${classes[statut]}"${titre}>${LIBELLES_STATUT[statut]}</span>`;
}

function afficherTableau() {
  document.getElementById('compteur').textContent = variables.length;
  document.getElementById('tableau-vide').classList.toggle('d-none', variables.length > 0);

  corpsTableau.innerHTML = variables.map((v) => `
    <tr class="${v.id === idEnEdition ? 'en-edition' : ''} ${v.actif ? '' : 'inactif'}">
      <td>
        <div class="fw-semibold">${echapper(v.nom)}</div>
        <div class="small text-body-secondary">${v.etat.valeur !== null ? `${formaterNombre(v.etat.valeur)} ${echapper(v.unite ?? '')}` : echapper(v.unite ?? '')}</div>
      </td>
      <td class="small"><code>${echapper(v.ip)}:${v.port}</code><div class="text-body-secondary">ID ${v.unit_id}</div></td>
      <td class="small" title="${echapper(LIBELLES_REGISTRE[v.type_registre])} · ${echapper(LIBELLES_DONNEE[v.type_donnee])}">
        ${v.type_registre === 'input' ? 'IR' : 'HR'} ${v.registre}
        <div class="text-body-secondary">${v.type_donnee}${Number(v.coefficient) !== 1 ? ` × ${formaterNombre(v.coefficient, 6)}` : ''}</div>
      </td>
      <td class="small text-nowrap">${libelleFrequence(v.frequence)}</td>
      <td>${badgeEtat(v)}</td>
      <td class="text-end uc-actions">
        <button class="btn btn-sm btn-outline-secondary" data-action="basculer" data-id="${v.id}"
          title="${v.actif ? 'Mettre en pause' : 'Reprendre la surveillance'}" aria-label="${v.actif ? 'Mettre en pause' : 'Reprendre'}">
          <i class="bi bi-${v.actif ? 'pause-fill' : 'play-fill'}"></i></button>
        <button class="btn btn-sm btn-outline-secondary" data-action="modifier" data-id="${v.id}" title="Modifier" aria-label="Modifier">
          <i class="bi bi-pencil"></i></button>
        <button class="btn btn-sm btn-outline-danger" data-action="supprimer" data-id="${v.id}" title="Supprimer" aria-label="Supprimer">
          <i class="bi bi-trash"></i></button>
      </td>
    </tr>`).join('');
}

async function chargerVariables() {
  try {
    variables = await api.get('/variables');
    afficherTableau();
  } catch (err) {
    notifier(err.message, 'danger');
  }
}

async function basculerActif(id) {
  const variable = variables.find((v) => v.id === id);
  if (!variable) return;
  try {
    await api.put(`/variables/${id}`, { ...variable, actif: !variable.actif });
    notifier(variable.actif ? `« ${variable.nom} » mise en pause.` : `Surveillance de « ${variable.nom} » reprise.`, 'info');
    await chargerVariables();
  } catch (err) {
    notifier(err.message, 'danger');
  }
}

function demanderSuppression(id) {
  const variable = variables.find((v) => v.id === id);
  if (!variable) return;
  idASupprimer = id;
  document.getElementById('nom-suppression').textContent = variable.nom;
  modaleSuppression.show();
}

async function confirmerSuppression() {
  const variable = variables.find((v) => v.id === idASupprimer);
  try {
    await api.supprimer(`/variables/${idASupprimer}`);
    modaleSuppression.hide();
    notifier(`« ${variable?.nom ?? 'Variable'} » supprimée.`);
    if (idEnEdition === idASupprimer) reinitialiserFormulaire();
    await chargerVariables();
  } catch (err) {
    notifier(err.message, 'danger');
  }
}

/* ------------------------------------------------------------------ */
/*  Initialisation                                                     */
/* ------------------------------------------------------------------ */
async function initialiser() {
  try {
    const options = await api.get('/options');
    remplirSelect('frequence', options.frequences, libelleFrequence);
    remplirSelect('type_registre', options.typesRegistre, (v) => LIBELLES_REGISTRE[v] ?? v);
    remplirSelect('type_donnee', options.typesDonnee, (v) => LIBELLES_DONNEE[v] ?? v);
    formulaire.elements.frequence.value = '5';
  } catch (err) {
    notifier(err.message, 'danger');
  }

  document.getElementById('liste-exemples').innerHTML = EXEMPLES.map((e, i) => `
    <li><button class="dropdown-item" type="button" data-exemple="${i}">
      ${echapper(e.nom)} <span class="text-body-secondary small">(${e.type_registre === 'input' ? 'IR' : 'HR'} ${e.registre})</span>
    </button></li>`).join('')
    + '<li><hr class="dropdown-divider"></li><li><span class="dropdown-item-text small text-body-secondary">Registres du simulateur d\'automate</span></li>';

  document.getElementById('liste-exemples').addEventListener('click', (e) => {
    const bouton = e.target.closest('[data-exemple]');
    if (!bouton) return;
    remplirFormulaire(EXEMPLES[Number(bouton.dataset.exemple)]);
    afficherMessage('info', '<i class="bi bi-info-circle me-1"></i>Exemple chargé : cliquez sur « Tester la lecture » puis « Enregistrer ».');
  });

  corpsTableau.addEventListener('click', (e) => {
    const bouton = e.target.closest('[data-action]');
    if (!bouton) return;
    const id = Number(bouton.dataset.id);
    if (bouton.dataset.action === 'modifier') commencerModification(id);
    if (bouton.dataset.action === 'basculer') basculerActif(id);
    if (bouton.dataset.action === 'supprimer') demanderSuppression(id);
  });

  formulaire.addEventListener('submit', enregistrer);
  boutonTester.addEventListener('click', tester);
  boutonAnnuler.addEventListener('click', reinitialiserFormulaire);
  document.getElementById('confirmer-suppression').addEventListener('click', confirmerSuppression);

  await chargerVariables();
  setInterval(chargerVariables, 5000); // met à jour les états (en ligne / hors ligne)
}

initialiser();
