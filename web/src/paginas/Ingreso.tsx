import { useId, useState, type FormEvent } from 'react';
import { Link, Redirect, useLocation } from 'wouter';
import { ErrorDeApi, ingresar, mensajeDe } from '../api';
import { IconoAtras, IconoLuna, IconoOcultar, IconoSol, IconoVer } from '../componentes/iconos';
import { Aviso, botonIcono, botonPrincipal, claseCampoInterno } from '../interno/piezas';
import { useTema } from '../preferencias';
import { INICIO_POR_ROL, useGuardarSesion, useSesion } from '../sesion';

// Cifras del expediente (COT-01, julio a septiembre de 2026): la razón de ser del producto.
const CIFRAS = [
  { valor: '4 h', texto: 'tardaba en llegar el precio (mediana)' },
  { valor: '52 de 96', texto: 'cotizaciones se perdieron' },
  { valor: '5 de 52', texto: 'pérdidas sin motivo registrado' },
];

export function Ingreso() {
  const id = useId();
  const [, navegar] = useLocation();
  const sesion = useSesion();
  const guardarSesion = useGuardarSesion();
  const [tema, alternarTema] = useTema();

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
      <div className="flex flex-col bg-panel px-6 lg:rounded-2xl lg:px-12 lg:shadow-panel">
        <div className="flex h-16 items-center justify-between">
          <Link
            href="/"
            className="-ml-3 inline-flex min-h-10 items-center gap-2 rounded-full px-3 text-sm font-semibold text-texto-suave transition-colors duration-150 hover:text-texto"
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
          <div className="entrada flex w-full max-w-[360px] flex-col gap-8">
            <div className="flex flex-col gap-2.5">
              <div className="flex items-center gap-2 text-sm font-semibold">
                <span aria-hidden="true" className="size-2 rounded-full bg-senal" />
                Carsystem CONNECT
              </div>
              <h1 className="text-[36px] leading-[1.02] font-bold tracking-[-0.045em]">Ingresa a tu espacio</h1>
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

      <aside className="hidden flex-col justify-between gap-12 px-14 py-14 lg:flex">
        <p className="font-mono text-xs font-medium tracking-[0.08em] text-texto-suave uppercase">Por qué existe esta aplicación</p>
        <div className="entrada entrada-2 flex flex-col gap-10">
          <p className="max-w-[560px] text-[clamp(2.75rem,4.6vw,4.5rem)] leading-[0.98] font-bold tracking-[-0.05em] text-balance">
            De cuatro horas a <span className="text-senal">segundos.</span>
          </p>
          <dl className="m-0 grid max-w-[640px] grid-cols-3 gap-8 border-t border-linea-fuerte pt-8">
            {CIFRAS.map((cifra) => (
              <div key={cifra.valor} className="flex flex-col gap-1.5">
                <dt className="order-2 text-sm leading-snug text-texto-suave">{cifra.texto}</dt>
                <dd className="order-1 m-0 text-[28px] leading-none font-bold tracking-[-0.035em] tabular-nums">{cifra.valor}</dd>
              </div>
            ))}
          </dl>
        </div>
        <p className="text-[13px] text-texto-suave">Expediente Carsystem, julio a septiembre de 2026. Caso educativo: empresa y registros ficticios.</p>
      </aside>
    </div>
  );
}
