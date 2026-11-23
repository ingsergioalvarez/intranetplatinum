import { Component, type ReactNode } from 'react';
import { Button } from '../../components/ui';

interface Props {
  children: ReactNode;
  className?: string;
}

/**
 * Si el mapa falla por cualquier motivo, solo se cae el mapa: el panel de zonas y clientes sigue funcionando y se puede
 * reintentar, en vez de dejar la pantalla de error de toda la aplicación (A-117c).
 */
export class ErrorDelMapa extends Component<Props, { fallo: boolean }> {
  state = { fallo: false };

  static getDerivedStateFromError() {
    return { fallo: true };
  }

  render() {
    if (!this.state.fallo) return this.props.children;
    return (
      <div className={`${this.props.className ?? ''} flex flex-col items-center justify-center gap-3 rounded-xl border border-slate-200 bg-slate-50 p-6 text-center`}>
        <p className="font-semibold text-slate-800">No se pudo mostrar el mapa</p>
        <p className="text-sm text-slate-600">El resto de la pantalla sigue funcionando. Intenta de nuevo; si sigue igual, recarga la página.</p>
        <Button variant="secondary" onClick={() => this.setState({ fallo: false })}>
          Reintentar
        </Button>
      </div>
    );
  }
}
