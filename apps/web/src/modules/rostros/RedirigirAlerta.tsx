import { Navigate, useParams } from 'react-router-dom';

/** Enlace viejo `/alertas-rostro/:id`: ahora la persona se abre dentro de la pestaña Alertas del módulo Rostros (A-217). */
export function RedirigirAlerta() {
  const { id } = useParams();
  return <Navigate to={`/rostros?pestana=alertas${id ? `&persona=${id}` : ''}`} replace />;
}
