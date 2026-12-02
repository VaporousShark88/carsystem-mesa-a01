import { useId, useState } from 'react';
import type { MarcaVehiculo } from '@shared/tipos';
import { IconoAbajo, IconoReiniciar } from './iconos';

export interface Vehiculo {
  marca?: string;
  linea?: string;
  anio?: number;
}

type Paso = 'marca' | 'linea' | 'anio';

const ANIO_MAS_ANTIGUO = 2008;
const ANIO_MAS_RECIENTE = 2026;

function aniosDe(desde: number | null, hasta: number | null): number[] {
  const inicio = desde ?? ANIO_MAS_ANTIGUO;
  const fin = hasta ?? ANIO_MAS_RECIENTE;
  return Array.from({ length: fin - inicio + 1 }, (_, i) => fin - i);
}

interface Props {
  marcas: MarcaVehiculo[];
  valor: Vehiculo;
  onCambio: (vehiculo: Vehiculo) => void;
}

/**
 * Selector de vehículo en tres pasos. Cada elección abre el siguiente paso, así que encontrar
 * el repuesto toma tres toques. Los pasos son grupos de radio: funcionan con teclado.
 */
export function BuscadorVehiculo({ marcas, valor, onCambio }: Props) {
  const id = useId();
  const [paso, setPaso] = useState<Paso | null>(valor.marca ? null : 'marca');

  const marca = marcas.find((m) => m.marca === valor.marca);
  const linea = marca?.lineas.find((l) => l.linea === valor.linea);

  const opciones: Record<Paso, (string | number)[]> = {
    marca: marcas.map((m) => m.marca),
    linea: marca?.lineas.map((l) => l.linea) ?? [],
    anio: linea ? aniosDe(linea.anioDesde, linea.anioHasta) : [],
  };

  function elegir(en: Paso, opcion: string | number) {
    if (en === 'marca') {
      onCambio({ marca: String(opcion) });
      setPaso('linea');
    } else if (en === 'linea') {
      onCambio({ marca: valor.marca, linea: String(opcion) });
      setPaso('anio');
    } else {
      onCambio({ ...valor, anio: Number(opcion) });
      setPaso(null);
    }
  }

  const segmentos: { paso: Paso; etiqueta: string; valor: string | undefined; vacio: string; activo: boolean }[] = [
    { paso: 'marca', etiqueta: 'Marca', valor: valor.marca, vacio: 'Elige', activo: true },
    { paso: 'linea', etiqueta: 'Línea', valor: valor.linea, vacio: 'Elige', activo: Boolean(valor.marca) },
    { paso: 'anio', etiqueta: 'Año', valor: valor.anio?.toString(), vacio: 'Elige', activo: Boolean(valor.linea) },
  ];

  const titulos: Record<Paso, string> = {
    marca: '¿De qué marca es tu vehículo?',
    linea: `¿Qué línea de ${valor.marca ?? 'la marca'}?`,
    anio: `¿De qué año es tu ${valor.linea ?? 'vehículo'}?`,
  };

  return (
    <div className="rounded-3xl border border-linea bg-elevada shadow-flotante">
      <div className="flex flex-col gap-1 p-1.5 sm:flex-row sm:items-stretch">
        {segmentos.map((segmento) => (
          <button
            key={segmento.paso}
            type="button"
            disabled={!segmento.activo}
            aria-expanded={paso === segmento.paso}
            aria-controls={`${id}-panel`}
            onClick={() => setPaso(paso === segmento.paso ? null : segmento.paso)}
            className={`flex min-h-14 flex-1 cursor-pointer items-center justify-between gap-3 rounded-[18px] px-4 text-left transition-colors duration-150 disabled:cursor-not-allowed disabled:opacity-40 ${
              paso === segmento.paso ? 'bg-superficie' : 'hover:bg-superficie/60'
            }`}
          >
            <span className="flex flex-col">
              <span className="text-xs font-semibold text-texto-suave">{segmento.etiqueta}</span>
              <span className={`text-base leading-snug font-semibold tracking-[-0.01em] ${segmento.valor ? '' : 'text-texto-suave'}`}>
                {segmento.valor ?? segmento.vacio}
              </span>
            </span>
            <IconoAbajo
              size={16}
              className={`shrink-0 text-texto-suave transition-transform duration-200 ease-salida ${
                paso === segmento.paso ? 'rotate-180' : ''
              }`}
            />
          </button>
        ))}

        {valor.marca && (
          <button
            type="button"
            onClick={() => {
              onCambio({});
              setPaso('marca');
            }}
            className="flex min-h-11 cursor-pointer items-center justify-center gap-2 rounded-[18px] px-4 text-sm font-semibold text-texto-suave transition-[background-color,color,scale] duration-150 hover:bg-superficie hover:text-texto active:scale-[0.97] sm:min-h-14"
          >
            <IconoReiniciar size={16} />
            Empezar de nuevo
          </button>
        )}
      </div>

      {/* El panel crece con grid-template-rows: anima el alto sin medirlo. */}
      <div
        id={`${id}-panel`}
        className={`grid transition-[grid-template-rows] duration-300 ease-salida ${paso ? 'grid-rows-[1fr]' : 'grid-rows-[0fr]'}`}
      >
        <div className="overflow-hidden">
          {paso && (
            <fieldset key={paso} className="aparecer m-0 border-0 border-t border-linea px-5 pt-4 pb-5">
              <legend className="float-left mb-3 w-full p-0 text-sm font-semibold text-texto-suave">{titulos[paso]}</legend>
              <div className="clear-both flex flex-wrap gap-2">
                {opciones[paso].map((opcion) => {
                  const elegido = String(valor[paso] ?? '') === String(opcion);
                  return (
                    <label key={opcion} className="cursor-pointer">
                      <input
                        type="radio"
                        name={`${id}-${paso}`}
                        className="peer sr-only"
                        checked={elegido}
                        onChange={() => elegir(paso, opcion)}
                        onClick={() => elegido && elegir(paso, opcion)}
                      />
                      <span className="flex min-h-10 items-center rounded-full border border-linea-fuerte px-4 text-[15px] font-semibold transition-[background-color,border-color,color,scale] duration-150 peer-checked:border-accion peer-checked:bg-accion peer-checked:text-sobre-accion peer-focus-visible:outline-2 peer-focus-visible:outline-offset-2 peer-focus-visible:outline-senal hover:border-texto active:scale-[0.97]">
                        {opcion}
                      </span>
                    </label>
                  );
                })}
              </div>
            </fieldset>
          )}
        </div>
      </div>
    </div>
  );
}
