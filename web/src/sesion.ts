import { useQuery, useQueryClient } from '@tanstack/react-query';
import type { Rol, UsuarioSesion } from '@shared/tipos';
import { obtenerSesion } from './api';

export const CLAVE_SESION = ['sesion'] as const;

/** La sesión actual. `undefined` mientras se consulta, `null` si nadie ha ingresado. */
export function useSesion() {
  return useQuery({ queryKey: CLAVE_SESION, queryFn: obtenerSesion, staleTime: 60_000, retry: false });
}

export function useGuardarSesion() {
  const cliente = useQueryClient();
  return (usuario: UsuarioSesion | null) => {
    cliente.setQueryData(CLAVE_SESION, usuario);
    if (!usuario) cliente.removeQueries({ predicate: (consulta) => consulta.queryKey[0] !== 'sesion' });
  };
}

/** A dónde entra cada rol después de iniciar sesión. */
export const INICIO_POR_ROL: Record<Rol, string> = {
  asesor: '/app/bandeja',
  gerencia: '/app/bandeja',
  cliente: '/app/mis-cotizaciones',
};

export const NOMBRE_ROL: Record<Rol, string> = {
  asesor: 'Asesor',
  gerencia: 'Gerencia',
  cliente: 'Cliente',
};
