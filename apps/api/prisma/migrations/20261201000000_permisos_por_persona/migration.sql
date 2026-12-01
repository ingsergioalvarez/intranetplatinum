-- A-156: permisos por persona (ajustes sobre los de su rol).
-- CreateTable
CREATE TABLE `usuario_permiso` (
    `usuario_id` INTEGER NOT NULL,
    `permiso_id` INTEGER NOT NULL,
    `concedido` BOOLEAN NOT NULL,
    `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    INDEX `usuario_permiso_permiso_id_idx`(`permiso_id`),
    PRIMARY KEY (`usuario_id`, `permiso_id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- AddForeignKey
ALTER TABLE `usuario_permiso` ADD CONSTRAINT `usuario_permiso_usuario_id_fkey` FOREIGN KEY (`usuario_id`) REFERENCES `usuarios`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `usuario_permiso` ADD CONSTRAINT `usuario_permiso_permiso_id_fkey` FOREIGN KEY (`permiso_id`) REFERENCES `permisos`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;
