import { useEffect, useId, useState, type FormEvent } from 'react';
import { Link, Redirect, useLocation } from 'wouter';
import { ErrorDeApi, ingresar, mensajeDe } from '../api';
import { IconoAtras, IconoOcultar, IconoVer } from '../componentes/iconos';
import { Aviso, botonPrincipal, claseCampoInterno } from '../interno/piezas';
import { INICIO_POR_ROL, useGuardarSesion, useSesion } from '../sesion';

/** Pone el tema oscuro mientras la pantalla está montada: es el de la aplicación interna. */
export function useTemaOscuro() {
  useEffect(() => {
    document.documentElement.dataset.tema = 'oscuro';
    return () => {
      delete document.documentElement.dataset.tema;
    };
  }, []);
}

export function Ingreso() {
  useTemaOscuro();
  const id = useId();
  const [, navegar] = useLocation();
  const sesion = useSesion();
  const guardarSesion = useGuardarSesion();

  const [usuario, setUsuario] = useState('');
  const [clave, setClave] = useState('');
  const [verClave, setVerClave] = useState(false);
  const [enviando, setEnviando] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [campos, setCampos] = useState<Record<string, string>>({});

  if (sesion.data) return <Redirect to={INICIO_POR_ROL[sesion.data.rol]} />;

  async function enviar(evento: FormEvent) {
    evento.preventDefault();
    setError(null);
    setCampos({});
    if (!usuario.trim() || !clave) {
      setCampos({
        ...(usuario.trim() ? {} : { usuario: 'Escribe tu usuario.' }),
        ...(clave ? {} : { clave: 'Escribe tu contraseña.' }),
      });
      return;
    }
    setEnviando(true);
    try {
      const quien = await ingresar(usuario, clave);
      guardarSesion(quien);
      navegar(INICIO_POR_ROL[quien.rol]);
    } catch (fallo) {
      if (fallo instanceof ErrorDeApi) setCampos(fallo.campos);
      setError(mensajeDe(fallo));
    } finally {
      setEnviando(false);
    }
  }

  return (
    <div className="flex min-h-dvh flex-col bg-fondo text-texto">
      <div className="contenedor flex min-h-14 items-center">
        <Link
          href="/"
          className="-ml-3 inline-flex min-h-10 items-center gap-2 rounded-full px-3 text-sm font-semibold text-texto-suave transition-colors duration-150 hover:text-texto"
        >
          <IconoAtras size={16} />
          Volver al catálogo
        </Link>
      </div>

      <main className="flex flex-1 items-center justify-center px-5 pb-20">
        <div className="entrada flex w-full max-w-[380px] flex-col gap-7">
          <div className="flex flex-col gap-2">
            <div className="flex items-center gap-2 text-[15px] font-semibold tracking-[-0.01em]">
              <span aria-hidden="true" className="size-2 rounded-full bg-senal" />
              Carsystem CONNECT
            </div>
            <h1 className="text-[32px] leading-[1.05] font-bold tracking-[-0.04em]">Ingresa a tu espacio</h1>
            <p className="text-[15px] leading-snug text-texto-suave">
              Asesores, gerencia y talleres con cuenta entran por aquí.
            </p>
          </div>

          <form onSubmit={enviar} noValidate className="flex flex-col gap-4">
            {error && <Aviso>{error}</Aviso>}

            <div className="flex flex-col gap-1.5">
              <label htmlFor={`${id}-usuario`} className="text-sm font-semibold">
                Usuario
              </label>
              <input
                id={`${id}-usuario`}
                value={usuario}
                onChange={(e) => setUsuario(e.target.value)}
                autoComplete="username"
                autoCapitalize="none"
                spellCheck={false}
                autoFocus
                aria-invalid={Boolean(campos.usuario)}
                className={claseCampoInterno}
              />
              {campos.usuario && <p className="text-[13px] font-medium text-senal-texto">{campos.usuario}</p>}
            </div>

            <div className="flex flex-col gap-1.5">
              <label htmlFor={`${id}-clave`} className="text-sm font-semibold">
                Contraseña
              </label>
              <div className="relative">
                <input
                  id={`${id}-clave`}
                  type={verClave ? 'text' : 'password'}
                  value={clave}
                  onChange={(e) => setClave(e.target.value)}
                  autoComplete="current-password"
                  aria-invalid={Boolean(campos.clave)}
                  className={`${claseCampoInterno} pr-12`}
                />
                <button
                  type="button"
                  onClick={() => setVerClave((v) => !v)}
                  aria-label={verClave ? 'Ocultar la contraseña' : 'Mostrar la contraseña'}
                  aria-pressed={verClave}
                  className="absolute top-0 right-0 flex size-11 cursor-pointer items-center justify-center rounded-campo text-texto-suave transition-colors duration-150 hover:text-texto"
                >
                  {verClave ? <IconoOcultar /> : <IconoVer />}
                </button>
              </div>
              {campos.clave && <p className="text-[13px] font-medium text-senal-texto">{campos.clave}</p>}
            </div>

            <button type="submit" disabled={enviando} className={`${botonPrincipal} mt-2 min-h-12 text-base`}>
              {enviando ? 'Verificando…' : 'Ingresar'}
            </button>
          </form>
        </div>
      </main>
    </div>
  );
}
