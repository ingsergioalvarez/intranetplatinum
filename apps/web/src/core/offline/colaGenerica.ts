import { useMemo, useSyncExternalStore } from 'react';

/** Lo mínimo que lleva cualquier cosa guardada en el celular hasta poder enviarla. */
export interface Pendiente {
  /** UUID: el servidor no la duplica si se reenvía. */
  idCliente: string;
  usuarioId: number;
  /** Hora estimada (reloj corregido) al hacerla: define el orden. */
  capturadaEn: string;
  /** Motivo por el que el servidor la rechazó (la cola se detiene hasta que se descarte). */
  error?: string;
}

/**
 * Cola de cosas hechas sin conexión, guardada en IndexedDB y en memoria (como la de las marcas de los guardias, AS2-02, pero con
 * su propia base para no tocarla). Sin IndexedDB queda solo en memoria y se pierde al cerrar la app.
 */
export function crearCola<T extends Pendiente>(bd: string, tabla: string) {
  let cache: T[] = [];
  const oyentes = new Set<() => void>();
  const avisar = () => oyentes.forEach((f) => f());

  function abrir(): Promise<IDBDatabase> {
    return new Promise((ok, ko) => {
      if (typeof indexedDB === 'undefined') return ko(new Error('Sin IndexedDB'));
      const r = indexedDB.open(bd, 1);
      r.onupgradeneeded = () => r.result.createObjectStore(tabla, { keyPath: 'idCliente' });
      r.onsuccess = () => ok(r.result);
      r.onerror = () => ko(r.error);
    });
  }

  async function tx<R>(modo: IDBTransactionMode, f: (t: IDBObjectStore) => IDBRequest<R>): Promise<R> {
    const db = await abrir();
    return new Promise((ok, ko) => {
      const req = f(db.transaction(tabla, modo).objectStore(tabla));
      req.onsuccess = () => ok(req.result);
      req.onerror = () => ko(req.error);
    });
  }

  const ordenar = (l: T[]) => [...l].sort((a, b) => a.capturadaEn.localeCompare(b.capturadaEn));

  const listo = tx('readonly', (t) => t.getAll() as IDBRequest<T[]>)
    .then((l) => {
      cache = ordenar(l);
      avisar();
    })
    .catch(() => undefined);

  const suscribir = (f: () => void) => {
    oyentes.add(f);
    return () => void oyentes.delete(f);
  };

  return {
    async encolar(m: T) {
      await listo;
      cache = ordenar([...cache.filter((x) => x.idCliente !== m.idCliente), m]);
      avisar();
      await tx('readwrite', (t) => t.put(m)).catch(() => undefined);
    },
    async quitar(idCliente: string) {
      cache = cache.filter((x) => x.idCliente !== idCliente);
      avisar();
      await tx('readwrite', (t) => t.delete(idCliente)).catch(() => undefined);
    },
    async marcarConError(idCliente: string, error: string) {
      const m = cache.find((x) => x.idCliente === idCliente);
      if (!m) return;
      const nueva = { ...m, error };
      cache = cache.map((x) => (x.idCliente === idCliente ? nueva : x));
      avisar();
      await tx('readwrite', (t) => t.put(nueva)).catch(() => undefined);
    },
    pendientesDe: (usuarioId: number) => cache.filter((m) => m.usuarioId === usuarioId),
    /** Lo pendiente de enviar de ese usuario, en orden. */
    useCola(usuarioId: number | undefined) {
      const todas = useSyncExternalStore(suscribir, () => cache);
      return useMemo(() => (usuarioId === undefined ? [] : todas.filter((m) => m.usuarioId === usuarioId)), [todas, usuarioId]);
    },
  };
}
