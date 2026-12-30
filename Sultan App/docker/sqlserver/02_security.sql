-- =====================================================================
--  Sultan Tea — Compte applicatif SQL Server à moindres privilèges
--  Exécuté par le service « sqlserver-init » APRÈS 01_schema.sql.
--
--  Le login sultan_api :
--    - peut lire et écrire les DONNÉES (db_datareader + db_datawriter) ;
--    - ne peut PAS modifier le schéma (aucun db_ddladmin / db_owner) ;
--    - ne peut PAS créer d'objets ni gérer la base.
--  Les scripts d'administration (db:setup) utilisent un compte privilégié.
-- =====================================================================
USE master;
GO

IF NOT EXISTS (SELECT 1 FROM sys.server_principals WHERE name = N'sultan_api')
BEGIN
    CREATE LOGIN sultan_api
        WITH PASSWORD = N'$(AppPassword)',
             CHECK_POLICY = ON,
             CHECK_EXPIRATION = OFF,
             DEFAULT_DATABASE = SultanTea;
END
GO

USE SultanTea;
GO

IF NOT EXISTS (SELECT 1 FROM sys.database_principals WHERE name = N'sultan_api')
BEGIN
    CREATE USER sultan_api FOR LOGIN sultan_api WITH DEFAULT_SCHEMA = dbo;
END
GO

ALTER ROLE db_datareader ADD MEMBER sultan_api;
ALTER ROLE db_datawriter ADD MEMBER sultan_api;
GO

-- Défense en profondeur : interdiction explicite des opérations DDL.
DENY ALTER ON DATABASE::SultanTea TO sultan_api;
DENY CREATE TABLE TO sultan_api;
DENY CREATE VIEW TO sultan_api;
DENY CREATE PROCEDURE TO sultan_api;
DENY CREATE FUNCTION TO sultan_api;
GO

PRINT N'[security] Login sultan_api configuré (db_datareader + db_datawriter uniquement).';
GO
