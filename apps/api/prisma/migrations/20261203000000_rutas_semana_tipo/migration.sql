-- A-131 (rehecha): la ruta es una semana tipo por persona (sitios por día de la semana); se reemplazan las reglas por frecuencia.
-- DropForeignKey
ALTER TABLE `ruta_reglas` DROP FOREIGN KEY `ruta_reglas_supervisor_id_fkey`;

-- DropForeignKey
ALTER TABLE `ruta_reglas` DROP FOREIGN KEY `ruta_reglas_sitio_id_fkey`;

-- DropTable
DROP TABLE `ruta_reglas`;

-- CreateTable
CREATE TABLE `ruta_sitios` (
    `id` INTEGER NOT NULL AUTO_INCREMENT,
    `supervisor_id` INTEGER NOT NULL,
    `dia_semana` TINYINT NOT NULL,
    `sitio_id` INTEGER NOT NULL,
    `orden` INTEGER NOT NULL DEFAULT 0,
    `nota` VARCHAR(60) NULL,
    `creado_por_id` INTEGER NULL,
    `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    INDEX `ruta_sitios_sitio_id_idx`(`sitio_id`),
    UNIQUE INDEX `ruta_sitios_supervisor_id_dia_semana_sitio_id_key`(`supervisor_id`, `dia_semana`, `sitio_id`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- AddForeignKey
ALTER TABLE `ruta_sitios` ADD CONSTRAINT `ruta_sitios_supervisor_id_fkey` FOREIGN KEY (`supervisor_id`) REFERENCES `usuarios`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `ruta_sitios` ADD CONSTRAINT `ruta_sitios_sitio_id_fkey` FOREIGN KEY (`sitio_id`) REFERENCES `sitios`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;
