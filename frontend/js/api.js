/**
 * Petites fonctions pour appeler l'API REST du backend.
 * Les URL sont relatives ("/api/...") : Nginx transmet ces requêtes au backend.
 */

async function appeler(methode, chemin, corps) {
  const options = { method: methode, headers: {} };
  if (corps !== undefined) {
    options.headers['Content-Type'] = 'application/json';
    options.body = JSON.stringify(corps);
  }

  let reponse;
  try {
    reponse = await fetch(`/api${chemin}`, options);
  } catch {
    throw new Error('Serveur injoignable. Vérifiez que le backend est démarré.');
  }

  if (reponse.status === 204) return null;
  const donnees = await reponse.json().catch(() => null);

  if (!reponse.ok) {
    const erreurs = donnees?.erreurs ?? [`Erreur ${reponse.status}`];
    const erreur = new Error(erreurs.join(' '));
    erreur.erreurs = erreurs;
    erreur.statut = reponse.status;
    throw erreur;
  }
  return donnees;
}

export const api = {
  get: (chemin) => appeler('GET', chemin),
  post: (chemin, corps) => appeler('POST', chemin, corps),
  put: (chemin, corps) => appeler('PUT', chemin, corps),
  supprimer: (chemin) => appeler('DELETE', chemin),
};
