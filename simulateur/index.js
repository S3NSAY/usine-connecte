/**
 * Simulateur d'automate Modbus TCP
 * ---------------------------------
 * Remplace un vrai automate pendant le développement et la démo.
 * Il expose des registres (holding ET input, mêmes valeurs) qui évoluent
 * dans le temps comme sur une vraie ligne de production.
 *
 * Plan des registres (voir aussi le README) :
 *   0      Température four      int16   x0,1  -> °C      (≈ 200 °C, surchauffe ≈ 240 °C toutes les 2 min)
 *   1      Pression ligne        int16   x0,01 -> bar     (≈ 5 bar)
 *   2      Vitesse moteur        int16   x1    -> tr/min  (≈ 1450)
 *   3      Niveau cuve           int16   x0,1  -> %       (remplissage / vidange)
 *   4      Température ambiante  int16   x0,1  -> °C      (≈ 21 °C)
 *   10-11  Débit                 float32       -> m³/h    (≈ 12,5)
 *   12-13  Énergie consommée     float32       -> kWh     (compteur qui augmente)
 */
import ModbusRTU from 'modbus-serial';

const PORT = Number(process.env.SIM_PORT) || 502;
const DEMARRAGE = Date.now();
const DEBUT_COMPTEUR = Date.UTC(2026, 0, 1) / 1000; // mise en service fictive du compteur d'énergie

/** Petit bruit aléatoire pour rendre les courbes réalistes. */
const bruit = (amplitude) => (Math.random() * 2 - 1) * amplitude;

/** Secondes écoulées depuis le démarrage du simulateur. */
const t = () => (Date.now() - DEMARRAGE) / 1000;

/** Convertit un entier signé en mot de 16 bits (complément à 2). */
const enMot16 = (n) => {
  const entier = Math.max(-32768, Math.min(32767, Math.round(n)));
  return entier < 0 ? entier + 65536 : entier;
};

/** Découpe un float 32 bits en deux mots de 16 bits (ordre ABCD). */
const enMotsFloat = (f) => {
  const buf = Buffer.alloc(4);
  buf.writeFloatBE(f, 0);
  return [buf.readUInt16BE(0), buf.readUInt16BE(2)];
};

/** Calcule la valeur "physique" de chaque grandeur à l'instant présent. */
function etatProcess() {
  const s = t();
  // Une surchauffe de 30 s toutes les 2 minutes (pour démontrer les alertes de seuil)
  const phasePic = (s % 120 - 90) / 30;
  const pic = phasePic > 0 ? 38 * Math.sin(Math.PI * phasePic) : 0;
  const cycleCuve = (s % 300) / 300; // cycle de 5 minutes
  const niveau = cycleCuve < 0.5 ? 20 + cycleCuve * 2 * 70 : 90 - (cycleCuve - 0.5) * 2 * 70;

  return {
    temperatureFour: 200 + 8 * Math.sin(s / 20) + pic + bruit(0.8),
    pression: 5 + 0.4 * Math.sin(s / 13) + bruit(0.05),
    vitesse: 1450 + 25 * Math.sin(s / 7) + bruit(4),
    niveau: niveau + bruit(0.3),
    temperatureAmbiante: 21 + 0.6 * Math.sin(s / 90) + bruit(0.1),
    debit: 12.5 + 1.5 * Math.sin(s / 17) + bruit(0.2),
    // Compteur basé sur l'horloge : il ne repart pas à zéro si le simulateur redémarre
    energie: (Date.now() / 1000 - DEBUT_COMPTEUR) * 0.012,
  };
}

/** Construit la table complète des registres (adresse -> mot de 16 bits). */
function tableRegistres() {
  const e = etatProcess();
  const registres = new Map([
    [0, enMot16(e.temperatureFour * 10)],
    [1, enMot16(e.pression * 100)],
    [2, enMot16(e.vitesse)],
    [3, enMot16(e.niveau * 10)],
    [4, enMot16(e.temperatureAmbiante * 10)],
  ]);
  const [d1, d2] = enMotsFloat(e.debit);
  const [k1, k2] = enMotsFloat(e.energie);
  registres.set(10, d1).set(11, d2).set(12, k1).set(13, k2);
  return registres;
}

const lireRegistre = (adresse) => tableRegistres().get(adresse) ?? 0;

const lireRegistres = (adresse, nombre) => {
  const table = tableRegistres();
  return Array.from({ length: nombre }, (_, i) => table.get(adresse + i) ?? 0);
};

const vecteur = {
  getHoldingRegister: (adresse) => lireRegistre(adresse),
  getInputRegister: (adresse) => lireRegistre(adresse),
  getMultipleHoldingRegisters: (adresse, nombre) => lireRegistres(adresse, nombre),
  getMultipleInputRegisters: (adresse, nombre) => lireRegistres(adresse, nombre),
};

const serveur = new ModbusRTU.ServerTCP(vecteur, { host: '0.0.0.0', port: PORT, unitID: 255 });

serveur.on('initialized', () => {
  console.log(`[simulateur] Automate Modbus TCP simulé à l'écoute sur le port ${PORT}`);
});
serveur.on('socketError', (err) => {
  console.error('[simulateur] Erreur de connexion :', err.message);
});
serveur.on('serverError', (err) => {
  console.error('[simulateur] Erreur serveur :', err.message);
});

const arreter = () => serveur.close(() => process.exit(0));
process.on('SIGINT', arreter);
process.on('SIGTERM', arreter);
