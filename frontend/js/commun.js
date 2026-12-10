/**
 * Fonctions partagées par les 3 pages : thème clair/sombre, état du serveur,
 * notifications, mise en forme des nombres et des dates, couleurs des graphiques.
 */
import { api } from './api.js';

/* ------------------------------------------------------------------ */
/*  Thème clair / sombre                                              */
/* ------------------------------------------------------------------ */
const CLE_THEME = 'uc-theme';

function appliquerTheme(theme) {
  document.documentElement.setAttribute('data-bs-theme', theme);
  const icone = document.querySelector('#bouton-theme .bi');
  if (icone) icone.className = theme === 'dark' ? 'bi bi-sun' : 'bi bi-moon-stars';
  document.dispatchEvent(new CustomEvent('theme-change', { detail: theme }));
}

function initialiserTheme() {
  const bouton = document.getElementById('bouton-theme');
  appliquerTheme(document.documentElement.getAttribute('data-bs-theme') || 'light');
  bouton?.addEventListener('click', () => {
    const nouveau = document.documentElement.getAttribute('data-bs-theme') === 'dark' ? 'light' : 'dark';
    try { localStorage.setItem(CLE_THEME, nouveau); } catch { /* stockage indisponible */ }
    appliquerTheme(nouveau);
  });
}

/* ------------------------------------------------------------------ */
/*  Indicateur "serveur connecté" dans la barre de navigation         */
/* ------------------------------------------------------------------ */
async function verifierServeur() {
  const zone = document.getElementById('etat-serveur');
  if (!zone) return;
  try {
    await api.get('/sante');
    zone.innerHTML = '<span class="uc-pastille ok me-2"></span>Serveur connecté';
  } catch {
    zone.innerHTML = '<span class="uc-pastille erreur me-2"></span>Serveur injoignable';
  }
}

/* ------------------------------------------------------------------ */
/*  Notifications (toasts Bootstrap)                                   */
/* ------------------------------------------------------------------ */
export function notifier(message, type = 'success') {
  const conteneur = document.getElementById('notifications');
  if (!conteneur) return;
  const icones = { success: 'check-circle-fill', danger: 'exclamation-triangle-fill', info: 'info-circle-fill' };
  const element = document.createElement('div');
  element.className = `toast align-items-center text-bg-${type} border-0`;
  element.setAttribute('role', 'status');
  element.innerHTML = `
    <div class="d-flex">
      <div class="toast-body"><i class="bi bi-${icones[type] ?? icones.info} me-2"></i></div>
      <button type="button" class="btn-close btn-close-white me-2 m-auto" data-bs-dismiss="toast" aria-label="Fermer"></button>
    </div>`;
  element.querySelector('.toast-body').append(document.createTextNode(message));
  conteneur.append(element);
  const toast = new window.bootstrap.Toast(element, { delay: 4000 });
  element.addEventListener('hidden.bs.toast', () => element.remove());
  toast.show();
}

/* ------------------------------------------------------------------ */
/*  Mise en forme                                                      */
/* ------------------------------------------------------------------ */

/** Protège un texte avant de l'insérer dans du HTML (évite les injections). */
export function echapper(texte) {
  return String(texte ?? '').replace(/[&<>"']/g, (c) => ({
    '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;',
  })[c]);
}

/** 1234.5 -> "1 234,5" (format français, 3 décimales maximum). */
export function formaterNombre(valeur, decimalesMax = 3) {
  if (valeur === null || valeur === undefined || Number.isNaN(Number(valeur))) return '—';
  return Number(valeur).toLocaleString('fr-FR', { maximumFractionDigits: decimalesMax });
}

/** Date -> "08:30:15" */
export function formaterHeure(date) {
  return new Date(date).toLocaleTimeString('fr-FR');
}

/** Date -> "10/12/2026 08:30:15" */
export function formaterDateHeure(date) {
  return new Date(date).toLocaleString('fr-FR');
}

/** Date -> "il y a 3 s" / "il y a 2 min" */
export function ilYA(date) {
  if (!date) return 'jamais';
  const secondes = Math.max(0, Math.round((Date.now() - new Date(date).getTime()) / 1000));
  if (secondes < 60) return `il y a ${secondes} s`;
  if (secondes < 3600) return `il y a ${Math.round(secondes / 60)} min`;
  return `il y a ${Math.round(secondes / 3600)} h`;
}

