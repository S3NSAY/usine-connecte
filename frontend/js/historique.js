/**
 * Page Historique : graphique et statistiques d'une variable sur une période,
 * et export des mesures au format CSV.
 */
import { api } from './api.js';
import {
  couleursGraphique, echapper, formaterNombre, jeuxSeuils, notifier, optionsGraphique,
  recolorerGraphique, versChampDate,
} from './commun.js';

const filtres = document.getElementById('filtres');
const choixVariable = document.getElementById('variable');
const champDebut = document.getElementById('debut');
const champFin = document.getElementById('fin');
const boutonExporter = document.getElementById('bouton-exporter');
const conteneurGraphique = document.querySelector('.uc-graphique-grand');
const messageGraphique = document.getElementById('message-graphique');

let variables = [];
let graphique = null;

/** Période choisie, en dates ISO. La minute de fin est incluse en entier. */
function lirePeriode() {
  if (!champDebut.value || !champFin.value) return null;
  const debut = new Date(champDebut.value);
  const fin = new Date(champFin.value);
  fin.setSeconds(59, 999);
  return { debut: debut.toISOString(), fin: fin.toISOString() };
}

function definirPeriode(minutes) {
  const maintenant = new Date();
  champFin.value = versChampDate(maintenant);
  champDebut.value = versChampDate(new Date(maintenant.getTime() - minutes * 60000));
}

function afficherStatistiques(stats, unite = '') {
  const suffixe = unite ? ` ${unite}` : '';
  document.getElementById('stat-nombre').textContent = formaterNombre(stats?.nombre ?? null);
  document.getElementById('stat-min').textContent = stats?.min !== null && stats ? `${formaterNombre(stats.min)}${suffixe}` : '—';
  document.getElementById('stat-max').textContent = stats?.max !== null && stats ? `${formaterNombre(stats.max)}${suffixe}` : '—';
  document.getElementById('stat-moyenne').textContent = stats?.moyenne !== null && stats ? `${formaterNombre(stats.moyenne)}${suffixe}` : '—';
}

function afficherMessage(icone, texte) {
  conteneurGraphique.classList.add('d-none');
  messageGraphique.classList.remove('d-none');
  messageGraphique.innerHTML = `<i class="bi bi-${icone}"></i>${texte}`;
}

/** Libellé de l'axe horizontal : heure seule si la période est courte, sinon date + heure. */
function formateurDate(debut, fin) {
  const unJour = 24 * 3600 * 1000;
  if (new Date(fin) - new Date(debut) <= unJour) {
    return (d) => new Date(d).toLocaleTimeString('fr-FR');
  }
  return (d) => new Date(d).toLocaleString('fr-FR', {
    day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit',
  });
}

function dessinerGraphique(variable, points, periode) {
  const formater = formateurDate(periode.debut, periode.fin);
  const labels = points.map((p) => formater(p.horodatage));
  const c = couleursGraphique();
  const jeux = [{
    label: variable.nom,
    data: points.map((p) => p.valeur),
    borderColor: c.ligne,
    backgroundColor: c.remplissage,
    borderWidth: 2,
    pointRadius: points.length > 120 ? 0 : 2,
    tension: 0.25,
    fill: true,
  }, ...jeuxSeuils(variable, labels.length)];

  if (!graphique) {
    graphique = new window.Chart(document.getElementById('graphique'), {
      type: 'line',
      data: { labels, datasets: jeux },
      options: optionsGraphique(),
    });
    graphique.options.plugins.legend.display = true;
    graphique.options.plugins.legend.labels = { boxWidth: 12, color: c.texte };
    graphique.update('none');
  } else {
    graphique.data.labels = labels;
    graphique.data.datasets = jeux;
    graphique.update('none');
  }
}

