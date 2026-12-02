-- A-161: huella de la foto de cada llegada para detectar fotos repetidas.
-- AlterTable
ALTER TABLE `ruta_llegadas` ADD COLUMN `foto_hash` CHAR(64) NULL;

-- CreateIndex
CREATE INDEX `ruta_llegadas_foto_hash_idx` ON `ruta_llegadas`(`foto_hash`);
