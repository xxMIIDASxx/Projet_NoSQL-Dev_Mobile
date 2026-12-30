-- =====================================================================
--  Sultan Tea — Plateforme Mobile de Vente & Distribution de Thé
--  Microsoft SQL Server — schéma relationnel central (12 tables)
--  Base : SultanTea
-- =====================================================================
IF DB_ID(N'SultanTea') IS NULL
BEGIN
    CREATE DATABASE SultanTea;
END
GO

USE SultanTea;
GO

SET ANSI_NULLS ON;
SET QUOTED_IDENTIFIER ON;
GO

-- ---------------------------------------------------------------------
-- 1. Zone géographique
-- ---------------------------------------------------------------------
IF OBJECT_ID(N'dbo.zone', N'U') IS NULL
CREATE TABLE dbo.zone (
    id              INT IDENTITY(1,1) NOT NULL CONSTRAINT PK_zone PRIMARY KEY,
    nom             NVARCHAR(100) NOT NULL CONSTRAINT UQ_zone_nom UNIQUE,
    date_creation   DATETIME2(0) NOT NULL CONSTRAINT DF_zone_date DEFAULT SYSUTCDATETIME()
);
GO

-- ---------------------------------------------------------------------
-- 2. Secteur commercial (rattaché à une zone)
-- ---------------------------------------------------------------------
IF OBJECT_ID(N'dbo.secteur', N'U') IS NULL
CREATE TABLE dbo.secteur (
    sct_id          INT IDENTITY(1,1) NOT NULL CONSTRAINT PK_secteur PRIMARY KEY,
    libelle         NVARCHAR(120) NOT NULL,
    ville           NVARCHAR(100) NOT NULL,
    zone_id         INT NOT NULL,
    date_creation   DATETIME2(0) NOT NULL CONSTRAINT DF_secteur_date DEFAULT SYSUTCDATETIME(),
    CONSTRAINT FK_secteur_zone FOREIGN KEY (zone_id) REFERENCES dbo.zone(id),
    CONSTRAINT UQ_secteur_zone_libelle UNIQUE (zone_id, libelle)
);
GO

IF NOT EXISTS (SELECT 1 FROM sys.indexes WHERE name = N'IX_secteur_zone' AND object_id = OBJECT_ID(N'dbo.secteur')) CREATE INDEX IX_secteur_zone ON dbo.secteur(zone_id);
GO

-- ---------------------------------------------------------------------
-- 3. Utilisateur unifié (authentification + RBAC)
--    role ∈ CLIENT | DISTRIBUTEUR | ADMIN
-- ---------------------------------------------------------------------
IF OBJECT_ID(N'dbo.utilisateur', N'U') IS NULL
CREATE TABLE dbo.utilisateur (
    id                  INT IDENTITY(1,1) NOT NULL CONSTRAINT PK_utilisateur PRIMARY KEY,
    email               NVARCHAR(190) NOT NULL CONSTRAINT UQ_utilisateur_email UNIQUE,
    mot_de_passe_hash   NVARCHAR(255) NOT NULL,
    nom_complet         NVARCHAR(160) NOT NULL,
    telephone           NVARCHAR(30) NULL,
    role                NVARCHAR(20) NOT NULL,
    actif               BIT NOT NULL CONSTRAINT DF_utilisateur_actif DEFAULT 1,
    zone_id             INT NULL,
    date_creation       DATETIME2(0) NOT NULL CONSTRAINT DF_utilisateur_date DEFAULT SYSUTCDATETIME(),
    derniere_connexion  DATETIME2(0) NULL,
    CONSTRAINT CK_utilisateur_role CHECK (role IN (N'CLIENT', N'DISTRIBUTEUR', N'ADMIN')),
    CONSTRAINT FK_utilisateur_zone FOREIGN KEY (zone_id) REFERENCES dbo.zone(id)
);
GO

IF NOT EXISTS (SELECT 1 FROM sys.indexes WHERE name = N'IX_utilisateur_role' AND object_id = OBJECT_ID(N'dbo.utilisateur')) CREATE INDEX IX_utilisateur_role ON dbo.utilisateur(role, actif);
GO

