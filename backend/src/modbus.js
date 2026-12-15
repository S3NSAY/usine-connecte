/**
 * Lecture des automates en Modbus TCP (librairie modbus-serial).
 *
 * - Une seule connexion TCP est ouverte par automate (IP + port) et réutilisée.
 * - Les requêtes vers un même automate passent dans une file d'attente,
 *   pour ne jamais en envoyer deux en même temps sur la même connexion.
 * - En cas d'erreur, la connexion est fermée : elle sera rouverte à la lecture suivante.
 */
import ModbusRTU from 'modbus-serial';
import { config } from './config.js';

/** Connexions ouvertes : clé "ip:port" -> { client, pret, file } */
const connexions = new Map();

/** Rejette la promesse si elle ne répond pas avant le délai. */
function avecDelai(promesse, ms, message) {
  let minuteur;
  const delai = new Promise((_, reject) => {
    minuteur = setTimeout(() => reject(new Error(message)), ms);
  });
  return Promise.race([promesse, delai]).finally(() => clearTimeout(minuteur));
}

function fermerConnexion(cle) {
  const cx = connexions.get(cle);
  if (!cx) return;
  connexions.delete(cle);
  try {
    cx.client.close(() => {});
  } catch {
    // connexion déjà fermée : rien à faire
  }
}

/** Renvoie une connexion ouverte vers l'automate (en l'ouvrant si besoin). */
async function obtenirConnexion(ip, port) {
  const cle = `${ip}:${port}`;
  const existante = connexions.get(cle);
  if (existante && (existante.enCours || existante.client.isOpen)) {
    await existante.pret;
    return existante;
  }
  if (existante) fermerConnexion(cle);

  const client = new ModbusRTU();
  client.setTimeout(config.modbus.timeout);
  const cx = { cle, client, file: Promise.resolve(), enCours: true };
  cx.pret = avecDelai(
    client.connectTCP(ip, { port }),
    config.modbus.timeout,
    `Automate injoignable (${ip}:${port})`,
  ).finally(() => {
    cx.enCours = false;
  });
  connexions.set(cle, cx);

  try {
    await cx.pret;
    return cx;
  } catch (err) {
    fermerConnexion(cle);
    throw new Error(err.message.includes('injoignable') ? err.message : `Connexion impossible à ${ip}:${port} (${err.message})`);
  }
}

/** Place une requête dans la file d'attente de la connexion. */
function enFile(cx, tache) {
  const resultat = cx.file.then(tache, tache);
  cx.file = resultat.catch(() => {});
  return resultat;
}

/** Convertit les mots de 16 bits lus en nombre, selon le type de donnée. */
export function decoder(mots, typeDonnee) {
  const buf = Buffer.alloc(mots.length * 2);
  mots.forEach((mot, i) => buf.writeUInt16BE(mot, i * 2));

  switch (typeDonnee) {
    case 'uint16':
      return buf.readUInt16BE(0);
    case 'float32': // ordre des mots ABCD (mot de poids fort en premier)
      return buf.readFloatBE(0);
    case 'float32_inverse': // ordre CDAB (mot de poids faible en premier, ex : Schneider)
      return Buffer.from([buf[2], buf[3], buf[0], buf[1]]).readFloatBE(0);
    case 'int16':
    default:
      return buf.readInt16BE(0);
  }
}

/**
 * Lit la valeur d'une variable sur son automate.
 * Renvoie { valeur, brute } : brute = valeur lue, valeur = brute x coefficient.
 */
export async function lireVariable(variable) {
  const { ip, port, unit_id: unitId, registre, type_registre: typeRegistre, type_donnee: typeDonnee } = variable;
  const nombreMots = typeDonnee.startsWith('float32') ? 2 : 1;
  const cx = await obtenirConnexion(ip, port);

  try {
    const reponse = await enFile(cx, () => {
      cx.client.setID(unitId);
      const lecture = typeRegistre === 'input'
        ? cx.client.readInputRegisters(registre, nombreMots)
        : cx.client.readHoldingRegisters(registre, nombreMots);
      return avecDelai(lecture, config.modbus.timeout, `Pas de réponse de l'automate (${ip}:${port})`);
    });

    const brute = decoder(reponse.data, typeDonnee);
    const valeur = Math.round(brute * Number(variable.coefficient ?? 1) * 1000) / 1000;
    return { valeur, brute };
  } catch (err) {
    fermerConnexion(cx.cle);
    const message = /timed out/i.test(err.message ?? '')
      ? `Pas de réponse de l'automate (${ip}:${port})`
      : err.message || 'Erreur de lecture Modbus';
    throw new Error(message);
  }
}

/** Ferme toutes les connexions (à l'arrêt du serveur). */
export function fermerToutesConnexions() {
  [...connexions.keys()].forEach(fermerConnexion);
}
