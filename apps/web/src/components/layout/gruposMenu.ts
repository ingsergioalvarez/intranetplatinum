import { create } from 'zustand';
import type { LucideIcon } from 'lucide-react';
import { Activity, BookOpen, Folder, Settings, Workflow } from 'lucide-react';

/** Icono de cada grupo del menú (los títulos salen de `MENU_POR_ROL`). */
export const ICONO_GRUPO: Record<string, LucideIcon> = {
  Seguimiento: Activity,
  Operación: Workflow,
  Administración: Settings,
  Consulta: BookOpen,
};
export const iconoDeGrupo = (titulo: string): LucideIcon => ICONO_GRUPO[titulo] ?? Folder;

/** ¿La ruta del menú es la pantalla actual (o una de sus hijas)? */
export const rutaActiva = (to: string, pathname: string) =>
  to === '/' ? pathname === '/' : pathname === to || pathname.startsWith(`${to}/`);

/**
 * Grupos de la barra de escritorio que el usuario dejó abiertos (A-96). Se recuerda en este equipo; el grupo de la
 * pantalla en que se está se abre solo.
 */
const CLAVE = 'ui.barra.grupos';

function inicial(): Record<string, boolean> {
  try {
    const v = JSON.parse(localStorage.getItem(CLAVE) ?? '{}') as unknown;
    return v && typeof v === 'object' ? (v as Record<string, boolean>) : {};
  } catch {
    return {};
  }
}

interface GruposState {
  abiertos: Record<string, boolean>;
  alternar: (titulo: string) => void;
  abrir: (titulo: string) => void;
}

const guardar = (abiertos: Record<string, boolean>) => {
  try {
    localStorage.setItem(CLAVE, JSON.stringify(abiertos));
  } catch {
    // No se pudo recordar: vale solo para esta sesión.
  }
};

export const useGruposMenu = create<GruposState>((set, get) => ({
  abiertos: inicial(),
  alternar: (titulo) => {
    const abiertos = { ...get().abiertos, [titulo]: !get().abiertos[titulo] };
    set({ abiertos });
    guardar(abiertos);
  },
  abrir: (titulo) => {
    if (get().abiertos[titulo]) return;
    const abiertos = { ...get().abiertos, [titulo]: true };
    set({ abiertos });
    guardar(abiertos);
  },
}));