-- ---------------------------------------------------------------------
-- 4. Profil Client (1-1 avec utilisateur)
-- ---------------------------------------------------------------------
IF OBJECT_ID(N'dbo.client', N'U') IS NULL
CREATE TABLE dbo.client (
    id              INT IDENTITY(1,1) NOT NULL CONSTRAINT PK_client PRIMARY KEY,
    user_id         INT NOT NULL,
    nom_commerce    NVARCHAR(160) NOT NULL,
    adresse         NVARCHAR(255) NULL,
    secteur_id      INT NULL,
    plafond_credit  DECIMAL(12,2) NOT NULL CONSTRAINT DF_client_plafond DEFAULT 0,
    date_creation   DATETIME2(0) NOT NULL CONSTRAINT DF_client_date DEFAULT SYSUTCDATETIME(),
    CONSTRAINT UQ_client_user UNIQUE (user_id),
    CONSTRAINT FK_client_user FOREIGN KEY (user_id) REFERENCES dbo.utilisateur(id),
    CONSTRAINT FK_client_secteur FOREIGN KEY (secteur_id) REFERENCES dbo.secteur(sct_id),
    CONSTRAINT CK_client_plafond CHECK (plafond_credit >= 0)
);
GO

IF NOT EXISTS (SELECT 1 FROM sys.indexes WHERE name = N'IX_client_secteur' AND object_id = OBJECT_ID(N'dbo.client')) CREATE INDEX IX_client_secteur ON dbo.client(secteur_id);
GO

-- ---------------------------------------------------------------------
-- 5. Profil Distributeur (1-1 avec utilisateur) — PK métier vdrid
-- ---------------------------------------------------------------------
IF OBJECT_ID(N'dbo.distributeur', N'U') IS NULL
CREATE TABLE dbo.distributeur (
    vdrid               NVARCHAR(30) NOT NULL CONSTRAINT PK_distributeur PRIMARY KEY,
    user_id             INT NOT NULL,
    nom                 NVARCHAR(100) NOT NULL,
    prenom              NVARCHAR(100) NOT NULL,
    telephone           NVARCHAR(30) NULL,
    matricule_vehicule  NVARCHAR(60) NULL,
    objectif_mensuel    DECIMAL(12,2) NOT NULL CONSTRAINT DF_distributeur_objectif DEFAULT 0,
    plafond_credit      DECIMAL(12,2) NOT NULL CONSTRAINT DF_distributeur_plafond DEFAULT 0,
    statut_tournee      NVARCHAR(20) NOT NULL CONSTRAINT DF_distributeur_statut DEFAULT N'DISPONIBLE',
    cree_par_admin_id   INT NULL,
    date_creation       DATETIME2(0) NOT NULL CONSTRAINT DF_distributeur_date DEFAULT SYSUTCDATETIME(),
    CONSTRAINT UQ_distributeur_user UNIQUE (user_id),
    CONSTRAINT FK_distributeur_user FOREIGN KEY (user_id) REFERENCES dbo.utilisateur(id),
    CONSTRAINT FK_distributeur_admin FOREIGN KEY (cree_par_admin_id) REFERENCES dbo.utilisateur(id),
    CONSTRAINT CK_distributeur_objectif CHECK (objectif_mensuel >= 0),
    CONSTRAINT CK_distributeur_plafond CHECK (plafond_credit >= 0),
    CONSTRAINT CK_distributeur_statut CHECK (statut_tournee IN (N'DISPONIBLE', N'EN_TOURNEE', N'INDISPONIBLE'))
);
GO

