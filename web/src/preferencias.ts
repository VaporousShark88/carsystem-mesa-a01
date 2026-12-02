import { useCallback, useEffect, useState } from 'react';

// Preferencias que se recuerdan en este navegador: el tema y si el menú está colapsado.

export type Tema = 'claro' | 'oscuro';

function leer(clave: string): string | null {
  try {
    return localStorage.getItem(clave);
  } catch {
    return null;
  }
}

function guardar(clave: string, valor: string): void {
  try {
    localStorage.setItem(clave, valor);
  } catch {
    // Navegación privada o almacenamiento bloqueado: la preferencia dura lo que dure la página.
  }
}

const CLAVE_TEMA = 'carsystem-tema';
const CLAVE_MENU = 'carsystem-menu';

function aplicarTema(tema: Tema): void {
  if (tema === 'oscuro') document.documentElement.dataset.tema = 'oscuro';
  else delete document.documentElement.dataset.tema;
}

/** Tema claro por defecto; el oscuro es una elección que se recuerda. */
export function useTema(): [Tema, () => void] {
  const [tema, setTema] = useState<Tema>(() => (leer(CLAVE_TEMA) === 'oscuro' ? 'oscuro' : 'claro'));

  useEffect(() => {
    aplicarTema(tema);
  }, [tema]);

  const alternar = useCallback(() => {
    setTema((actual) => {
      const nuevo = actual === 'claro' ? 'oscuro' : 'claro';
      guardar(CLAVE_TEMA, nuevo);
      return nuevo;
    });
  }, []);

  return [tema, alternar];
}

export function useMenuColapsado(): [boolean, () => void] {
  const [colapsado, setColapsado] = useState(() => leer(CLAVE_MENU) === 'colapsado');

  const alternar = useCallback(() => {
    setColapsado((actual) => {
      guardar(CLAVE_MENU, actual ? 'abierto' : 'colapsado');
      return !actual;
    });
  }, []);

  return [colapsado, alternar];
}

/** true en pantallas anchas, donde el menú lateral está siempre a la vista. */
export function useEsEscritorio(): boolean {
  const [es, setEs] = useState(() => window.matchMedia('(min-width: 1024px)').matches);

  useEffect(() => {
    const consulta = window.matchMedia('(min-width: 1024px)');
    const alCambiar = () => setEs(consulta.matches);
    consulta.addEventListener('change', alCambiar);
    return () => consulta.removeEventListener('change', alCambiar);
  }, []);

  return es;
}

/** Cada pantalla pone su propio título en la pestaña del navegador. */
export function useTitulo(titulo: string): void {
  useEffect(() => {
    document.title = `${titulo} · Carsystem CONNECT`;
  }, [titulo]);
}
