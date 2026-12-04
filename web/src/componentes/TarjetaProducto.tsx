import type { CSSProperties } from 'react';
import type { Referencia } from '@shared/tipos';
import { pesos } from '../formato';
import type { Vehiculo } from './BuscadorVehiculo';
import { precargarVisor, tieneModelo3D } from '../visor/modelos';
import { ImagenRepuesto } from './ImagenRepuesto';
import { IconoAviso, IconoCheck, IconoCubo, IconoFlecha, IconoGarantia } from './iconos';
import { botonPrincipal, botonSecundario, Etiqueta } from './ui';

interface Props {
  referencia: Referencia;
  vehiculo: Vehiculo;
  /** Posición en la cuadrícula: escalona la entrada. */
  indice: number;
  onCotizar: (referencia: Referencia) => void;
  /** Abre la vitrina 3D. Solo aparece en las referencias que tienen modelo. */
  onVer3D?: (referencia: Referencia) => void;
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

export function TarjetaProducto({ referencia, vehiculo, indice, onCotizar, onVer3D }: Props) {
  const estilo: CSSProperties = { animationDelay: `${Math.min(indice, 8) * 35}ms` };
  const con3D = Boolean(onVer3D) && tieneModelo3D(referencia.sku);
  const foto = (
    <ImagenRepuesto
      sku={referencia.sku}
      formato="tarjeta"
      className="aspect-[3/2] w-full object-contain transition-[scale] duration-500 ease-salida group-hover:scale-[1.04] motion-reduce:transition-none"
    />
  );

  return (
    <li
      style={estilo}
      className="group aparecer flex flex-col gap-3.5 overflow-hidden rounded-tarjeta bg-superficie p-6 transition-[translate,box-shadow,background-color] duration-200 ease-salida hover:-translate-y-0.5 hover:bg-elevada hover:shadow-flotante"
    >
      {/* La foto sale del modelo 3D. Con el mouse abre la vitrina; con teclado, el botón «Ver en 3D». */}
      {tieneModelo3D(referencia.sku) &&
        (con3D ? (
          <button
            type="button"
            tabIndex={-1}
            aria-hidden="true"
            onClick={() => onVer3D?.(referencia)}
            onPointerEnter={() => precargarVisor(referencia.sku)}
            className="estudio -mx-6 -mt-6 mb-1 block cursor-pointer overflow-hidden"
          >
            {foto}
          </button>
        ) : (
          <div className="estudio -mx-6 -mt-6 mb-1 overflow-hidden">{foto}</div>
        ))}

      <div className="flex items-center justify-between gap-3">
        <span className="font-mono text-[13px] font-medium text-texto-suave">{referencia.sku}</span>
        <Etiqueta tono="disponible" punto>
          {referencia.existencias} en bodega
        </Etiqueta>
      </div>

      <div className="flex flex-col gap-1">
        <h3 className="text-xl leading-[1.12] font-bold tracking-[-0.03em] text-balance">{referencia.producto}</h3>
        <p className="text-sm text-texto-suave">
          {referencia.marca} · <span className="font-mono text-[13px]">{referencia.referenciaFabricante}</span>
        </p>
        <p className="mt-1 flex items-center gap-1.5 text-[13px] font-semibold text-texto-suave">
          <IconoGarantia size={15} className="shrink-0" />
          Garantía de {referencia.garantiaMeses} meses
        </p>
      </div>

      <Compatibilidad referencia={referencia} vehiculo={vehiculo} />

      {con3D && (
        <button
          type="button"
          onClick={() => onVer3D?.(referencia)}
          onPointerEnter={() => precargarVisor(referencia.sku)}
          onFocus={() => precargarVisor(referencia.sku)}
          aria-label={`Ver en 3D: ${referencia.producto}`}
          className={`${botonSecundario} self-start pl-3.5`}
        >
          <IconoCubo size={16} />
          Ver en 3D
        </button>
      )}

      <div className="mt-auto flex items-end justify-between gap-4 pt-3">
        <div className="flex flex-col gap-0.5">
          <span className="text-[13px] font-semibold text-texto-suave">Precio de lista</span>
          <span className="text-[28px] leading-none font-bold tracking-[-0.04em] tabular-nums">
            {pesos(referencia.precioCop)}
          </span>
        </div>
        <button
          type="button"
          onClick={() => onCotizar(referencia)}
          aria-label={`Cotizar ${referencia.producto}`}
          className={`${botonPrincipal} min-h-11 shrink-0 pr-3.5 text-[15px]`}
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
    <li aria-hidden="true" className="flex animate-pulse flex-col motion-reduce:animate-none gap-3.5 overflow-hidden rounded-tarjeta bg-superficie p-6">
      <div className="-mx-6 -mt-6 mb-1 aspect-[3/2] bg-linea/50" />
      <div className="h-4 w-16 rounded-full bg-linea" />
      <div className="h-6 w-4/5 rounded-lg bg-linea" />
      <div className="h-4 w-1/2 rounded-full bg-linea" />
      <div className="h-11 w-24 rounded-full bg-linea" />
      <div className="mt-auto h-8 w-2/5 rounded-lg bg-linea" />
    </li>
  );
}