-- ---------------------------------------------------------------------
-- 6. Affectation Distributeur ↔ Secteur (ordre de tournée)
-- ---------------------------------------------------------------------
IF OBJECT_ID(N'dbo.dist_sect', N'U') IS NULL
CREATE TABLE dbo.dist_sect (
    vdrid           NVARCHAR(30) NOT NULL,
    sct_id          INT NOT NULL,
    ordre_passage   INT NOT NULL CONSTRAINT DF_dist_sect_ordre DEFAULT 1,
    CONSTRAINT PK_dist_sect PRIMARY KEY (vdrid, sct_id),
    CONSTRAINT FK_dist_sect_distributeur FOREIGN KEY (vdrid) REFERENCES dbo.distributeur(vdrid) ON DELETE CASCADE,
    CONSTRAINT FK_dist_sect_secteur FOREIGN KEY (sct_id) REFERENCES dbo.secteur(sct_id),
    CONSTRAINT CK_dist_sect_ordre CHECK (ordre_passage > 0)
);
GO

IF NOT EXISTS (SELECT 1 FROM sys.indexes WHERE name = N'IX_dist_sect_secteur' AND object_id = OBJECT_ID(N'dbo.dist_sect')) CREATE INDEX IX_dist_sect_secteur ON dbo.dist_sect(sct_id);
GO

-- ---------------------------------------------------------------------
-- 7. Catalogue des thés (source de vérité : prix, stock entrepôt, TVA)
-- ---------------------------------------------------------------------
IF OBJECT_ID(N'dbo.article_the', N'U') IS NULL
CREATE TABLE dbo.article_the (
    id                  INT IDENTITY(1,1) NOT NULL CONSTRAINT PK_article_the PRIMARY KEY,
    ref_the             NVARCHAR(40) NOT NULL CONSTRAINT UQ_article_the_ref UNIQUE,
    libelle             NVARCHAR(160) NOT NULL,
    famille             NVARCHAR(60) NOT NULL,
    origine             NVARCHAR(120) NULL,
    conditionnement     NVARCHAR(100) NOT NULL,
    poids_grammes       INT NULL,
    prix_unitaire       DECIMAL(12,2) NOT NULL,
    tva                 DECIMAL(5,2) NOT NULL CONSTRAINT DF_article_the_tva DEFAULT 10,
    stock_entrepot      INT NOT NULL CONSTRAINT DF_article_the_stock DEFAULT 0,
    image_url           NVARCHAR(500) NULL,
    actif               BIT NOT NULL CONSTRAINT DF_article_the_actif DEFAULT 1,
    date_creation       DATETIME2(0) NOT NULL CONSTRAINT DF_article_the_date DEFAULT SYSUTCDATETIME(),
    date_maj            DATETIME2(0) NOT NULL CONSTRAINT DF_article_the_maj DEFAULT SYSUTCDATETIME(),
    CONSTRAINT CK_article_the_prix CHECK (prix_unitaire >= 0),
    CONSTRAINT CK_article_the_tva CHECK (tva >= 0 AND tva <= 100),
    CONSTRAINT CK_article_the_stock CHECK (stock_entrepot >= 0),
    CONSTRAINT CK_article_the_poids CHECK (poids_grammes IS NULL OR poids_grammes > 0)
);
GO

IF NOT EXISTS (SELECT 1 FROM sys.indexes WHERE name = N'IX_article_the_famille' AND object_id = OBJECT_ID(N'dbo.article_the')) CREATE INDEX IX_article_the_famille ON dbo.article_the(famille, actif);
GO

-- ---------------------------------------------------------------------
-- 8. Stock mobile embarqué par distributeur
-- ---------------------------------------------------------------------
IF OBJECT_ID(N'dbo.dist_stock', N'U') IS NULL
CREATE TABLE dbo.dist_stock (
    vdrid                   NVARCHAR(30) NOT NULL,
    article_id              INT NOT NULL,
    quantite_embarquee      INT NOT NULL CONSTRAINT DF_dist_stock_qte DEFAULT 0,
    date_maj                DATETIME2(0) NOT NULL CONSTRAINT DF_dist_stock_maj DEFAULT SYSUTCDATETIME(),
    CONSTRAINT PK_dist_stock PRIMARY KEY (vdrid, article_id),
    CONSTRAINT FK_dist_stock_distributeur FOREIGN KEY (vdrid) REFERENCES dbo.distributeur(vdrid) ON DELETE CASCADE,
    CONSTRAINT FK_dist_stock_article FOREIGN KEY (article_id) REFERENCES dbo.article_the(id),
    CONSTRAINT CK_dist_stock_qte CHECK (quantite_embarquee >= 0)
);
GO

