import { useState } from 'react';
import { PUESTOS_ALTA_MAX, type PuestoData } from '@platinum/shared';
import { ATAJOS, nombreLibre, type AtajoId } from './atajosPuestos';

/** Lista de puestos del alta de un sitio (A-106): atajos, edición de uno a la vez y validación al crear. */
export function usePuestosAlta() {
  const [puestos, setPuestos] = useState<PuestoData[]>([]);
  /** Índice del puesto que se edita, 'nuevo' para uno recién agregado, o null. */
  const [editando, setEditando] = useState<number | 'nuevo' | null>(null);
  const [error, setError] = useState('');

  const agregarAtajo = (id: AtajoId) => {
    const atajo = ATAJOS.find((a) => a.id === id);
    if (!atajo) return;
    setPuestos((previos) => {
      const lista = [...previos];
      for (const p of atajo.puestos) {
        if (lista.length >= PUESTOS_ALTA_MAX) break;
        lista.push({ ...p, nombre: nombreLibre(p.nombre, lista.map((x) => x.nombre)) });
      }
      return lista;
    });
    setEditando(null);
    setError('');
  };

  const guardar = (donde: number | 'nuevo', data: PuestoData) => {
    setPuestos((previos) => (donde === 'nuevo' ? [...previos, data] : previos.map((p, i) => (i === donde ? data : p))));
    setEditando(null);
    setError('');
  };

  const quitar = (i: number) => {
    setPuestos((previos) => previos.filter((_, k) => k !== i));
    setEditando(null);
  };

  /** Devuelve los puestos a crear, o null (y marca el motivo) si falta algo. */
  const validar = (): PuestoData[] | null => {
    if (editando !== null) {
      setError('Toca «Listo» para terminar de editar el puesto.');
      return null;
    }
    if (puestos.length === 0) {
      setError('Agrega al menos un puesto: es lo que el sitio necesita cubrir.');
      return null;
    }
    setError('');
    return puestos;
  };

  return { puestos, editando, setEditando, error, agregarAtajo, guardar, quitar, validar };
}

export type PuestosAltaEstado = ReturnType<typeof usePuestosAlta>;
