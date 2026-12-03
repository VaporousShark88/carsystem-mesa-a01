// Partes de la batería EL-401 que se pueden señalar en el visor. La lista del panel y el modelo
// usan los mismos identificadores.

export type Parte = 'positivo' | 'negativo' | 'indicador' | 'tapa' | 'asa' | 'carcasa' | 'celdas';

export interface InfoParte {
  id: Parte;
  nombre: string;
  detalle: string;
  /** Solo se ve con «Ver por dentro». */
  interna?: boolean;
}

export const PARTES: readonly InfoParte[] = [
  {
    id: 'positivo',
    nombre: 'Borne positivo (+)',
    detalle: 'Borne de plomo, el más grueso de los dos, con capuchón rojo. Al instalar la batería se conecta primero.',
  },
  {
    id: 'negativo',
    nombre: 'Borne negativo (−)',
    detalle: 'Va a la masa del chasis. Al retirar la batería se desconecta primero, para evitar chispas.',
  },
  {
    id: 'indicador',
    nombre: 'Indicador de carga',
    detalle: 'Verde: carga correcta. Oscuro: necesita carga. Transparente: hay que reemplazarla.',
  },
  {
    id: 'tapa',
    nombre: 'Tapa sellada',
    detalle: 'Libre de mantenimiento: no se le agrega agua. Un respiradero con filtro antichispa deja salir los gases.',
  },
  {
    id: 'asa',
    nombre: 'Asa de transporte',
    detalle: 'Plegable. Sirve para levantar la batería y ponerla en su bandeja sin tocar los bornes.',
  },
  {
    id: 'carcasa',
    nombre: 'Carcasa',
    detalle: 'Polipropileno resistente a golpes, vibración y ácido. La pestaña de la base es donde la sujeta el soporte del carro.',
  },
  {
    id: 'celdas',
    nombre: 'Seis celdas',
    detalle:
      'Seis celdas de unos 2 V en serie suman los 12 V. Cada una alterna placas positivas (marrón) y negativas (gris) con un separador entre ellas.',
    interna: true,
  },
];

export function infoParte(id: Parte): InfoParte {
  return PARTES.find((parte) => parte.id === id) ?? PARTES[0]!;
}
