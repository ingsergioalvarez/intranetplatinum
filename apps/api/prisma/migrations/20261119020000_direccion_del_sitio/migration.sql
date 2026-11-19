-- A-103: dirección del sitio en campos (opcional). La columna `direccion` se conserva con la dirección armada.
ALTER TABLE `sitios`
  ADD COLUMN `calle` VARCHAR(120) NULL,
  ADD COLUMN `num_exterior` VARCHAR(20) NULL,
  ADD COLUMN `num_interior` VARCHAR(20) NULL,
  ADD COLUMN `colonia` VARCHAR(100) NULL,
  ADD COLUMN `codigo_postal` VARCHAR(5) NULL,
  ADD COLUMN `municipio` VARCHAR(100) NULL,
  ADD COLUMN `estado` VARCHAR(60) NULL;
