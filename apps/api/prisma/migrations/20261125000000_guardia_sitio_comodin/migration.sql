-- A-127: el guardia pertenece a un sitio aunque todavía no tenga turno; guardia comodín con su supervisor.
ALTER TABLE `usuarios` ADD COLUMN `sitio_id` INTEGER NULL,
    ADD COLUMN `es_comodin` BOOLEAN NOT NULL DEFAULT false,
    ADD COLUMN `supervisor_id` INTEGER NULL;

CREATE INDEX `usuarios_sitio_id_idx` ON `usuarios`(`sitio_id`);
CREATE INDEX `usuarios_supervisor_id_idx` ON `usuarios`(`supervisor_id`);

ALTER TABLE `usuarios` ADD CONSTRAINT `usuarios_sitio_id_fkey` FOREIGN KEY (`sitio_id`) REFERENCES `sitios`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE `usuarios` ADD CONSTRAINT `usuarios_supervisor_id_fkey` FOREIGN KEY (`supervisor_id`) REFERENCES `usuarios`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;

-- Los guardias que ya existen quedan con el sitio de su asignación vigente (directa o por un grupo); sin asignación, sin sitio.
UPDATE `usuarios` u
JOIN `roles` r ON r.`id` = u.`rol_id` AND r.`clave` = 'guardia'
SET u.`sitio_id` = (
    SELECT sg.`sitio_id`
    FROM `sitio_guardia` sg
    WHERE (sg.`usuario_id` = u.`id`
           OR sg.`grupo_id` IN (SELECT gi.`grupo_id` FROM `grupo_integrantes` gi WHERE gi.`usuario_id` = u.`id`))
      AND sg.`desde` <= CURDATE()
      AND (sg.`vigente_hasta` IS NULL OR sg.`vigente_hasta` >= CURDATE())
    ORDER BY (sg.`usuario_id` IS NULL), sg.`desde` DESC, sg.`id` DESC
    LIMIT 1
)
WHERE u.`deleted_at` IS NULL;
