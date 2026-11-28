-- A-144: turno del catálogo para quien checa en zonas (supervisores, administradores y RH); sin turno usa el horario base.
ALTER TABLE `usuarios` ADD COLUMN `turno_id` INTEGER NULL,
    ADD COLUMN `turno_desde` DATE NULL;

CREATE INDEX `usuarios_turno_id_idx` ON `usuarios`(`turno_id`);

ALTER TABLE `usuarios` ADD CONSTRAINT `usuarios_turno_id_fkey` FOREIGN KEY (`turno_id`) REFERENCES `turnos`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;
