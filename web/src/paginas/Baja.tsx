import { useEffect, useState } from 'react';
import { Link, useParams } from 'wouter';
import type { EstadoBaja } from '@shared/tipos';
import { confirmarBaja, consultarBaja, mensajeDe } from '../api';
import { IconoCheck } from '../componentes/iconos';
import { MarcoPublico } from '../componentes/MarcoPublico';
import { Aviso, botonGrande, botonPrincipal, botonSecundario } from '../componentes/ui';
import { useTitulo } from '../preferencias';

type Estado = { tipo: 'cargando' } | { tipo: 'error'; mensaje: string } | { tipo: 'listo'; baja: EstadoBaja };

/** Baja del seguimiento. Abrir el enlace no cambia nada: la baja ocurre al confirmar. */
export function Baja() {
  const { token = '' } = useParams<{ token: string }>();
  const [estado, setEstado] = useState<Estado>({ tipo: 'cargando' });
  const [enviando, setEnviando] = useState(false);
  const [fallo, setFallo] = useState<string | null>(null);
  useTitulo('Baja del seguimiento');

  useEffect(() => {
    let vigente = true;
    consultarBaja(token)
      .then((baja) => vigente && setEstado({ tipo: 'listo', baja }))
      .catch((error: unknown) => vigente && setEstado({ tipo: 'error', mensaje: mensajeDe(error) }));
    return () => {
      vigente = false;
    };
  }, [token]);

  async function confirmar() {
    setEnviando(true);
    setFallo(null);
    try {
      setEstado({ tipo: 'listo', baja: await confirmarBaja(token) });
    } catch (error) {
      setFallo(mensajeDe(error));
    } finally {
      setEnviando(false);
    }
  }

  return (
    <MarcoPublico>
      <div className="entrada mx-auto flex w-full max-w-[560px] flex-1 flex-col justify-center gap-6">
        {estado.tipo === 'cargando' && (
          <div role="status" aria-label="Cargando" className="flex animate-pulse flex-col gap-3 motion-reduce:animate-none">
            <div className="h-9 w-4/5 rounded-full bg-superficie" />
            <div className="h-4 w-full rounded-full bg-superficie" />
            <div className="h-4 w-2/3 rounded-full bg-superficie" />
          </div>
        )}

        {estado.tipo === 'error' && (
          <>
            <h1 className="text-[32px] leading-[1.05] font-bold tracking-[-0.04em] text-balance">No pudimos abrir este enlace.</h1>
            <p className="text-[15px] leading-snug text-texto-suave">
              {estado.mensaje} Usa el enlace «date de baja aquí» del último correo que te enviamos.
            </p>
            <Link href="/" className={`${botonSecundario} self-start`}>
              Ir al catálogo
            </Link>
          </>
        )}

        {estado.tipo === 'listo' && !estado.baja.deBaja && (
          <>
            <div className="flex flex-col gap-3">
              <h1 className="text-[32px] leading-[1.05] font-bold tracking-[-0.04em] text-balance">
                ¿Dejamos de escribirte sobre tus cotizaciones?
              </h1>
              <p className="text-[15px] leading-snug text-texto-suave text-pretty">
                Al confirmar, <strong className="font-semibold text-texto">{estado.baja.correo}</strong> no recibe más
                recordatorios, ofertas ni encuestas. La respuesta a una cotización nueva sí te llega: esa la pides tú.
              </p>
            </div>
            {fallo && <Aviso>{fallo}</Aviso>}
            <div className="flex flex-wrap gap-2">
              <button type="button" onClick={confirmar} disabled={enviando} className={`${botonPrincipal} ${botonGrande}`}>
                {enviando ? 'Guardando…' : 'Confirmar la baja'}
              </button>
              <Link href="/" className={`${botonSecundario} ${botonGrande}`}>
                Seguir recibiéndolos
              </Link>
            </div>
          </>
        )}

        {estado.tipo === 'listo' && estado.baja.deBaja && (
          <div role="status" className="aparecer flex flex-col gap-3">
            <span className="flex size-10 items-center justify-center rounded-full bg-disponible-fondo text-disponible-texto">
              <IconoCheck size={20} />
            </span>
            <h1 className="text-[32px] leading-[1.05] font-bold tracking-[-0.04em] text-balance">Listo, no te escribimos más.</h1>
            <p className="text-[15px] leading-snug text-texto-suave text-pretty">
              Dimos de baja a {estado.baja.correo} del seguimiento. Si vuelves a cotizar, decides de nuevo si quieres
              recibirlo.
            </p>
            <Link href="/" className={`${botonSecundario} mt-2 self-start`}>
              Ir al catálogo
            </Link>
          </div>
        )}
      </div>
    </MarcoPublico>
  );
}