/** 5 -> "5 s", 300 -> "5 min", 3600 -> "1 h" */
export function libelleFrequence(secondes) {
  if (secondes < 60) return `${secondes} s`;
  if (secondes < 3600) return `${secondes / 60} min`;
  return `${secondes / 3600} h`;
}

export const LIBELLES_REGISTRE = {
  holding: 'Holding register (FC3)',
  input: 'Input register (FC4)',
};

export const LIBELLES_DONNEE = {
  int16: 'Entier signé 16 bits (INT)',
  uint16: 'Entier non signé 16 bits (UINT)',
  float32: 'Réel 32 bits, 2 registres (ABCD)',
  float32_inverse: 'Réel 32 bits, mots inversés (CDAB)',
};

export const LIBELLES_STATUT = {
  en_ligne: 'En ligne',
  hors_ligne: 'Hors ligne',
  attente: 'En attente',
  inactif: 'En pause',
};

/** Format "AAAA-MM-JJTHH:MM" attendu par les champs <input type="datetime-local">. */
export function versChampDate(date) {
  const d = new Date(date);
  const deux = (n) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${deux(d.getMonth() + 1)}-${deux(d.getDate())}T${deux(d.getHours())}:${deux(d.getMinutes())}`;
}

/* ------------------------------------------------------------------ */
/*  Couleurs des graphiques (suivent le thème clair / sombre)          */
/* ------------------------------------------------------------------ */
export function couleursGraphique() {
  const style = getComputedStyle(document.documentElement);
  const lire = (nom) => style.getPropertyValue(nom).trim();
  return {
    ligne: lire('--uc-accent'),
    remplissage: lire('--uc-accent-clair'),
    alerte: lire('--uc-alerte'),
    texte: lire('--uc-texte-doux'),
    grille: lire('--uc-bordure'),
  };
}

/** Options Chart.js communes aux graphiques de l'application. */
export function optionsGraphique({ compact = false } = {}) {
  const c = couleursGraphique();
  return {
    responsive: true,
    maintainAspectRatio: false,
    animation: false,
    locale: 'fr-FR', // nombres des axes au format français (1 520,5)
    interaction: { mode: 'index', intersect: false },
    plugins: {
      legend: { display: false },
      tooltip: { displayColors: false },
    },
    scales: {
      x: {
        ticks: { color: c.texte, maxTicksLimit: compact ? 4 : 8, maxRotation: 0, font: { size: 11 } },
        grid: { display: false },
        border: { color: c.grille },
      },
      y: {
        ticks: { color: c.texte, maxTicksLimit: compact ? 4 : 8, font: { size: 11 } },
        grid: { color: c.grille },
        border: { display: false },
      },
    },
  };
}

/** Met à jour les couleurs d'un graphique existant après un changement de thème. */
export function recolorerGraphique(graphique, { compact = false } = {}) {
  const c = couleursGraphique();
  const options = optionsGraphique({ compact });
  graphique.options.scales.x.ticks.color = options.scales.x.ticks.color;
  graphique.options.scales.x.border.color = options.scales.x.border.color;
  graphique.options.scales.y.ticks.color = options.scales.y.ticks.color;
  graphique.options.scales.y.grid.color = options.scales.y.grid.color;
  graphique.data.datasets.forEach((jeu) => {
    if (jeu.seuil) {
      jeu.borderColor = c.alerte;
    } else {
      jeu.borderColor = c.ligne;
      jeu.backgroundColor = c.remplissage;
    }
  });
  graphique.update('none');
}

/** Jeux de données "ligne de seuil" (pointillés rouges) à ajouter à un graphique. */
export function jeuxSeuils(variable, nombrePoints) {
  const c = couleursGraphique();
  const jeux = [];
  const ligne = (valeur, libelle) => ({
    label: libelle,
    data: Array(nombrePoints).fill(valeur),
    borderColor: c.alerte,
    borderDash: [5, 4],
    borderWidth: 1.25,
    pointRadius: 0,
    fill: false,
    seuil: true,
  });
  if (variable.seuil_max !== null) jeux.push(ligne(variable.seuil_max, 'Seuil max'));
  if (variable.seuil_min !== null) jeux.push(ligne(variable.seuil_min, 'Seuil min'));
  return jeux;
}

/* ------------------------------------------------------------------ */
/*  Initialisation commune à toutes les pages                          */
/* ------------------------------------------------------------------ */
initialiserTheme();
verifierServeur();
setInterval(verifierServeur, 10000);
