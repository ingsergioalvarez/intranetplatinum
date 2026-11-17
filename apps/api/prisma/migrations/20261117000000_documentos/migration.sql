-- CreateTable
CREATE TABLE `documentos` (
    `id` INTEGER NOT NULL AUTO_INCREMENT,
    `folio` VARCHAR(20) NULL,
    `tipo` ENUM('incidencia', 'carta', 'interno') NOT NULL,
    `titulo` VARCHAR(120) NOT NULL,
    `estado` ENUM('borrador', 'emitido') NOT NULL DEFAULT 'borrador',
    `contenido` JSON NOT NULL,
    `original` JSON NOT NULL,
    `editado` BOOLEAN NOT NULL DEFAULT false,
    `firmas` JSON NOT NULL,
    `oficinas` JSON NOT NULL,
    `enviar_cliente` BOOLEAN NOT NULL DEFAULT false,
    `cliente_descarga` BOOLEAN NOT NULL DEFAULT false,
    `hash` CHAR(64) NULL,
    `creado_por_id` INTEGER NULL,
    `emitido_por_id` INTEGER NULL,
    `emitido_en` DATETIME(3) NULL,
    `reemplaza_id` INTEGER NULL,
    `motivo_correccion` VARCHAR(300) NULL,
    `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updated_at` DATETIME(3) NOT NULL,

    UNIQUE INDEX `documentos_folio_key`(`folio`),
    INDEX `documentos_estado_tipo_idx`(`estado`, `tipo`),
    INDEX `documentos_creado_por_id_idx`(`creado_por_id`),
    INDEX `documentos_emitido_por_id_idx`(`emitido_por_id`),
    INDEX `documentos_reemplaza_id_idx`(`reemplaza_id`),
    INDEX `documentos_created_at_idx`(`created_at`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- AddForeignKey
ALTER TABLE `documentos` ADD CONSTRAINT `documentos_creado_por_id_fkey` FOREIGN KEY (`creado_por_id`) REFERENCES `usuarios`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `documentos` ADD CONSTRAINT `documentos_emitido_por_id_fkey` FOREIGN KEY (`emitido_por_id`) REFERENCES `usuarios`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `documentos` ADD CONSTRAINT `documentos_reemplaza_id_fkey` FOREIGN KEY (`reemplaza_id`) REFERENCES `documentos`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;
