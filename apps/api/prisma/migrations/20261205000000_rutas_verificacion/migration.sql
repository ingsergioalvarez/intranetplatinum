-- A-160: llegadas sin verificar (marcadas sin conexión sin poder confirmar la ubicación) y revisión del jefe.
-- AlterTable
ALTER TABLE `ruta_llegadas`
    MODIFY `lat` DECIMAL(10, 7) NULL,
    MODIFY `lng` DECIMAL(10, 7) NULL,
    MODIFY `precision_m` INTEGER NULL,
    ADD COLUMN `verificacion` VARCHAR(14) NOT NULL DEFAULT 'verificada',
    ADD COLUMN `motivo_sin_verificar` VARCHAR(20) NULL,
    ADD COLUMN `ubicacion_origen` VARCHAR(8) NULL,
    ADD COLUMN `ubicacion_en` DATETIME(3) NULL,
    ADD COLUMN `sin_conexion_desde` DATETIME(3) NULL,
    ADD COLUMN `revision` VARCHAR(10) NULL,
    ADD COLUMN `revisada_por_id` INTEGER NULL,
    ADD COLUMN `revisada_en` DATETIME(3) NULL,
    ADD COLUMN `revision_motivo` VARCHAR(30) NULL,
    ADD COLUMN `revision_texto` VARCHAR(200) NULL;

-- CreateIndex
CREATE INDEX `ruta_llegadas_revision_idx` ON `ruta_llegadas`(`revision`);

-- AddForeignKey
ALTER TABLE `ruta_llegadas` ADD CONSTRAINT `ruta_llegadas_revisada_por_id_fkey` FOREIGN KEY (`revisada_por_id`) REFERENCES `usuarios`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;
