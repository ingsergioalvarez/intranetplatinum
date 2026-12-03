-- A-164: parecido de la cara con la persona con quien coincidió y el «no soy esa persona» de quien intentó.
-- AlterTable
ALTER TABLE `incidencias_rostro` ADD COLUMN `distancia` DOUBLE NULL,
    ADD COLUMN `reclamo_en` DATETIME(3) NULL;
