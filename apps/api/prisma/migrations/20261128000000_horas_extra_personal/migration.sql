-- A-148: horas extra de supervisores, administradores y RH con turno.
CREATE TABLE `horas_extra_personal` (
    `id` INTEGER NOT NULL AUTO_INCREMENT,
    `usuario_id` INTEGER NOT NULL,
    `entrada_id` INTEGER NULL,
    `fecha` DATE NOT NULL,
    `desde` DATETIME(3) NOT NULL,
    `hasta` DATETIME(3) NULL,
    `minutos` INTEGER NULL,
    `estado` ENUM('abierta', 'por_aprobar', 'aprobada', 'rechazada', 'sin_salida') NOT NULL,
    `resuelto_por_id` INTEGER NULL,
    `resuelto_en` DATETIME(3) NULL,
    `nota_resolucion` VARCHAR(255) NULL,
    `escalada_en` DATETIME(3) NULL,
    `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updated_at` DATETIME(3) NOT NULL,

    UNIQUE INDEX `horas_extra_personal_entrada_id_key`(`entrada_id`),
    INDEX `horas_extra_personal_usuario_id_fecha_idx`(`usuario_id`, `fecha`),
    INDEX `horas_extra_personal_estado_idx`(`estado`),
    INDEX `horas_extra_personal_resuelto_por_id_idx`(`resuelto_por_id`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- AddForeignKey
ALTER TABLE `horas_extra_personal` ADD CONSTRAINT `horas_extra_personal_usuario_id_fkey` FOREIGN KEY (`usuario_id`) REFERENCES `usuarios`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `horas_extra_personal` ADD CONSTRAINT `horas_extra_personal_resuelto_por_id_fkey` FOREIGN KEY (`resuelto_por_id`) REFERENCES `usuarios`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `horas_extra_personal` ADD CONSTRAINT `horas_extra_personal_entrada_id_fkey` FOREIGN KEY (`entrada_id`) REFERENCES `checadas_zona`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;
