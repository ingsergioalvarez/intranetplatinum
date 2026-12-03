-- A-169: si al registrar un rostro la cámara lo vio algo parecido al de otra persona (para que RH compare las fotos).
-- AlterTable
ALTER TABLE `rostros_guardia` ADD COLUMN `parecido` JSON NULL;
