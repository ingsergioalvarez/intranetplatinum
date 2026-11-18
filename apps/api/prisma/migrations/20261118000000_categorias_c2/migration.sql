-- A-98: categorías de reporte propias del C2. `ambito` dice a quién se le ofrece cada categoría principal (sus
-- subcategorías siguen a la principal). Las que ya existen quedan para guardias, supervisores y administradores.
ALTER TABLE `categorias_reporte` ADD COLUMN `ambito` ENUM('guardia', 'c2', 'ambos') NOT NULL DEFAULT 'guardia';

-- Las categorías con las que el C2 levanta sus reportes (solo el C2; el cliente nunca las ve).
INSERT INTO `categorias_reporte` (`nombre`, `icono`, `orden`, `activo`, `ambito`, `created_at`, `updated_at`) VALUES
  ('Actos inseguros', 'shield-alert', 100, true, 'c2', CURRENT_TIMESTAMP(3), CURRENT_TIMESTAMP(3)),
  ('Actividad sospechosa', 'shield-alert', 101, true, 'c2', CURRENT_TIMESTAMP(3), CURRENT_TIMESTAMP(3)),
  ('Posibles riesgos y lo que derive', 'shield-alert', 102, true, 'c2', CURRENT_TIMESTAMP(3), CURRENT_TIMESTAMP(3)),
  ('Desastres naturales', 'droplets', 103, true, 'c2', CURRENT_TIMESTAMP(3), CURRENT_TIMESTAMP(3)),
  ('Alguien durmiendo', 'circle-help', 104, true, 'c2', CURRENT_TIMESTAMP(3), CURRENT_TIMESTAMP(3)),
  ('Movimiento inusual', 'circle-help', 105, true, 'c2', CURRENT_TIMESTAMP(3), CURRENT_TIMESTAMP(3)),
  ('Personal no identificado', 'key-round', 106, true, 'c2', CURRENT_TIMESTAMP(3), CURRENT_TIMESTAMP(3)),
  ('Falta de equipo de protección', 'shield-alert', 107, true, 'c2', CURRENT_TIMESTAMP(3), CURRENT_TIMESTAMP(3)),
  ('Riesgos operativos', 'circle-help', 108, true, 'c2', CURRENT_TIMESTAMP(3), CURRENT_TIMESTAMP(3));