async function afficher(evenement) {
  evenement?.preventDefault();
  const periode = lirePeriode();
  if (!periode) return notifier('Choisissez une date de début et de fin.', 'danger');

  if (choixVariable.value === 'toutes') {
    afficherStatistiques(null);
    document.getElementById('info-echantillon').textContent = '';
    afficherMessage('info-circle', 'Le graphique affiche une variable à la fois.<br>« Toutes les variables » sert à l\'export CSV.');
    return;
  }

  const variable = variables.find((v) => v.id === Number(choixVariable.value));
  if (!variable) return;
  document.getElementById('titre-graphique').innerHTML = `<i class="bi bi-graph-up me-2"></i>${echapper(variable.nom)}${variable.unite ? ` (${echapper(variable.unite)})` : ''}`;

  try {
    const parametres = new URLSearchParams({ variable_id: variable.id, ...periode });
    const resultat = await api.get(`/mesures?${parametres}`);
    afficherStatistiques(resultat.statistiques, variable.unite);
    document.getElementById('info-echantillon').textContent = resultat.echantillonne
      ? `${formaterNombre(resultat.points.length)} points affichés sur ${formaterNombre(resultat.statistiques.nombre)}`
      : '';

    if (!resultat.points.length) {
      afficherMessage('calendar-x', 'Aucune mesure sur cette période.');
      return;
    }
    messageGraphique.classList.add('d-none');
    conteneurGraphique.classList.remove('d-none');
    dessinerGraphique(variable, resultat.points, periode);
  } catch (err) {
    notifier(err.message, 'danger');
  }
}

/** Télécharge le CSV généré par le backend (librairie export-to-csv). */
async function exporter() {
  const periode = lirePeriode();
  if (!periode) return notifier('Choisissez une date de début et de fin.', 'danger');
  boutonExporter.disabled = true;
  try {
    const parametres = new URLSearchParams({ variable_id: choixVariable.value, ...periode });
    const reponse = await fetch(`/api/mesures/export?${parametres}`);
    if (!reponse.ok) {
      const erreur = await reponse.json().catch(() => ({ erreurs: ['Export impossible.'] }));
      throw new Error(erreur.erreurs.join(' '));
    }
    const nomFichier = reponse.headers.get('Content-Disposition')?.match(/filename="(.+)"/)?.[1] ?? 'mesures.csv';
    const lien = document.createElement('a');
    lien.href = URL.createObjectURL(await reponse.blob());
    lien.download = nomFichier;
    lien.click();
    URL.revokeObjectURL(lien.href);
    notifier(`Export terminé : ${nomFichier}`);
  } catch (err) {
    notifier(err.message, 'danger');
  } finally {
    boutonExporter.disabled = false;
  }
}

async function initialiser() {
  definirPeriode(60);
  try {
    variables = await api.get('/variables');
  } catch (err) {
    notifier(err.message, 'danger');
  }

  if (!variables.length) {
    choixVariable.innerHTML = '<option value="">Aucune variable</option>';
    afficherMessage('inbox', 'Aucune variable configurée.<br><a href="configuration.html">Ajouter une variable</a>');
    return;
  }

  choixVariable.innerHTML = variables
    .map((v) => `<option value="${v.id}">${echapper(v.nom)}${v.unite ? ` (${echapper(v.unite)})` : ''}</option>`)
    .join('') + '<option value="toutes">Toutes les variables (export CSV)</option>';

  // Variable demandée dans l'URL (ex : historique.html?variable=3)
  const demandee = new URLSearchParams(window.location.search).get('variable');
  if (demandee && variables.some((v) => String(v.id) === demandee)) choixVariable.value = demandee;

  filtres.addEventListener('submit', afficher);
  choixVariable.addEventListener('change', () => afficher());
  boutonExporter.addEventListener('click', exporter);
  document.querySelectorAll('[data-minutes]').forEach((bouton) => {
    bouton.addEventListener('click', () => {
      definirPeriode(Number(bouton.dataset.minutes));
      afficher();
    });
  });
  document.addEventListener('theme-change', () => {
    if (!graphique) return;
    graphique.options.plugins.legend.labels.color = couleursGraphique().texte;
    recolorerGraphique(graphique);
  });

  afficher();
}

initialiser();
