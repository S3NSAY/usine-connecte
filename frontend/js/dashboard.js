/**
 * Tableau de bord : une carte par variable active, avec sa valeur en direct
 * et un graphique Chart.js, rafraîchis toutes les 2 secondes.
 */
import { api } from './api.js';
import {
  couleursGraphique, formaterHeure, formaterNombre, ilYA, jeuxSeuils, libelleFrequence,
  LIBELLES_STATUT, notifier, optionsGraphique, recolorerGraphique,
} from './commun.js';

const PERIODE_RAFRAICHISSEMENT_MS = 2000;

const grille = document.getElementById('grille-variables');
const etatVide = document.getElementById('etat-vide');
const choixFenetre = document.getElementById('choix-fenetre');
const boutonPause = document.getElementById('bouton-pause');
const infoPause = document.getElementById('info-pause');

/** Cartes affichées : id de variable -> { element, graphique, signatureSeuils } */
const cartes = new Map();
let enPause = false;
let erreurAffichee = false;

/** Renvoie "haute", "basse" ou null selon les seuils de la variable. */
function alerteDe(variable, valeur) {
  if (valeur === null || valeur === undefined) return null;
  if (variable.seuil_max !== null && valeur > variable.seuil_max) return 'haute';
  if (variable.seuil_min !== null && valeur < variable.seuil_min) return 'basse';
  return null;
}

/** Crée la carte HTML et le graphique d'une variable. */
function creerCarte(variable) {
  const colonne = document.createElement('div');
  colonne.className = 'col-12 col-md-6 col-xl-4';
  colonne.innerHTML = `
    <article class="uc-carte uc-variable p-3">
      <div class="d-flex align-items-center gap-2 mb-2">
        <span class="uc-pastille" data-pastille></span>
        <h2 class="uc-variable-nom h6 m-0 flex-grow-1" data-nom></h2>
        <span class="badge rounded-pill uc-badge-doux" data-frequence title="Fréquence de lecture"></span>
        <a class="text-body-secondary" href="historique.html?variable=${variable.id}" title="Voir l'historique" aria-label="Voir l'historique">
          <i class="bi bi-clock-history"></i></a>
      </div>
      <div class="d-flex align-items-baseline justify-content-between gap-2">
        <div class="text-nowrap"><span class="uc-valeur" data-valeur>—</span><span class="uc-unite" data-unite></span></div>
        <span class="badge uc-badge-alerte d-none" data-alerte></span>
      </div>
      <div class="uc-meta mb-2 text-truncate" data-statut>&nbsp;</div>
      <div class="uc-graphique"><canvas aria-label="Évolution de la variable"></canvas></div>
      <div class="uc-meta mt-2 d-flex justify-content-between gap-2">
        <span class="text-truncate" data-source></span><span class="text-nowrap" data-seuils></span>
      </div>
    </article>`;
  grille.append(colonne);

  const c = couleursGraphique();
  const graphique = new window.Chart(colonne.querySelector('canvas'), {
    type: 'line',
    data: {
      labels: [],
      datasets: [{
        label: variable.nom,
        data: [],
        borderColor: c.ligne,
        backgroundColor: c.remplissage,
        borderWidth: 2,
        pointRadius: 0,
        tension: 0.3,
        fill: true,
      }],
    },
    options: optionsGraphique({ compact: true }),
  });

  const carte = { element: colonne, graphique, signatureSeuils: null };
  cartes.set(variable.id, carte);
  return carte;
}

