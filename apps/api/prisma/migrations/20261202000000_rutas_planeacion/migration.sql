-- A-131: planeación de rutas de supervisión (reglas por sitio y ajustes de un día).
-- CreateTable
CREATE TABLE `ruta_reglas` (
    `id` INTEGER NOT NULL AUTO_INCREMENT,
    `supervisor_id` INTEGER NOT NULL,
    `sitio_id` INTEGER NOT NULL,
    `frecuencia` VARCHAR(12) NOT NULL,
    `dia_semana` TINYINT NULL,
    `dia_mes` TINYINT NULL,
    `desde` DATE NOT NULL,
    `hasta` DATE NULL,
    `creada_por_id` INTEGER NULL,
    `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    INDEX `ruta_reglas_supervisor_id_hasta_idx`(`supervisor_id`, `hasta`),
    INDEX `ruta_reglas_sitio_id_idx`(`sitio_id`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `ruta_ajustes` (
    `id` INTEGER NOT NULL AUTO_INCREMENT,
    `fecha` DATE NOT NULL,
    `supervisor_id` INTEGER NOT NULL,
    `sitio_id` INTEGER NOT NULL,
    `tipo` VARCHAR(10) NOT NULL,
    `creado_por_id` INTEGER NULL,
    `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    INDEX `ruta_ajustes_supervisor_id_fecha_idx`(`supervisor_id`, `fecha`),
    UNIQUE INDEX `ruta_ajustes_fecha_supervisor_id_sitio_id_key`(`fecha`, `supervisor_id`, `sitio_id`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- AddForeignKey
ALTER TABLE `ruta_reglas` ADD CONSTRAINT `ruta_reglas_supervisor_id_fkey` FOREIGN KEY (`supervisor_id`) REFERENCES `usuarios`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `ruta_reglas` ADD CONSTRAINT `ruta_reglas_sitio_id_fkey` FOREIGN KEY (`sitio_id`) REFERENCES `sitios`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `ruta_ajustes` ADD CONSTRAINT `ruta_ajustes_supervisor_id_fkey` FOREIGN KEY (`supervisor_id`) REFERENCES `usuarios`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `ruta_ajustes` ADD CONSTRAINT `ruta_ajustes_sitio_id_fkey` FOREIGN KEY (`sitio_id`) REFERENCES `sitios`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;
