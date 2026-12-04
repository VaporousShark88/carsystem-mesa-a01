import { useEffect, useState } from 'react';
import type { EntradaConocimiento } from '@shared/tipos';
import { buscarConocimiento, mensajeDe } from '../api';
import { Foto } from '../componentes/Foto';
import { IconoAbajo, IconoBuscar, IconoFlecha } from '../componentes/iconos';
import { MarcoPublico } from '../componentes/MarcoPublico';
import { Aviso, botonPrincipal, claseCampo, Esqueleto, Vacio } from '../componentes/ui';
import { useTitulo } from '../preferencias';

// Preguntas frecuentes: la base de conocimiento que también respalda lo que redacta la IA.
// Es pública y de solo lectura; la búsqueda la resuelve la API.

type Estado = { tipo: 'cargando' } | { tipo: 'error'; mensaje: string } | { tipo: 'listo'; entradas: EntradaConocimiento[]; buscado: string };

function agrupar(entradas: EntradaConocimiento[]): { categoria: string; entradas: EntradaConocimiento[] }[] {
  const grupos = new Map<string, EntradaConocimiento[]>();
  for (const entrada of entradas) grupos.set(entrada.categoria, [...(grupos.get(entrada.categoria) ?? []), entrada]);
  return [...grupos].map(([categoria, lista]) => ({ categoria, entradas: lista }));
}

export function Ayuda() {
  useTitulo('Preguntas frecuentes');
  const [texto, setTexto] = useState('');
  const [estado, setEstado] = useState<Estado>({ tipo: 'cargando' });

  // La consulta sale cuando la persona deja de escribir un momento; la anterior se cancela.
  // Mientras llega la nueva, la lista anterior sigue en pantalla.
  useEffect(() => {
    const control = new AbortController();
    const buscado = texto.trim();
    const espera = window.setTimeout(() => {
      buscarConocimiento(buscado, control.signal)
        .then((entradas) => setEstado({ tipo: 'listo', entradas, buscado }))
        .catch((error: unknown) => {
          if (!control.signal.aborted) setEstado({ tipo: 'error', mensaje: mensajeDe(error) });
        });
    }, 250);
    return () => {
      window.clearTimeout(espera);
      control.abort();
    };
  }, [texto]);

  const entradas = estado.tipo === 'listo' ? estado.entradas : [];

  return (
    <MarcoPublico>
      <div className="mx-auto flex w-full max-w-3xl flex-col gap-8">
        <header className="flex flex-col gap-3">
          <h1 className="text-[34px] leading-[1.05] font-bold tracking-[-0.04em] sm:text-[42px]">Preguntas frecuentes</h1>
          <p className="max-w-xl text-[17px] leading-snug text-texto-suave">
            Cómo se cotiza, cuánto dura el precio, qué pasa con tus datos y cómo funcionan las garantías.
          </p>
        </header>

        <div className="relative overflow-hidden rounded-2xl bg-superficie">
          <Foto nombre="10-ayuda" sizes="(min-width: 768px) 768px, 100vw" decorativa className="aspect-[16/7] w-full object-cover object-[60%_62%]" />
        </div>

        <div className="relative">
          <label htmlFor="buscar-ayuda" className="sr-only">
            Buscar en las preguntas frecuentes
          </label>
          <IconoBuscar size={18} className="pointer-events-none absolute top-1/2 left-4 -translate-y-1/2 text-texto-suave" />
          <input
            id="buscar-ayuda"
            type="search"
            value={texto}
            onChange={(evento) => setTexto(evento.target.value)}
            placeholder="Busca por tema: garantía, domicilio, vigencia…"
            maxLength={80}
            autoComplete="off"
            className={`${claseCampo} min-h-12 pl-11`}
          />
        </div>

        <p role="status" className="sr-only">
          {estado.tipo === 'listo' ? (entradas.length === 1 ? '1 pregunta' : `${entradas.length} preguntas`) : ''}
        </p>

        {estado.tipo === 'cargando' && <Esqueleto filas={4} />}
        {estado.tipo === 'error' && <Aviso>{estado.mensaje}</Aviso>}
        {estado.tipo === 'listo' && entradas.length === 0 && (
          <Vacio titulo={`No encontramos nada sobre «${estado.buscado}»`}>
            Prueba con otra palabra o cotiza la referencia: si hace falta, un asesor te responde por correo.
          </Vacio>
        )}

        {agrupar(entradas).map((grupo) => (
          <section key={grupo.categoria} aria-labelledby={`grupo-${grupo.categoria}`} className="flex flex-col gap-2">
            <h2 id={`grupo-${grupo.categoria}`} className="text-xs font-semibold tracking-[0.06em] text-texto-suave uppercase">
              {grupo.categoria}
            </h2>
            <div className="flex flex-col rounded-2xl border border-linea">
              {grupo.entradas.map((entrada) => (
                <details key={entrada.id} className="group border-b border-linea last:border-b-0">
                  <summary className="flex min-h-14 cursor-pointer list-none items-center justify-between gap-4 px-5 py-3 text-[15px] font-semibold transition-colors duration-150 hover:bg-superficie/60 [&::-webkit-details-marker]:hidden">
                    {entrada.pregunta}
                    <IconoAbajo size={16} className="shrink-0 text-texto-suave transition-transform duration-200 group-open:rotate-180" />
                  </summary>
                  <p className="max-w-[68ch] px-5 pb-5 text-[15px] leading-relaxed text-texto-suave">{entrada.respuesta}</p>
                </details>
              ))}
            </div>
          </section>
        ))}

        <div className="flex flex-wrap items-center justify-between gap-4 rounded-2xl bg-superficie p-6">
          <p className="max-w-md text-[15px] leading-snug">
            <span className="font-semibold">¿Listo para cotizar?</span>{' '}
            <span className="text-texto-suave">Busca tu repuesto por vehículo o por referencia y recibe el precio en segundos.</span>
          </p>
          <a href="/" className={botonPrincipal}>
            Ir al catálogo
            <IconoFlecha size={16} />
          </a>
        </div>
      </div>
    </MarcoPublico>
  );
}