/** Met à jour le texte de la carte (valeur, état, alerte...). */
function mettreAJourCarte(carte, variable, mesures) {
  const el = (attribut) => carte.element.querySelector(`[data-${attribut}]`);
  const derniere = mesures.at(-1);
  const valeur = variable.etat.valeur ?? derniere?.valeur ?? null;
  const horodatage = variable.etat.horodatage ?? derniere?.horodatage ?? null;
  const alerte = alerteDe(variable, valeur);
  const statut = variable.etat.statut;

  const article = carte.element.querySelector('article');
  article.classList.toggle('alerte', Boolean(alerte));
  article.classList.toggle('hors_ligne', statut === 'hors_ligne');

  el('pastille').className = `uc-pastille ${statut}`;
  el('pastille').title = LIBELLES_STATUT[statut];
  el('nom').textContent = variable.nom;
  el('nom').title = variable.nom;
  el('frequence').textContent = libelleFrequence(variable.frequence);
  el('valeur').textContent = formaterNombre(valeur);
  el('unite').textContent = variable.unite ?? '';

  const badgeAlerte = el('alerte');
  badgeAlerte.classList.toggle('d-none', !alerte);
  if (alerte === 'haute') badgeAlerte.innerHTML = `<i class="bi bi-arrow-up"></i> &gt; ${formaterNombre(variable.seuil_max)}`;
  if (alerte === 'basse') badgeAlerte.innerHTML = `<i class="bi bi-arrow-down"></i> &lt; ${formaterNombre(variable.seuil_min)}`;

  const statutTexte = el('statut');
  statutTexte.classList.toggle('text-danger', statut === 'hors_ligne');
  if (statut === 'hors_ligne') {
    statutTexte.textContent = `Hors ligne : ${variable.etat.erreur}`;
    statutTexte.title = variable.etat.erreur;
  } else {
    statutTexte.textContent = `${LIBELLES_STATUT[statut]} · ${ilYA(horodatage)}`;
    statutTexte.title = horodatage ? `Dernière lecture : ${formaterHeure(horodatage)}` : '';
  }

  el('source').textContent = `${variable.ip}:${variable.port} · ${variable.type_registre === 'input' ? 'IR' : 'HR'} ${variable.registre}`;
  const seuils = [];
  if (variable.seuil_min !== null) seuils.push(`min ${formaterNombre(variable.seuil_min)}`);
  if (variable.seuil_max !== null) seuils.push(`max ${formaterNombre(variable.seuil_max)}`);
  el('seuils').textContent = seuils.join(' · ');

  // Graphique : courbe des dernières valeurs + lignes de seuil
  const { graphique } = carte;
  const labels = mesures.map((m) => formaterHeure(m.horodatage));
  graphique.data.labels = labels;
  graphique.data.datasets[0].data = mesures.map((m) => m.valeur);
  graphique.data.datasets[0].label = variable.nom;
  graphique.data.datasets.splice(1, Infinity, ...jeuxSeuils(variable, labels.length));
  graphique.update('none');

  return { statut, alerte };
}

/** Récupère l'état de toutes les variables et met à jour la page. */
async function rafraichir() {
  if (enPause) return;
  let variables;
  try {
    variables = (await api.get('/variables')).filter((v) => v.actif);
    erreurAffichee = false;
  } catch (err) {
    if (!erreurAffichee) notifier(err.message, 'danger');
    erreurAffichee = true;
    return;
  }

  // Supprime les cartes des variables supprimées ou mises en pause
  const ids = new Set(variables.map((v) => v.id));
  for (const [id, carte] of cartes) {
    if (!ids.has(id)) {
      carte.graphique.destroy();
      carte.element.remove();
      cartes.delete(id);
    }
  }

  etatVide.classList.toggle('d-none', variables.length > 0);

  const limite = Number(choixFenetre.value);
  const historiques = await Promise.all(
    variables.map((v) => api.get(`/variables/${v.id}/mesures?limit=${limite}`).catch(() => [])),
  );

  let enLigne = 0;
  let alertes = 0;
  variables.forEach((variable, i) => {
    const carte = cartes.get(variable.id) ?? creerCarte(variable);
    const { statut, alerte } = mettreAJourCarte(carte, variable, historiques[i]);
    if (statut === 'en_ligne') enLigne += 1;
    if (alerte) alertes += 1;
  });

  document.getElementById('kpi-total').textContent = variables.length;
  document.getElementById('kpi-en-ligne').textContent = `${enLigne} / ${variables.length}`;
  document.getElementById('kpi-alertes').textContent = alertes;
  document.getElementById('kpi-maj').textContent = formaterHeure(new Date());
}

/* ---- Boutons ---- */
boutonPause.addEventListener('click', () => {
  enPause = !enPause;
  boutonPause.innerHTML = enPause
    ? '<i class="bi bi-play-fill"></i> Reprendre'
    : '<i class="bi bi-pause-fill"></i> Pause';
  infoPause.classList.toggle('d-none', !enPause);
  infoPause.textContent = enPause
    ? "Affichage en pause : l'enregistrement des mesures continue sur le serveur."
    : '';
  if (!enPause) rafraichir();
});

choixFenetre.addEventListener('change', rafraichir);

document.addEventListener('theme-change', () => {
  cartes.forEach((carte) => recolorerGraphique(carte.graphique, { compact: true }));
});

rafraichir();
setInterval(rafraichir, PERIODE_RAFRAICHISSEMENT_MS);
