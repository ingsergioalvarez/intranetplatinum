-- A-118: zonas donde checa cada supervisor (varias por persona). Es solo para saber dónde checó; no da acceso a clientes.
CREATE TABLE `usuario_zona` (
    `usuario_id` INTEGER NOT NULL,
    `zona_id` INTEGER NOT NULL,
    `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    INDEX `usuario_zona_zona_id_idx`(`zona_id`),
    PRIMARY KEY (`usuario_id`, `zona_id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

ALTER TABLE `usuario_zona` ADD CONSTRAINT `usuario_zona_usuario_id_fkey` FOREIGN KEY (`usuario_id`) REFERENCES `usuarios`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE `usuario_zona` ADD CONSTRAINT `usuario_zona_zona_id_fkey` FOREIGN KEY (`zona_id`) REFERENCES `zonas`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;