IF NOT EXISTS (SELECT 1 FROM sys.indexes WHERE name = N'IX_dist_stock_article' AND object_id = OBJECT_ID(N'dbo.dist_stock')) CREATE INDEX IX_dist_stock_article ON dbo.dist_stock(article_id);
GO

-- ---------------------------------------------------------------------
-- 9. Commande (en-tête)
--    Workflow : EN_ATTENTE → EN_LIVRAISON → LIVREE ; ou ANNULEE
-- ---------------------------------------------------------------------
IF OBJECT_ID(N'dbo.commande', N'U') IS NULL
CREATE TABLE dbo.commande (
    cmd_id              INT IDENTITY(1,1) NOT NULL CONSTRAINT PK_commande PRIMARY KEY,
    date_commande       DATETIME2(0) NOT NULL CONSTRAINT DF_commande_date DEFAULT SYSUTCDATETIME(),
    client_id           INT NOT NULL,
    vdrid               NVARCHAR(30) NULL,
    montant_total       DECIMAL(12,2) NOT NULL,
    statut              NVARCHAR(20) NOT NULL CONSTRAINT DF_commande_statut DEFAULT N'EN_ATTENTE',
    mode_source         NVARCHAR(20) NOT NULL CONSTRAINT DF_commande_source DEFAULT N'APP_CLIENT',
    adresse_livraison   NVARCHAR(255) NULL,
    note                NVARCHAR(500) NULL,
    date_livraison      DATETIME2(0) NULL,
    date_annulation     DATETIME2(0) NULL,
    CONSTRAINT FK_commande_client FOREIGN KEY (client_id) REFERENCES dbo.client(id),
    CONSTRAINT FK_commande_distributeur FOREIGN KEY (vdrid) REFERENCES dbo.distributeur(vdrid),
    CONSTRAINT CK_commande_montant CHECK (montant_total >= 0),
    CONSTRAINT CK_commande_statut CHECK (statut IN (N'EN_ATTENTE', N'EN_LIVRAISON', N'LIVREE', N'ANNULEE')),
    CONSTRAINT CK_commande_source CHECK (mode_source IN (N'APP_CLIENT', N'TERRAIN'))
);
GO

IF NOT EXISTS (SELECT 1 FROM sys.indexes WHERE name = N'IX_commande_client' AND object_id = OBJECT_ID(N'dbo.commande')) CREATE INDEX IX_commande_client ON dbo.commande(client_id, date_commande DESC);
IF NOT EXISTS (SELECT 1 FROM sys.indexes WHERE name = N'IX_commande_vdrid' AND object_id = OBJECT_ID(N'dbo.commande')) CREATE INDEX IX_commande_vdrid ON dbo.commande(vdrid, statut);
IF NOT EXISTS (SELECT 1 FROM sys.indexes WHERE name = N'IX_commande_statut' AND object_id = OBJECT_ID(N'dbo.commande')) CREATE INDEX IX_commande_statut ON dbo.commande(statut, date_commande DESC);
GO

