-- A-132: llegadas a los sitios de la ruta y visitas extra, con foto del sitio.
-- AlterTable
ALTER TABLE `avisos` MODIFY `tipo` ENUM('reporte_nuevo', 'reporte_estatus', 'reporte_comentario', 'rostro_pendiente', 'rostro_suplantacion', 'rostro_duplicado', 'rostro_pantalla', 'rostro_reto', 'rostro_aprobado', 'rostro_rechazado', 'cuenta_intento', 'asignacion', 'grupo', 'retardo', 'marca_alerta', 'horas_extra', 'cobertura', 'emergencia', 'c2_sitio', 'ruta') NOT NULL;

-- CreateTable
CREATE TABLE `ruta_llegadas` (
    `id` INTEGER NOT NULL AUTO_INCREMENT,
    `id_cliente` CHAR(36) NOT NULL,
    `usuario_id` INTEGER NOT NULL,
    `sitio_id` INTEGER NOT NULL,
    `fecha` DATE NOT NULL,
    `tipo` VARCHAR(8) NOT NULL,
    `lat` DECIMAL(10, 7) NOT NULL,
    `lng` DECIMAL(10, 7) NOT NULL,
    `precision_m` INTEGER NOT NULL,
    `distancia_m` INTEGER NULL,
    `foto_clave` VARCHAR(255) NULL,
    `motivo` VARCHAR(30) NULL,
    `motivo_texto` VARCHAR(150) NULL,
    `nota` VARCHAR(200) NULL,
    `registrada_en` DATETIME(3) NOT NULL,
    `recibida_en` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `ip` VARCHAR(45) NULL,
    `user_agent` VARCHAR(255) NULL,

    UNIQUE INDEX `ruta_llegadas_id_cliente_key`(`id_cliente`),
    INDEX `ruta_llegadas_fecha_usuario_id_idx`(`fecha`, `usuario_id`),
    INDEX `ruta_llegadas_sitio_id_idx`(`sitio_id`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- AddForeignKey
ALTER TABLE `ruta_llegadas` ADD CONSTRAINT `ruta_llegadas_usuario_id_fkey` FOREIGN KEY (`usuario_id`) REFERENCES `usuarios`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `ruta_llegadas` ADD CONSTRAINT `ruta_llegadas_sitio_id_fkey` FOREIGN KEY (`sitio_id`) REFERENCES `sitios`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;
