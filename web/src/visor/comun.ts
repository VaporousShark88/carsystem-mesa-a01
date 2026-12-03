// Piezas comunes de los modelos 3D: recursos que se liberan solos, la interacción con las partes
// (resalte suave y margen de intención), avances animados y sólidos de revolución con corte.

import { useFrame, useThree, type ThreeEvent } from '@react-three/fiber';
import { useEffect, useMemo, useRef } from 'react';
import {
  DoubleSide,
  Group,
  InstancedMesh,
  LatheGeometry,
  MathUtils,
  Matrix4,
  Mesh,
  MeshPhysicalMaterial,
  MeshStandardMaterial,
  Shape,
  ShapeGeometry,
  Vector2,
  type BufferGeometry,
  type Material,
  type MeshPhysicalMaterialParameters,
  type MeshStandardMaterialParameters,
  type Object3D,
} from 'three';
import type { PropsModelo } from './tipos';

interface Desechable {
  dispose: () => void;
}

/** Junta todo lo que ocupa memoria de la GPU para liberarlo al cerrar la vitrina. */
export class Recursos {
  private lista: Desechable[] = [];

  constructor(readonly anisotropia: number) {}

  guardar<T extends Desechable>(recurso: T): T {
    this.lista.push(recurso);
    return recurso;
  }

  /** Material que reacciona al resalte y a la luz del entorno, con todo y su capa de barniz. */
  fisico(parametros: MeshPhysicalMaterialParameters): MeshPhysicalMaterial {
    return this.guardar(new MeshPhysicalMaterial(parametros));
  }

  estandar(parametros: MeshStandardMaterialParameters): MeshStandardMaterial {
    return this.guardar(new MeshStandardMaterial(parametros));
  }

  metal(color: string, rugosidad = 0.35, extra: MeshStandardMaterialParameters = {}): MeshStandardMaterial {
    return this.estandar({ color, metalness: 1, roughness: rugosidad, ...extra });
  }

  plastico(color: string, rugosidad = 0.5, extra: MeshPhysicalMaterialParameters = {}): MeshPhysicalMaterial {
    return this.fisico({ color, roughness: rugosidad, clearcoat: 0.2, clearcoatRoughness: 0.5, ...extra });
  }

  caucho(color = '#17181a', extra: MeshStandardMaterialParameters = {}): MeshStandardMaterial {
    return this.estandar({ color, roughness: 0.82, ...extra });
  }

  /** Pintura horneada con brillo, como la de una lata de filtro o el cuerpo de un amortiguador. */
  pintura(color: string, brillo = 0.7, extra: MeshPhysicalMaterialParameters = {}): MeshPhysicalMaterial {
    return this.fisico({ color, roughness: 0.42, metalness: 0.15, clearcoat: brillo, clearcoatRoughness: 0.14, ...extra });
  }

  liberar(): void {
    for (const recurso of this.lista) recurso.dispose();
    this.lista = [];
  }
}

/** Crea los recursos del modelo una sola vez y los libera al desmontarlo. */
export function useRecursos<T>(crear: (recursos: Recursos) => T): T {
  const gl = useThree((estado) => estado.gl);
  const { recursos, valor } = useMemo(() => {
    const recursos = new Recursos(Math.min(8, gl.capabilities.getMaxAnisotropy()));
    return { recursos, valor: crear(recursos) };
    // Se crea una vez por lienzo: `crear` es una función fija de cada modelo.
  }, [gl]);
  useEffect(() => () => recursos.liberar(), [recursos]);
  return valor;
}

/**
 * Resalte de la parte bajo el puntero: la pieza se ilumina sin cambiar de color (su color se
 * multiplica y suma un brillo blanco mínimo, para que también se note en el negro). Entra rápido y
 * sale despacio. La parte elegida no se tiñe; la señalan el encuadre, la lista y el rótulo.
 */
const RESALTE = { multiplicar: 0.9, brillo: 0.018, entrada: 16, salida: 8 } as const;

/**
 * Margen para que el resalte no parpadee en el borde entre dos piezas: entrar desde el vacío es
 * inmediato, pasar a otra pieza exige quedarse un instante sobre ella y salir espera un poco más.
 */
const ESPERA = { cambio: 90, salida: 160 } as const;

/**
 * Interacción con las partes de un modelo. Recibe, por parte, los materiales que se iluminan al
 * señalarla (cada material debe pertenecer a una sola parte) y devuelve los eventos para su grupo.
 */
