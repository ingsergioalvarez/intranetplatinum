-- A-88: el administrador ya no "tiene todo" (su lista de permisos es explícita). Marcar asistencia es del guardia: se le
-- quita al rol admin, que lo traía por la regla anterior. Los permisos nuevos los reparte el seed sin tocar lo editado.
DELETE rp FROM `rol_permiso` rp
JOIN `roles` r ON r.`id` = rp.`rol_id`
JOIN `permisos` p ON p.`id` = rp.`permiso_id`
WHERE r.`clave` = 'admin' AND p.`clave` = 'asistencia.marcar';
