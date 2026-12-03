// Fichas del visor: las partes que se pueden señalar en cada repuesto, el interruptor de la ficha y la
// nota. Solo texto: va con la vitrina, y la geometría de cada modelo se descarga aparte.

import type { Ficha } from './tipos';

const ILUSTRATIVO = 'Modelo ilustrativo hecho con código: las medidas son aproximadas.';

const CORTE = (descripcion: string) => ({ nombre: 'Ver en corte', descripcion, etiqueta: 'En corte', icono: 'corte' as const });

export const FICHAS: Record<string, Ficha> = {
  'EL-401': {
    partes: [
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
    ],
    alternar: { nombre: 'Ver por dentro', descripcion: 'Levanta la tapa y muestra las seis celdas', etiqueta: 'Por dentro', icono: 'corte' },
    nota: `${ILUSTRATIVO} La polaridad y el tipo de borne cambian según el vehículo; un asesor lo confirma antes de la venta.`,
  },

  'EL-402': {
    partes: [
      { id: 'polea', nombre: 'Polea de 6 canales', detalle: 'La mueve la correa del motor. Sus seis canales coinciden con los de la correa poli-V.' },
      {
        id: 'carcasa',
        nombre: 'Carcasa de aluminio',
        detalle: 'Dos tapas de aluminio con ranuras de ventilación. Las orejas de montaje lo fijan al motor.',
      },
      { id: 'conector', nombre: 'Conector de 3 pines', detalle: 'Lleva al regulador de voltaje las señales del tablero y del computador del carro.' },
      { id: 'borne', nombre: 'Borne B+', detalle: 'Salida de corriente hacia la batería, protegida con un capuchón de caucho.' },
      {
        id: 'rotor',
        nombre: 'Rotor',
        detalle: 'Electroimán de garras que gira con la polea dentro del estator y crea el campo magnético.',
        interna: true,
      },
      {
        id: 'estator',
        nombre: 'Estator',
        detalle: 'Bobinas de cobre fijas donde se genera la corriente. Un puente de diodos la rectifica para cargar la batería.',
        interna: true,
      },
    ],
    alternar: { nombre: 'Ver por dentro', descripcion: 'Separa las tapas y muestra el rotor y el estator', etiqueta: 'Por dentro', icono: 'corte' },
    nota: `${ILUSTRATIVO} La posición del conector y de las orejas de montaje cambia según el motor.`,
  },

  'FI-601': {
    partes: [
      {
        id: 'papel',
        nombre: 'Papel filtrante',
        detalle: 'Papel plisado de alta retención. Los pliegues multiplican la superficie que atrapa el polvo.',
      },
      { id: 'marco', nombre: 'Marco de poliuretano', detalle: 'Sella contra la caja del filtro para que no entre aire sin filtrar.' },
      { id: 'malla', nombre: 'Malla de soporte', detalle: 'Del lado limpio, mantiene la forma de los pliegues con el paso del aire.' },
      {
        id: 'pliegues',
        nombre: 'Pliegues en zigzag',
        detalle: 'Vistos de lado forman un zigzag: el aire entra por una cara, atraviesa el papel y sale limpio por la otra.',
        interna: true,
      },
    ],
    alternar: CORTE('Corta el panel y muestra el zigzag de los pliegues'),
    nota: `${ILUSTRATIVO} La forma del panel corresponde a la caja del filtro de cada motor.`,
  },

  'FI-602': {
    partes: [
      { id: 'carcasa', nombre: 'Carcasa metálica', detalle: 'Cilindro de acero que resiste la presión del sistema de inyección.' },
      { id: 'entrada', nombre: 'Entrada', detalle: 'Llega la gasolina desde el tanque. Conexión rápida: encaja sin abrazaderas.' },
      { id: 'salida', nombre: 'Salida', detalle: 'Sale la gasolina filtrada hacia los inyectores. La flecha impresa marca el sentido del flujo.' },
      {
        id: 'papel',
        nombre: 'Papel filtrante',
        detalle: 'Papel plisado en estrella alrededor de un tubo central. Retiene partículas y óxido antes de los inyectores.',
        interna: true,
      },
    ],
    alternar: CORTE('Abre la carcasa y muestra el papel filtrante'),
    nota: `${ILUSTRATIVO} Se instala respetando la flecha de flujo.`,
  },

  'FR-101': {
    partes: [
      {
        id: 'friccion',
        nombre: 'Material de fricción',
        detalle: 'Compuesto semimetálico que roza contra el disco. Resiste bien el calor del frenado.',
      },
      { id: 'ranura', nombre: 'Ranura y chaflanes', detalle: 'Ayudan a evacuar el polvo y el calor y reducen el ruido al frenar.' },
      { id: 'placa', nombre: 'Placa de respaldo', detalle: 'Placa de acero que sostiene el material de fricción y se apoya en la mordaza.' },
      { id: 'lamina', nombre: 'Lámina antirruido', detalle: 'Capa que amortigua la vibración y evita los chillidos al frenar.' },
      {
        id: 'sensor',
        nombre: 'Sensor acústico',
        detalle: 'Lengüeta metálica: cuando la pastilla se gasta, roza el disco y chilla para avisar que hay que cambiarla.',
      },
    ],
    alternar: { nombre: 'Separar las capas', descripcion: 'Separa la lámina, la placa y el material de fricción', etiqueta: 'Separadas', icono: 'corte' },
    nota: `${ILUSTRATIVO} El juego trae las cuatro pastillas de un eje; se cambian siempre en pares.`,
  },

  'FR-102': {
    partes: [
      { id: 'pista', nombre: 'Pistas de frenado', detalle: 'Dos caras de hierro fundido donde aprietan las pastillas.' },
      { id: 'campana', nombre: 'Campana', detalle: 'Centra el disco en la manzana de la rueda.' },
      { id: 'agujeros', nombre: 'Agujeros de los pernos', detalle: 'Por aquí pasan los pernos de la rueda. El agujero central centra el disco.' },
      {
        id: 'aletas',
        nombre: 'Aletas de ventilación',
        detalle: 'Entre las dos pistas, el aire circula por las aletas y enfría el disco en frenadas largas.',
        interna: true,
      },
    ],
    alternar: CORTE('Corta una porción del disco y muestra las aletas'),
    nota: `${ILUSTRATIVO} Los discos se cambian en pares, uno por lado.`,
  },

  'MO-201': {
    partes: [
      {
        id: 'carcasa',
        nombre: 'Carcasa',
        detalle: 'Lata de acero pintada. Se instala a mano: tres cuartos de vuelta después de que el empaque toca el motor.',
      },
      { id: 'empaque', nombre: 'Empaque', detalle: 'Anillo de caucho que sella contra el motor. Se lubrica con aceite antes de instalar.' },
      { id: 'rosca', nombre: 'Rosca 3/4-16', detalle: 'Rosca central por la que sale el aceite limpio hacia el motor.' },
      { id: 'entradas', nombre: 'Orificios de entrada', detalle: 'Por aquí entra el aceite sucio que viene del motor.' },
      {
        id: 'papel',
        nombre: 'Papel filtrante',
        detalle: 'Papel plisado alrededor de un tubo central perforado. Retiene las partículas del aceite.',
        interna: true,
      },
      {
        id: 'valvula',
        nombre: 'Válvula antidrenaje',
        detalle: 'Membrana de caucho que evita que el filtro se vacíe con el motor apagado: al arrancar, el aceite llega de inmediato.',
        interna: true,
      },
    ],
    alternar: CORTE('Abre la carcasa y muestra el papel y la válvula'),
    nota: ILUSTRATIVO,
  },

  'MO-202': {
    partes: [
      { id: 'correa', nombre: 'Correa dentada', detalle: 'Sincroniza el cigüeñal con el árbol de levas. Sus dientes evitan que patine.' },
      { id: 'tensor', nombre: 'Tensor', detalle: 'Mantiene la correa con la tensión justa mediante una polea excéntrica.' },
      { id: 'guia', nombre: 'Polea guía', detalle: 'Desvía la correa para que abrace más dientes de los piñones.' },
      {
        id: 'pinones',
        nombre: 'Piñones del motor',
        detalle: 'El del cigüeñal mueve la correa y el del árbol de levas gira a la mitad de su velocidad. No vienen en el kit.',
        interna: true,
      },
    ],
    alternar: {
      nombre: 'Ver en el motor',
      descripcion: 'Monta la correa sobre los piñones del cigüeñal y del árbol de levas',
      etiqueta: 'En el motor',
      icono: 'motor',
    },
    nota: `${ILUSTRATIVO} Se cambia el kit completo: una correa nueva con un tensor gastado dura menos.`,
  },

  'RE-501': {
    partes: [
      { id: 'panal', nombre: 'Panal de aluminio', detalle: 'Tubos y aletas de aluminio: el aire que pasa entre las aletas enfría el refrigerante.' },
      { id: 'tanques', nombre: 'Tanques de plástico', detalle: 'Reparten el refrigerante por los tubos y lo recogen del otro lado.' },
      { id: 'entrada', nombre: 'Entrada', detalle: 'Llega el refrigerante caliente desde el motor por la manguera superior.' },
      { id: 'salida', nombre: 'Salida', detalle: 'El refrigerante ya frío vuelve al motor por la manguera inferior.' },
      {
        id: 'tubos',
        nombre: 'Dos filas de tubos',
        detalle: 'Dos filas de tubos planos dan más superficie de enfriamiento que una sola.',
        interna: true,
      },
    ],
    alternar: CORTE('Corta el panal y muestra las dos filas de tubos'),
    nota: `${ILUSTRATIVO} Aplica para transmisión mecánica: el de la automática trae un enfriador adicional.`,
  },

  'RE-502': {
    partes: [
      { id: 'valvula', nombre: 'Válvula', detalle: 'Disco que abre el paso del refrigerante hacia el radiador cuando el motor se calienta.' },
      { id: 'cera', nombre: 'Cápsula de cera', detalle: 'Contiene una cera que se expande a 89 °C y empuja la válvula para abrirla.' },
      { id: 'resorte', nombre: 'Resorte', detalle: 'Cierra la válvula de nuevo cuando el motor se enfría.' },
      { id: 'brida', nombre: 'Brida y puente', detalle: 'Asientan el termostato en su alojamiento del motor.' },
      { id: 'empaque', nombre: 'Empaque', detalle: 'Anillo de caucho que sella la brida para que no se fugue refrigerante.' },
      { id: 'purga', nombre: 'Válvula de purga', detalle: 'Orificio pequeño que deja salir el aire atrapado al llenar el sistema.' },
    ],
    alternar: { nombre: 'Calentar a 89 °C', descripcion: 'La cera se expande y la válvula se abre', etiqueta: 'Caliente', icono: 'calor' },
    nota: ILUSTRATIVO,
  },

  'SU-301': {
    partes: [
      { id: 'vastago', nombre: 'Vástago', detalle: 'Varilla cromada que entra y sale del cuerpo con el movimiento de la rueda.' },
      { id: 'cuerpo', nombre: 'Cuerpo', detalle: 'Tubo que contiene el aceite y el gas.' },
      { id: 'plato', nombre: 'Plato del resorte', detalle: 'Sostiene el espiral de la suspensión.' },
      { id: 'soporte', nombre: 'Soporte de la mangueta', detalle: 'Se atornilla a la mangueta de la rueda con dos pernos.' },
      {
        id: 'piston',
        nombre: 'Pistón y aceite',
        detalle: 'Al moverse dentro del aceite, el pistón frena las oscilaciones del resorte.',
        interna: true,
      },
      { id: 'gas', nombre: 'Cámara de gas', detalle: 'Gas a presión que evita que el aceite haga espuma.', interna: true },
    ],
    alternar: CORTE('Abre el cuerpo y muestra el pistón, el aceite y el gas'),
    nota: `${ILUSTRATIVO} Los amortiguadores se cambian en pares por eje; esta referencia sirve para ambos lados.`,
  },

  'SU-302': {
    partes: [
      { id: 'perno', nombre: 'Perno cónico', detalle: 'Encaja en la mangueta y la tuerca lo aprieta.' },
      { id: 'tuerca', nombre: 'Tuerca', detalle: 'Viene incluida con la rótula.' },
      { id: 'guardapolvo', nombre: 'Guardapolvo', detalle: 'Fuelle de caucho que protege la bola del agua y del polvo.' },
      { id: 'carcasa', nombre: 'Carcasa', detalle: 'Cuerpo de acero que se fija al brazo de control.' },
      {
        id: 'bola',
        nombre: 'Bola y asiento',
        detalle: 'La bola gira en su asiento engrasado y deja que la rueda suba y gire al mismo tiempo.',
        interna: true,
      },
    ],
    alternar: CORTE('Abre la carcasa y el guardapolvo y muestra la bola'),
    nota: ILUSTRATIVO,
  },
};

export function fichaDe(sku: string): Ficha | null {
  return FICHAS[sku] ?? null;
}