export function useInteraccion<P extends string>(props: PropsModelo, partes: Record<P, MeshStandardMaterial[]>) {
  const { resaltada, onResaltar, onSeleccionar } = props;
  const invalidate = useThree((estado) => estado.invalidate);

  const lista = useMemo(
    () =>
      (Object.entries(partes) as [P, MeshStandardMaterial[]][]).map(([parte, materiales]) => ({
        parte,
        materiales: materiales.map((material) => {
          material.emissive.set('#ffffff');
          material.emissiveIntensity = 0;
          return { material, base: material.color.clone() };
        }),
      })),
    [partes],
  );
  const brillo = useRef(new Map<string, number>());

  useEffect(() => invalidate(), [resaltada, invalidate]);

  // El resalte es un cambio de luz, no un movimiento: se desvanece también con movimiento reducido.
  useFrame((_, delta) => {
    const paso = Math.min(delta, 1 / 30);
    let sigue = false;
    for (const { parte, materiales } of lista) {
      const actual = brillo.current.get(parte) ?? 0;
      const meta = parte === resaltada ? 1 : 0;
      if (actual === meta) continue;
      let siguiente = MathUtils.damp(actual, meta, meta > actual ? RESALTE.entrada : RESALTE.salida, paso);
      if (Math.abs(siguiente - meta) < 0.003) siguiente = meta;
      else sigue = true;
      brillo.current.set(parte, siguiente);
      for (const { material, base } of materiales) {
        material.color.copy(base).multiplyScalar(1 + RESALTE.multiplicar * siguiente);
        material.emissiveIntensity = RESALTE.brillo * siguiente;
      }
    }
    if (sigue) invalidate();
  });

  // Intención del puntero. «puesta» es la última parte que confirmó el modelo: al salir del modelo,
  // si mientras tanto la lista del panel señaló otra, el temporizador no la apaga.
  const intencion = useRef<{ parte: string | null; puesta: string | null; temporizador?: number }>({ parte: null, puesta: null });
  const ultima = useRef(resaltada);
  useEffect(() => {
    ultima.current = resaltada;
  }, [resaltada]);
  useEffect(() => () => window.clearTimeout(intencion.current.temporizador), []);

  function proponer(parte: string | null) {
    const estado = intencion.current;
    if (parte === estado.parte) return;
    estado.parte = parte;
    window.clearTimeout(estado.temporizador);
    const confirmar = () => {
      estado.puesta = estado.parte;
      onResaltar(estado.parte);
    };
    if (parte !== null && ultima.current === null) {
      confirmar();
      return;
    }
    estado.temporizador = window.setTimeout(
      () => {
        if (estado.parte !== null || ultima.current === estado.puesta) confirmar();
      },
      parte === null ? ESPERA.salida : ESPERA.cambio,
    );
  }

  return (parte: P) => ({
    onPointerOver: (evento: ThreeEvent<PointerEvent>) => {
      evento.stopPropagation();
      proponer(parte);
    },
    onPointerOut: (evento: ThreeEvent<PointerEvent>) => {
      evento.stopPropagation();
      proponer(null);
    },
    onClick: (evento: ThreeEvent<MouseEvent>) => {
      evento.stopPropagation();
      // Un arrastre para girar no cuenta como clic.
      if (evento.delta < 6) onSeleccionar(parte);
    },
  });
}

/**
 * Valor que viaja hacia `meta` con una curva de salida suave y pide cuadros solo mientras se mueve.
 * Con movimiento reducido salta al final. El modelo lo lee en su propio `useFrame`.
 */
export function useAvance(meta: number, rapidez: number, reducido: boolean) {
  const valor = useRef(meta);
  const invalidate = useThree((estado) => estado.invalidate);
  useEffect(() => invalidate(), [meta, invalidate]);
  useFrame((_, delta) => {
    if (valor.current === meta) return;
    if (reducido) {
      valor.current = meta;
      return;
    }
    let siguiente = MathUtils.damp(valor.current, meta, rapidez, Math.min(delta, 1 / 30));
    if (Math.abs(siguiente - meta) < 0.0008) siguiente = meta;
    else invalidate();
    valor.current = siguiente;
  });
  return valor;
}

const sinRayo: Object3D['raycast'] = () => undefined;

/** Activa o apaga la detección del puntero en un grupo (por ejemplo, una carcasa vuelta transparente). */
export function rayos(objeto: Object3D | null, activos: boolean): void {
  objeto?.traverse((hijo) => {
    if (hijo instanceof Mesh) hijo.raycast = activos ? Mesh.prototype.raycast : sinRayo;
  });
}

/**
 * Perfil para un sólido de revolución: pares [radio, altura]. Cada punto es una arista viva (se
 * duplica para que la luz marque el borde) salvo los marcados con un tercer valor, que se suavizan.
 * El perfil se recorre en sentido antihorario (radio a la derecha, altura arriba) y se cierra solo.
 */
export type PuntoPerfil = [number, number] | [number, number, 1];

function puntosLathe(perfil: readonly PuntoPerfil[]): Vector2[] {
  const salida: Vector2[] = [];
  const cerrado = [...perfil, perfil[0]!];
  cerrado.forEach((punto, indice) => {
    const vector = new Vector2(punto[0], punto[1]);
    const suave = punto.length === 3;
    const extremo = indice === 0 || indice === cerrado.length - 1;
    salida.push(vector);
    if (!suave && !extremo) salida.push(vector.clone());
  });
  return salida;
}

/** Ángulo de un punto alrededor del eje vertical, con la misma convención de `LatheGeometry`. */
export function anguloDe(x: number, z: number): number {
  return Math.atan2(x, z);
}

