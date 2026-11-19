-- A-102: puestos del sitio (lo que el sitio necesita cubrir) y su ligadura con las asignaciones.
CREATE TABLE `puestos` (
    `id` INTEGER NOT NULL AUTO_INCREMENT,
    `sitio_id` INTEGER NOT NULL,
    `nombre` VARCHAR(80) NOT NULL,
    `horas` INTEGER NULL,
    `hora_entrada` CHAR(5) NULL,
    `dias_tipo` ENUM('diario', 'ciclo', 'semanal') NOT NULL DEFAULT 'diario',
    `dias_semana` INTEGER NULL,
    `presentes` INTEGER NOT NULL DEFAULT 1,
    `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updated_at` DATETIME(3) NOT NULL,
    `deleted_at` DATETIME(3) NULL,

    INDEX `puestos_sitio_id_deleted_at_idx`(`sitio_id`, `deleted_at`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

ALTER TABLE `puestos` ADD CONSTRAINT `puestos_sitio_id_fkey` FOREIGN KEY (`sitio_id`) REFERENCES `sitios`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE `sitio_guardia` ADD COLUMN `puesto_id` INTEGER NULL;

CREATE INDEX `sitio_guardia_puesto_id_idx` ON `sitio_guardia`(`puesto_id`);

ALTER TABLE `sitio_guardia` ADD CONSTRAINT `sitio_guardia_puesto_id_fkey` FOREIGN KEY (`puesto_id`) REFERENCES `puestos`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;

-- Cada sitio que ya existe nace con su puesto "General", todavía sin horario (no exige nada hasta que se defina).
INSERT INTO `puestos` (`sitio_id`, `nombre`, `presentes`, `updated_at`)
SELECT `id`, 'General', 1, CURRENT_TIMESTAMP(3) FROM `sitios` WHERE `deleted_at` IS NULL;
