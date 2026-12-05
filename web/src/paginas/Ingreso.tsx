import { useId, useState, type FormEvent } from 'react';
import { Link, Redirect, useLocation } from 'wouter';
import { ErrorDeApi, ingresar, mensajeDe } from '../api';
import { IconoAtras, IconoLuna, IconoOcultar, IconoSol, IconoVer } from '../componentes/iconos';
import { Foto } from '../componentes/Foto';
import { Marca } from '../componentes/Marca';
import { Aviso, botonGrande, botonIcono, botonPrincipal, claseCampoInterno } from '../componentes/ui';
import { useTema, useTitulo } from '../preferencias';
import { INICIO_POR_ROL, useGuardarSesion, useSesion } from '../sesion';

export function Ingreso() {
  const id = useId();
  const [, navegar] = useLocation();
  const sesion = useSesion();
  const guardarSesion = useGuardarSesion();
  const [tema, alternarTema] = useTema();
  useTitulo('Ingresar');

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
    <div className="grid min-h-dvh bg-lienzo text-texto lg:grid-cols-[minmax(0,1fr)_minmax(0,1.1fr)] lg:p-2">
      <div className="flex flex-col bg-panel px-6 lg:rounded-2xl lg:px-12 lg:border lg:border-linea">
        <div className="flex h-16 items-center justify-between">
          <Link
            href="/"
            className="-ml-3 inline-flex min-h-10 items-center pointer-coarse:min-h-11 gap-2 rounded-full px-3 text-sm font-semibold text-texto-suave transition-colors duration-150 hover:text-texto"
          >
            <IconoAtras size={16} />
            Catálogo
          </Link>
          <button
            type="button"
            onClick={alternarTema}
            aria-label={tema === 'claro' ? 'Cambiar a tema oscuro' : 'Cambiar a tema claro'}
            className={botonIcono}
          >
            {tema === 'claro' ? <IconoLuna size={18} /> : <IconoSol size={18} />}
          </button>
        </div>

        <main className="flex flex-1 items-center justify-center pb-24">
          <div className="flex w-full max-w-[360px] flex-col gap-8">
            <div className="flex flex-col gap-2.5">
              <Marca tamano={44} lema className="mb-6 text-[21px]" />
              <h1 className="text-[32px] leading-[1.02] font-bold tracking-[-0.04em]">Ingresa a tu espacio</h1>
              <p className="text-[15px] leading-snug text-texto-suave">Asesores, gerencia y talleres con cuenta entran por aquí.</p>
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
                  aria-required="true"
                  aria-invalid={Boolean(campos.usuario)}
                  aria-describedby={campos.usuario ? `${id}-usuario-error` : undefined}
                  className={claseCampoInterno}
                />
                {campos.usuario && (
                  <p id={`${id}-usuario-error`} className="text-[13px] font-medium text-senal-texto">
                    {campos.usuario}
                  </p>
                )}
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
                    aria-required="true"
                    aria-invalid={Boolean(campos.clave)}
                    aria-describedby={campos.clave ? `${id}-clave-error` : undefined}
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
                {campos.clave && (
                  <p id={`${id}-clave-error`} className="text-[13px] font-medium text-senal-texto">
                    {campos.clave}
                  </p>
                )}
              </div>

              <button type="submit" disabled={enviando} className={`${botonPrincipal} ${botonGrande} mt-2`}>
                {enviando ? 'Verificando…' : 'Ingresar'}
              </button>
            </form>
          </div>
        </main>
      </div>

      {/* La foto va siempre sobre tinta: el texto es claro en los dos temas. */}
      <aside className="relative hidden overflow-hidden bg-[#0b0b0f] text-white lg:ml-2 lg:flex lg:rounded-2xl">
        <Foto nombre="04-ingreso" sizes="(min-width: 1024px) 52vw, 100vw" className="absolute inset-0 size-full object-cover object-[50%_30%]" />
        <div aria-hidden="true" className="absolute inset-0 bg-[linear-gradient(0deg,rgb(11_11_15/0.92),rgb(11_11_15/0.7)_32%,rgb(11_11_15/0)_62%)]" />
        <div className="relative mt-auto flex flex-col gap-6 px-14 pt-14 pb-12">
          <p className="max-w-[560px] text-[clamp(2.75rem,4.6vw,4.5rem)] leading-[0.98] font-bold tracking-[-0.04em] text-balance">
            De cuatro horas a <span className="text-[#ff5b1f]">segundos.</span>
          </p>
          <p className="max-w-[520px] text-lg leading-snug text-white/80 text-pretty">
            Entre julio y septiembre de 2026, Carsystem tardó una mediana de 4 horas en dar un precio y perdió 52 de 96
            cotizaciones. Aquí se responde, se cierra con motivo y se mide.
          </p>
          <p className="text-[13px] text-white/70">
            Expediente Carsystem (COT-01). Caso educativo: la empresa y los registros son ficticios. Foto generada con IA.
          </p>
        </div>
      </aside>
    </div>
  );
}