/** ¿Cae el ángulo dentro de la cuña abierta? */
export function enCuna(angulo: number, centro: number, abertura: number): boolean {
  if (abertura <= 0) return false;
  const diferencia = Math.atan2(Math.sin(angulo - centro), Math.cos(angulo - centro));
  return Math.abs(diferencia) < abertura / 2;
}

/** Centro de la cuña que se quita por defecto: hacia la cámara de la vista inicial. */
export const CENTRO_CORTE = Math.PI / 4;

/**
 * Sólido de revolución al que se le puede quitar una cuña para verlo por dentro. Las caras del corte
 * se rellenan con la forma del perfil, así la pieza se ve maciza y no como una cáscara.
 *
 * La coordenada u de la textura es el ángulo real dividido entre 2π (u = 0 mira hacia +z): una
 * etiqueta no se estira al cortar y su textura debe repetirse en horizontal. La costura queda al
 * lado opuesto del corte, lejos de la cámara.
 */
export class Revolucion extends Group {
  private readonly puntos: Vector2[];
  private readonly segmentos: number;
  private readonly centro: number;
  private readonly malla: Mesh;
  private readonly tapas: [Mesh, Mesh];
  private abertura = -1;

  constructor(perfil: readonly PuntoPerfil[], material: Material, opciones: { segmentos?: number; materialCorte?: Material; centro?: number } = {}) {
    super();
    this.puntos = puntosLathe(perfil);
    this.segmentos = opciones.segmentos ?? 96;
    this.centro = opciones.centro ?? CENTRO_CORTE;
    this.malla = new Mesh(undefined, material);
    const tapa = new ShapeGeometry(new Shape(perfil.map(([radio, altura]) => new Vector2(radio, altura))));
    const corte = opciones.materialCorte ?? material;
    this.tapas = [new Mesh(tapa, corte), new Mesh(tapa, corte)];
    // La segunda cara se refleja para que mire hacia afuera del corte, no hacia el interior.
    this.tapas[1].scale.z = -1;
    this.add(this.malla, ...this.tapas);
    this.abrir(0);
  }

  get material(): Material {
    return this.malla.material as Material;
  }

  /** Quita una cuña de `angulo` radianes centrada en `centro`. */
  abrir(angulo: number): void {
    if (Math.abs(angulo - this.abertura) < 2e-3) return;
    this.abertura = angulo;
    const entero = angulo <= 2e-3;
    const inicio = entero ? this.centro + Math.PI : this.centro + angulo / 2;
    const largo = entero ? Math.PI * 2 : Math.PI * 2 - angulo;
    const geometria = new LatheGeometry(this.puntos, Math.max(12, Math.round((this.segmentos * largo) / (Math.PI * 2))), inicio, largo);
    const uv = geometria.getAttribute('uv');
    for (let i = 0; i < uv.count; i++) uv.setX(i, (inicio + uv.getX(i) * largo) / (Math.PI * 2));
    this.malla.geometry.dispose();
    this.malla.geometry = geometria;
    this.tapas[0].rotation.y = inicio - Math.PI / 2;
    this.tapas[1].rotation.y = inicio + largo - Math.PI / 2;
    for (const cara of this.tapas) cara.visible = !entero;
  }

  dispose(): void {
    this.malla.geometry.dispose();
    this.tapas[0].geometry.dispose();
  }
}

/** Material de las caras del corte: el mismo tono, visto por los dos lados. */
export function caraDeCorte(recursos: Recursos, color: string, rugosidad = 0.6): MeshStandardMaterial {
  return recursos.estandar({ color, roughness: rugosidad, side: DoubleSide });
}

/**
 * Piezas iguales repartidas alrededor del eje (pliegues, aletas, dientes) en una sola llamada de
 * dibujo. Las que caen dentro de la cuña abierta se esconden.
 */
export class AnilloDePiezas extends InstancedMesh {
  private readonly bases: Matrix4[];
  private readonly angulos: number[];
  private abertura = 0;
  private static readonly vacia = new Matrix4().makeScale(0, 0, 0);

  constructor(geometria: BufferGeometry, material: Material, piezas: { matriz: Matrix4; angulo: number }[], private readonly centro = CENTRO_CORTE) {
    super(geometria, material, piezas.length);
    this.bases = piezas.map((pieza) => pieza.matriz);
    this.angulos = piezas.map((pieza) => pieza.angulo);
    this.bases.forEach((matriz, indice) => this.setMatrixAt(indice, matriz));
    this.instanceMatrix.needsUpdate = true;
    this.computeBoundingSphere();
  }

  abrir(angulo: number): void {
    if (Math.abs(angulo - this.abertura) < 1e-4) return;
    this.abertura = angulo;
    this.bases.forEach((matriz, indice) => {
      this.setMatrixAt(indice, enCuna(this.angulos[indice]!, this.centro, angulo) ? AnilloDePiezas.vacia : matriz);
    });
    this.instanceMatrix.needsUpdate = true;
  }
}
