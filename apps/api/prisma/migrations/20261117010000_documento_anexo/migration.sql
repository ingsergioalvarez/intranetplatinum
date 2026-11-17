-- AlterTable
ALTER TABLE `documentos` ADD COLUMN `anexo_informe_id` INTEGER NULL;

-- CreateIndex
CREATE INDEX `documentos_anexo_informe_id_idx` ON `documentos`(`anexo_informe_id`);

-- AddForeignKey
ALTER TABLE `documentos` ADD CONSTRAINT `documentos_anexo_informe_id_fkey` FOREIGN KEY (`anexo_informe_id`) REFERENCES `informes_asistencia`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;
