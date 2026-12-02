import type { CSSProperties } from 'react';
import type { Referencia } from '@shared/tipos';
import { pesos } from '../formato';
import type { Vehiculo } from './BuscadorVehiculo';
import { IconoAviso, IconoCheck, IconoFlecha } from './iconos';

interface Props {
  referencia: Referencia;
  vehiculo: Vehiculo;
  /** Posición en la cuadrícula: escalona la entrada. */
  indice: number;
  onCotizar: (referencia: Referencia) => void;
}

/** Explica en una línea por qué la pieza sirve para el vehículo buscado. */
function Compatibilidad({ referencia, vehiculo }: Pick<Props, 'referencia' | 'vehiculo'>) {
  const coincidencia = referencia.coincidencia;
  if (!coincidencia) {
    return <p className="text-sm leading-snug text-texto-suave">{referencia.compatibilidadTexto}</p>;
  }

  const nombre = [vehiculo.linea ?? vehiculo.marca, vehiculo.anio].filter(Boolean).join(' ');
  if (coincidencia.tipo === 'modelo' && coincidencia.anioConfirmado) {
    return (
      <p className="flex items-start gap-2 text-sm leading-snug font-semibold text-disponible-texto">
        <IconoCheck size={16} className="mt-0.5 shrink-0" />
        <span>
          Compatible con tu {nombre}
          {coincidencia.nota && <span className="font-normal text-texto-suave"> · {coincidencia.nota}</span>}
        </span>
      </p>
    );
  }

  const aviso =
    coincidencia.tipo === 'modelo'
      ? `Sirve para ${vehiculo.linea}, pero la ficha no indica años. Lo confirmamos contigo.`
      : coincidencia.tipo === 'motor'
        ? `Depende del motor: ${coincidencia.nota}.`
        : (coincidencia.nota ?? 'Confirma la compatibilidad con un asesor.');
  return (
    <p className="flex items-start gap-2 text-sm leading-snug text-atencion-texto">
      <IconoAviso size={16} className="mt-0.5 shrink-0" />
      <span>{aviso}</span>
    </p>
  );
}

export function TarjetaProducto({ referencia, vehiculo, indice, onCotizar }: Props) {
  const estilo: CSSProperties = { animationDelay: `${Math.min(indice, 8) * 35}ms` };

  return (
    <li
      style={estilo}
      className="aparecer flex flex-col gap-3.5 rounded-tarjeta bg-superficie p-6 transition-[translate,box-shadow,background-color] duration-200 ease-salida hover:-translate-y-0.5 hover:bg-elevada hover:shadow-flotante"
    >
      <div className="flex items-center justify-between gap-3">
        <span className="font-mono text-[13px] font-medium text-texto-suave">{referencia.sku}</span>
        <span className="flex items-center gap-1.5 rounded-full bg-disponible-fondo px-2.5 py-1 text-[13px] font-semibold text-disponible-texto">
          <span aria-hidden="true" className="size-1.5 rounded-full bg-disponible" />
          {referencia.existencias} en bodega
        </span>
      </div>

      <div className="flex flex-col gap-1">
        <h3 className="text-[22px] leading-[1.12] font-bold tracking-[-0.03em] text-balance">{referencia.producto}</h3>
        <p className="text-sm text-texto-suave">
          {referencia.marca} · <span className="font-mono text-[13px]">{referencia.referenciaFabricante}</span>
        </p>
      </div>

      <Compatibilidad referencia={referencia} vehiculo={vehiculo} />

      <div className="mt-auto flex items-end justify-between gap-4 pt-3">
        <div className="flex flex-col gap-0.5">
          <span className="text-[13px] font-semibold text-texto-suave">Precio de lista</span>
          <span className="text-[32px] leading-none font-bold tracking-[-0.045em] tabular-nums">
            {pesos(referencia.precioCop)}
          </span>
        </div>
        <button
          type="button"
          onClick={() => onCotizar(referencia)}
          aria-label={`Cotizar ${referencia.producto}`}
          className="flex min-h-11 shrink-0 cursor-pointer items-center gap-1.5 rounded-full bg-accion pr-3.5 pl-4.5 text-[15px] font-semibold text-sobre-accion transition-[scale,gap] duration-150 ease-salida hover:gap-2.5 active:scale-[0.97]"
        >
          Cotizar
          <IconoFlecha size={16} />
        </button>
      </div>
    </li>
  );
}

/** Marcador de posición con la misma silueta de la tarjeta, mientras responde la API. */
export function TarjetaCargando() {
  return (
    <li aria-hidden="true" className="flex h-[268px] animate-pulse flex-col gap-3.5 rounded-tarjeta bg-superficie p-6">
      <div className="h-4 w-16 rounded-full bg-linea" />
      <div className="h-6 w-4/5 rounded-lg bg-linea" />
      <div className="h-4 w-1/2 rounded-full bg-linea" />
      <div className="mt-auto h-8 w-2/5 rounded-lg bg-linea" />
    </li>
  );
}
