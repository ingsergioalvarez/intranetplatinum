-- A-101: cada contacto del cliente puede tener acceso a la intranet (el usuario con rol cliente ligado a él).
ALTER TABLE `cliente_contactos` ADD COLUMN `usuario_id` INTEGER NULL;

CREATE UNIQUE INDEX `cliente_contactos_usuario_id_key` ON `cliente_contactos`(`usuario_id`);

ALTER TABLE `cliente_contactos` ADD CONSTRAINT `cliente_contactos_usuario_id_fkey` FOREIGN KEY (`usuario_id`) REFERENCES `usuarios`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;

-- El supervisor también da acceso a la intranet a los contactos de un cliente (encendido por defecto; se puede apagar
-- desde Roles y permisos). El permiso ya existía (lo traía el admin), así que el seed no se lo daría al supervisor.
INSERT INTO `rol_permiso` (`rol_id`, `permiso_id`)
SELECT r.`id`, p.`id`
FROM `roles` r
JOIN `permisos` p ON p.`clave` = 'clientes.accesos'
WHERE r.`clave` = 'supervisor'
  AND NOT EXISTS (SELECT 1 FROM `rol_permiso` rp WHERE rp.`rol_id` = r.`id` AND rp.`permiso_id` = p.`id`);
