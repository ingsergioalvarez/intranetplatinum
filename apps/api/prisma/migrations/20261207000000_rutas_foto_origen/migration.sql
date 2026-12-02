-- A-162: de dónde salió la foto de la llegada (cámara de la app o la del sistema).
-- AlterTable
ALTER TABLE `ruta_llegadas` ADD COLUMN `foto_origen` VARCHAR(8) NULL;