-- ---------------------------------------------------------------------
-- 10. Ligne de commande (snapshot libellé + prix figé)
-- ---------------------------------------------------------------------
IF OBJECT_ID(N'dbo.ligne_commande', N'U') IS NULL
CREATE TABLE dbo.ligne_commande (
    ligne_id                    INT IDENTITY(1,1) NOT NULL CONSTRAINT PK_ligne_commande PRIMARY KEY,
    cmd_id                      INT NOT NULL,
    article_id                  INT NOT NULL,
    ref_article                 NVARCHAR(40) NOT NULL,
    libelle_article             NVARCHAR(160) NOT NULL,
    quantite_commandee          INT NOT NULL,
    quantite_livree             INT NOT NULL CONSTRAINT DF_ligne_commande_livree DEFAULT 0,
    prix_unitaire_applique      DECIMAL(12,2) NOT NULL,
    tva_appliquee               DECIMAL(5,2) NOT NULL CONSTRAINT DF_ligne_commande_tva DEFAULT 10,
    CONSTRAINT FK_ligne_commande_commande FOREIGN KEY (cmd_id) REFERENCES dbo.commande(cmd_id) ON DELETE CASCADE,
    CONSTRAINT FK_ligne_commande_article FOREIGN KEY (article_id) REFERENCES dbo.article_the(id),
    CONSTRAINT UQ_ligne_commande_article UNIQUE (cmd_id, article_id),
    CONSTRAINT CK_ligne_commande_qte CHECK (quantite_commandee > 0),
    CONSTRAINT CK_ligne_commande_livree CHECK (quantite_livree >= 0 AND quantite_livree <= quantite_commandee),
    CONSTRAINT CK_ligne_commande_prix CHECK (prix_unitaire_applique >= 0)
);
GO

IF NOT EXISTS (SELECT 1 FROM sys.indexes WHERE name = N'IX_ligne_commande_article' AND object_id = OBJECT_ID(N'dbo.ligne_commande')) CREATE INDEX IX_ligne_commande_article ON dbo.ligne_commande(article_id);
GO

-- ---------------------------------------------------------------------
-- 11. Règlement numérique (aucun reçu papier)
-- ---------------------------------------------------------------------
IF OBJECT_ID(N'dbo.reglement', N'U') IS NULL
CREATE TABLE dbo.reglement (
    id                  INT IDENTITY(1,1) NOT NULL CONSTRAINT PK_reglement PRIMARY KEY,
    cmd_id              INT NOT NULL,
    montant_paye        DECIMAL(12,2) NOT NULL,
    reste_a_payer       DECIMAL(12,2) NOT NULL,
    mode_paiement       NVARCHAR(20) NOT NULL,
    date_reglement      DATETIME2(0) NOT NULL CONSTRAINT DF_reglement_date DEFAULT SYSUTCDATETIME(),
    CONSTRAINT FK_reglement_commande FOREIGN KEY (cmd_id) REFERENCES dbo.commande(cmd_id),
    CONSTRAINT CK_reglement_montant CHECK (montant_paye > 0),
    CONSTRAINT CK_reglement_reste CHECK (reste_a_payer >= 0),
    -- ESPECES uniquement en usage ; CARTE réservé pour l'activation prochaine (mode affiché « Bientôt » dans l'app).
    CONSTRAINT CK_reglement_mode CHECK (mode_paiement IN (N'ESPECES', N'CARTE'))
);
GO

IF NOT EXISTS (SELECT 1 FROM sys.indexes WHERE name = N'IX_reglement_commande' AND object_id = OBJECT_ID(N'dbo.reglement')) CREATE INDEX IX_reglement_commande ON dbo.reglement(cmd_id, date_reglement DESC);
GO

-- ---------------------------------------------------------------------
-- 12. Grille de commission (montant fixe en DH par article livré)
-- ---------------------------------------------------------------------
IF OBJECT_ID(N'dbo.commission', N'U') IS NULL
CREATE TABLE dbo.commission (
    id              INT IDENTITY(1,1) NOT NULL CONSTRAINT PK_commission PRIMARY KEY,
    vdrid           NVARCHAR(30) NOT NULL,
    article_id      INT NOT NULL,
    montant         DECIMAL(12,2) NOT NULL,
    date_maj        DATETIME2(0) NOT NULL CONSTRAINT DF_commission_maj DEFAULT SYSUTCDATETIME(),
    CONSTRAINT UQ_commission_distributeur_article UNIQUE (vdrid, article_id),
    CONSTRAINT FK_commission_distributeur FOREIGN KEY (vdrid) REFERENCES dbo.distributeur(vdrid) ON DELETE CASCADE,
    CONSTRAINT FK_commission_article FOREIGN KEY (article_id) REFERENCES dbo.article_the(id),
    CONSTRAINT CK_commission_montant CHECK (montant >= 0)
);
GO
