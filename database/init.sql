-- =====================================================================
--  Usine Connectée : schéma de la base de données
--  Ce script est exécuté automatiquement par le conteneur MariaDB
--  au tout premier démarrage (quand le volume de données est vide).
-- =====================================================================

CREATE DATABASE IF NOT EXISTS usine_connectee
  CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

USE usine_connectee;

-- ---------------------------------------------------------------------
--  Table "variables" : ce que l'on surveille (configuré depuis l'interface)
-- ---------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS variables (
  id             INT AUTO_INCREMENT PRIMARY KEY,
  nom            VARCHAR(100)  NOT NULL,                 -- ex : "Température four"
  ip             VARCHAR(255)  NOT NULL,                 -- IP (ou nom d'hôte) de l'automate
  port           INT           NOT NULL DEFAULT 502,     -- port Modbus TCP
  unit_id        INT           NOT NULL DEFAULT 1,       -- identifiant Modbus de l'esclave
  type_registre  ENUM('holding', 'input') NOT NULL DEFAULT 'holding',
  registre       INT           NOT NULL,                 -- adresse du registre (0 à 65535)
  type_donnee    ENUM('int16', 'uint16', 'float32', 'float32_inverse') NOT NULL DEFAULT 'int16',
  coefficient    DOUBLE        NOT NULL DEFAULT 1,       -- valeur réelle = valeur brute x coefficient
  unite          VARCHAR(20)   NULL,                     -- ex : °C, bar, tr/min
  frequence      INT           NOT NULL DEFAULT 5,       -- période de lecture, en secondes
  seuil_min      DOUBLE        NULL,                     -- alerte si valeur < seuil_min
  seuil_max      DOUBLE        NULL,                     -- alerte si valeur > seuil_max
  actif          BOOLEAN       NOT NULL DEFAULT TRUE,    -- lecture activée ou en pause
  created_at     DATETIME      NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at     DATETIME      NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
) ENGINE=InnoDB;

-- ---------------------------------------------------------------------
--  Table "mesures" : l'historique horodaté des valeurs lues
--  Une variable possède 0..N mesures ; une mesure appartient à 1 variable.
-- ---------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS mesures (
  id           BIGINT AUTO_INCREMENT PRIMARY KEY,
  variable_id  INT          NOT NULL,
  valeur       DOUBLE       NOT NULL,
  horodatage   DATETIME(3)  NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  CONSTRAINT fk_mesures_variable
    FOREIGN KEY (variable_id) REFERENCES variables(id) ON DELETE CASCADE,
  INDEX idx_mesures_variable_date (variable_id, horodatage),
  INDEX idx_mesures_date (horodatage)
) ENGINE=InnoDB;
