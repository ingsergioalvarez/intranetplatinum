-- A-119a: checadas de supervisores y administradores en zonas (entrada, comida y salida; sin sitio ni turno).
CREATE TABLE `checadas_zona` (
    `id` INTEGER NOT NULL AUTO_INCREMENT,
    `id_cliente` CHAR(36) NOT NULL,
    `usuario_id` INTEGER NOT NULL,
    `entrada_id` INTEGER NULL,
    `tipo` ENUM('entrada', 'inicio_comida', 'fin_comida', 'salida', 'salida_extra') NOT NULL,
    `registrada_en` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `lat` DECIMAL(10, 7) NULL,
    `lng` DECIMAL(10, 7) NULL,
    `precision_m` INTEGER NULL,
    `zona_id` INTEGER NULL,
    `zona_nombre` VARCHAR(100) NULL,
    `fuera_de_zona` BOOLEAN NOT NULL DEFAULT false,
    `motivo_fuera` VARCHAR(200) NULL,
    `nota` VARCHAR(200) NULL,
    `alertas` JSON NOT NULL,
    `foto_clave` VARCHAR(255) NULL,
    `rostro_distancia` DOUBLE NULL,
    `rostro_id` INTEGER NULL,
    `rostro_intentos` INTEGER NULL,
    `recibida_en` DATETIME(3) NULL,
    `hora_celular` DATETIME(3) NULL,
    `desfase_seg` INTEGER NULL,
    `ip` VARCHAR(45) NULL,
    `user_agent` VARCHAR(255) NULL,

    UNIQUE INDEX `checadas_zona_id_cliente_key`(`id_cliente`),
    INDEX `checadas_zona_usuario_id_registrada_en_idx`(`usuario_id`, `registrada_en`),
    INDEX `checadas_zona_entrada_id_idx`(`entrada_id`),
    INDEX `checadas_zona_zona_id_idx`(`zona_id`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

ALTER TABLE `checadas_zona` ADD CONSTRAINT `checadas_zona_usuario_id_fkey` FOREIGN KEY (`usuario_id`) REFERENCES `usuarios`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE `checadas_zona` ADD CONSTRAINT `checadas_zona_zona_id_fkey` FOREIGN KEY (`zona_id`) REFERENCES `zonas`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;

ALTER TABLE `checadas_zona` ADD CONSTRAINT `checadas_zona_rostro_id_fkey` FOREIGN KEY (`rostro_id`) REFERENCES `rostros_guardia`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;
