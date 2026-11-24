-- A-119c: quién checó dónde (horario base, días sin trabajo y "no checa en zonas").
ALTER TABLE `usuarios` ADD COLUMN `no_checa_zona` BOOLEAN NOT NULL DEFAULT false;

CREATE TABLE `configuracion_checadas` (
    `id` INTEGER NOT NULL,
    `hora_entrada` VARCHAR(5) NOT NULL,
    `hora_salida` VARCHAR(5) NOT NULL,
    `dias` JSON NOT NULL,
    `tolerancia_min` INTEGER NOT NULL,
    `comida_min` INTEGER NOT NULL,
    `actualizado_por` INTEGER NULL,
    `updated_at` DATETIME(3) NOT NULL,

    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

CREATE TABLE `dias_sin_trabajo` (
    `id` INTEGER NOT NULL AUTO_INCREMENT,
    `fecha` DATE NOT NULL,
    `nombre` VARCHAR(100) NOT NULL,
    `creado_por` INTEGER NULL,
    `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    UNIQUE INDEX `dias_sin_trabajo_fecha_key`(`fecha`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
