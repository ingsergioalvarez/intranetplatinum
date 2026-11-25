import multer from 'multer';
import { env } from '../../config/env';
import { HttpError } from '../errors/HttpError';

// Filtro rápido por tipo declarado; el servicio confirma con `detectarImagen` (firma de bytes).
const IMAGE_MIME_TYPES = ['image/jpeg', 'image/png', 'image/webp', 'image/heic', 'image/heif'];

/**
 * Subida de imágenes en memoria; el `StorageService` decide dónde guardarlas.
 * Uso: `router.post('/', uploadImages.array('fotos', 10), controller.create)`.
 */
export const uploadImages = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: env.MAX_UPLOAD_MB * 1024 * 1024, files: 10 },
  fileFilter: (_req, file, cb) => {
    if (IMAGE_MIME_TYPES.includes(file.mimetype)) return cb(null, true);
    cb(new HttpError(400, 'UPLOAD_ERROR', `Tipo de archivo no permitido: ${file.mimetype}`));
  },
});

const EXCEL_MIME_TYPES = ['application/vnd.openxmlformats-officedocument.spreadsheetml.sheet', 'application/octet-stream'];

/** Subida de un Excel (.xlsx) en memoria, para la carga masiva (A-126). */
export const uploadExcel = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 5 * 1024 * 1024, files: 1 },
  fileFilter: (_req, file, cb) => {
    if (/\.xlsx$/i.test(file.originalname) && EXCEL_MIME_TYPES.includes(file.mimetype)) return cb(null, true);
    cb(new HttpError(400, 'UPLOAD_ERROR', 'Sube el Excel de carga (.xlsx)'));
  },
});
