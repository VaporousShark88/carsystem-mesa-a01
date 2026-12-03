// Kit de distribución MO-202: correa dentada, tensor y polea guía. Apagado, el kit se ve como sale de
// la caja: la correa en un lazo y las poleas delante. «Ver en el motor» lleva la correa a su recorrido
// real sobre los piñones del cigüeñal y del árbol de levas, que aparecen con un fundido, y el sistema
// gira despacio. Una unidad de la escena son unos 140 mm. Es un modelo ilustrativo.

import { useFrame, useThree } from '@react-three/fiber';
import { useEffect, useRef } from 'react';
import {
  BufferAttribute,
  BufferGeometry,
  CircleGeometry,
  CylinderGeometry,
  ExtrudeGeometry,
  InstancedMesh,
  LatheGeometry,
  MathUtils,
  Matrix4,
  Path,
  Shape,
  Vector2,
  Vector3,
  type Group,
  type Material,
  type Mesh,
} from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { rayos, useAvance, useInteraccion, useRecursos, type PuntoPerfil, type Recursos } from '../comun';
import { conFuentes, crearRuido, letra, lienzo, repetir, SANS, texturaDeColor } from '../texturas';
import type { DefinicionModelo, PropsModelo } from '../tipos';
import { puntoEn, trazar, type Circulo, type PuntoCorrea, type Trayectoria } from './distribucionTrayectoria';

const BANDA = { grueso: 0.034, ancho: 0.2, diente: 0.026 } as const;
const DIENTES = { ciguenal: 18, levas: 36 } as const;
/** Poleas lisas: radio sobre la línea de paso; la polea física es medio grueso de banda más chica. */
const GUIA = { x: 0.38, y: 1.2, radio: 0.19 } as const;
const TENSOR = { x: -0.4, y: 1.5, radio: 0.21 } as const;
const CIGUENAL = { x: 0, y: 0.4 } as const;
const LEVAS = { x: 0, y: 2.05 } as const;
/** Centro del lazo suelto, con la correa casi tocando el piso. */
const LAZO = { x: 0, y: 0.83 } as const;
/** Fuera del motor, las poleas esperan delante de la correa (z) sobre su mismo sitio. */
const ADELANTE = 0.36;
/** Negativa: el motor gira en el sentido de las agujas del reloj visto desde la distribución. */
const VELOCIDAD = -0.22;
const MUESTRAS = 400;

/** El paso de la correa debe dar un número entero de dientes y coincidir con el de los piñones. */
function recorrido() {
  let paso = 0.06;
  let trayectoria: Trayectoria | null = null;
  let dientes = 0;
  let radios = { ciguenal: 0, levas: 0 };
  for (let vuelta = 0; vuelta < 8; vuelta++) {
    radios = { ciguenal: (DIENTES.ciguenal * paso) / (Math.PI * 2), levas: (DIENTES.levas * paso) / (Math.PI * 2) };
    const circulos: Circulo[] = [
      { ...CIGUENAL, radio: radios.ciguenal, signo: 1 },
      { ...GUIA, signo: -1 },
      { ...LEVAS, radio: radios.levas, signo: 1 },
      { ...TENSOR, signo: -1 },
    ];
    trayectoria = trazar(circulos);
    dientes = Math.round(trayectoria.largo / 0.06);
    paso = trayectoria.largo / dientes;
  }
  return { trayectoria: trayectoria!, paso, dientes, radios };
}

/** Perfil de torno con aristas vivas (puntos duplicados) salvo los marcados como suaves. */
function torno(perfil: PuntoPerfil[], segmentos = 72): LatheGeometry {
  const puntos: Vector2[] = [];
  [...perfil, perfil[0]!].forEach((punto, indice, todos) => {
    puntos.push(new Vector2(punto[0], punto[1]));
    if (punto.length === 2 && indice > 0 && indice < todos.length - 1) puntos.push(new Vector2(punto[0], punto[1]));
  });
  const geometria = new LatheGeometry(puntos, segmentos);
  // El torno gira sobre y; las poleas giran sobre z, perpendiculares a la correa.
  geometria.rotateX(Math.PI / 2);
  return geometria;
}

/** Anillo plano con agujeros, de grosor `grueso`, centrado en z. */
function disco(exterior: number, interior: number, grueso: number, agujeros: { radio: number; distancia: number; cantidad: number } | null) {
  const forma = new Shape();
  forma.absarc(0, 0, exterior, 0, Math.PI * 2, false);
  const centro = new Path();
  centro.absarc(0, 0, interior, 0, Math.PI * 2, true);
  forma.holes.push(centro);
  if (agujeros) {
    for (let k = 0; k < agujeros.cantidad; k++) {
      const angulo = (k / agujeros.cantidad) * Math.PI * 2;
      const hueco = new Path();
      hueco.absarc(agujeros.distancia * Math.cos(angulo), agujeros.distancia * Math.sin(angulo), agujeros.radio, 0, Math.PI * 2, true);
      forma.holes.push(hueco);
    }
  }
  const geometria = new ExtrudeGeometry(forma, { depth: grueso, bevelEnabled: true, bevelThickness: 0.004, bevelSize: 0.004, bevelSegments: 1, curveSegments: 48 });
  geometria.translate(0, 0, -grueso / 2);
  return geometria;
}

/** Piñón dentado: los canales calzan los dientes de la correa; el canal 0 queda en +x. */
function pinon(dientes: number, radioPaso: number, agujeros: { radio: number; distancia: number; cantidad: number } | null, eje: number) {
  const punta = radioPaso - BANDA.grueso / 2;
  const fondo = punta - BANDA.diente - 0.006;
  const periodo = (Math.PI * 2) / dientes;
  const paso = radioPaso * periodo;
  const canalPunta = (0.62 * paso) / punta;
  const canalFondo = (0.4 * paso) / fondo;
  const forma = new Shape();
  for (let j = 0; j < dientes; j++) {
    const centro = j * periodo;
    const puntos: [number, number][] = [
      [punta, centro - canalPunta / 2],
      [fondo, centro - canalFondo / 2],
      [fondo, centro + canalFondo / 2],
      [punta, centro + canalPunta / 2],
      [punta, centro + periodo / 2],
    ];
    puntos.forEach(([radio, angulo], indice) => {
      const x = radio * Math.cos(angulo);
      const y = radio * Math.sin(angulo);
      if (j === 0 && indice === 0) forma.moveTo(x, y);
      else forma.lineTo(x, y);
    });
  }
  forma.closePath();
  const centro = new Path();
  centro.absarc(0, 0, eje, 0, Math.PI * 2, true);
  forma.holes.push(centro);
  if (agujeros) {
    for (let k = 0; k < agujeros.cantidad; k++) {
      const angulo = ((k + 0.5) / agujeros.cantidad) * Math.PI * 2;
      const hueco = new Path();
      hueco.absarc(agujeros.distancia * Math.cos(angulo), agujeros.distancia * Math.sin(angulo), agujeros.radio, 0, Math.PI * 2, true);
      forma.holes.push(hueco);
    }
  }
  const grueso = BANDA.ancho + 0.04;
  const geometria = new ExtrudeGeometry(forma, { depth: grueso, bevelEnabled: true, bevelThickness: 0.006, bevelSize: 0.004, bevelSegments: 1, curveSegments: 40 });
  geometria.translate(0, 0, -grueso / 2);
  return geometria;
}

/** Diente de la correa: trapecio que sale de la cara interna (y local hacia adentro) y cruza todo el ancho. */
function diente(paso: number) {
  const forma = new Shape();
  forma.moveTo(-0.42 * paso, -0.004);
  forma.lineTo(0.42 * paso, -0.004);
  forma.lineTo(0.27 * paso, BANDA.diente);
  forma.lineTo(-0.27 * paso, BANDA.diente);
  forma.closePath();
  const geometria = new ExtrudeGeometry(forma, { depth: BANDA.ancho, bevelEnabled: false });
  geometria.translate(0, 0, -BANDA.ancho / 2);
  return geometria;
}

/**
 * Cinta de la correa: por muestra, ocho vértices (lomo, cara interna y los dos cantos) para que cada
 * cara tenga su propia normal. La última muestra repite la primera con u = 1 para que el texto no
 * tenga costura. Grupo 0: el lomo impreso; grupo 1: el resto.
 */
function crearCinta(): BufferGeometry {
  const geometria = new BufferGeometry();
  const total = (MUESTRAS + 1) * 8;
  geometria.setAttribute('position', new BufferAttribute(new Float32Array(total * 3), 3));
  geometria.setAttribute('normal', new BufferAttribute(new Float32Array(total * 3), 3));
  const uv = new Float32Array(total * 2);
  for (let i = 0; i <= MUESTRAS; i++) {
    // El texto va girado media vuelta: se lee derecho arriba del lazo y su flecha marca el giro del motor.
    const u = 1 - i / MUESTRAS;
    for (let k = 0; k < 8; k++) {
      uv[(i * 8 + k) * 2] = u;
      uv[(i * 8 + k) * 2 + 1] = k === 1 ? 1 : 0;
    }
  }
  geometria.setAttribute('uv', new BufferAttribute(uv, 2));
  const lomo: number[] = [];
  const resto: number[] = [];
  for (let i = 0; i < MUESTRAS; i++) {
    const a = i * 8;
    const b = (i + 1) * 8;
    lomo.push(a + 1, b + 1, b, a + 1, b, a);
    resto.push(a + 2, b + 2, b + 3, a + 2, b + 3, a + 3);
    resto.push(a + 4, b + 4, b + 5, a + 4, b + 5, a + 5);
    resto.push(a + 7, b + 7, b + 6, a + 7, b + 6, a + 6);
  }
  geometria.setIndex([...lomo, ...resto]);
  geometria.addGroup(0, lomo.length, 0);
  geometria.addGroup(lomo.length, resto.length, 1);
  return geometria;
}

function dibujarImpresion(ctx: CanvasRenderingContext2D, dientes: number) {
  const ancho = 2048;
  const alto = 128;
  ctx.fillStyle = '#1d1e21';
  ctx.fillRect(0, 0, ancho, alto);
  ctx.fillStyle = '#8f949b';
  ctx.textBaseline = 'middle';
  letra(ctx, `700 58px ${SANS}`, 6);
  const texto = `MOTRIX   ·   MX-KT1400   ·   ${dientes} DIENTES   ·   ►`;
  ctx.fillText(texto, 120, alto / 2 + 2);
}

function crear(recursos: Recursos) {
  const { trayectoria, paso, dientes, radios } = recorrido();
  const ruido = recursos.guardar(repetir(crearRuido(53, 80), 6));
  const impresion = lienzo(2048, 128);
  dibujarImpresion(impresion.ctx, dientes);
  const texturaImpresion = recursos.guardar(repetir(texturaDeColor(impresion.canvas, recursos.anisotropia), 3, 1));
  const listo = conFuentes(() => dibujarImpresion(impresion.ctx, dientes), [texturaImpresion]);

  const desvanece = { transparent: true, opacity: 0 } as const;
  const m = {
    lomo: recursos.estandar({ color: '#ffffff', map: texturaImpresion, roughness: 0.74 }),
    caucho: recursos.caucho('#1d1e21', { roughness: 0.72, bumpMap: ruido, bumpScale: 0.25 }),
    aroTensor: recursos.metal('#c7cbd0', 0.22),
    almaTensor: recursos.metal('#a9aeb4', 0.34),
    pistaTensor: recursos.metal('#d5d8dc', 0.18),
    selloTensor: recursos.caucho('#131416'),
    excentrica: recursos.metal('#b8ae93', 0.3),
    soporte: recursos.metal('#3b3e43', 0.46),
    aroGuia: recursos.plastico('#222428', 0.55),
    pistaGuia: recursos.metal('#d0d3d7', 0.2),
    selloGuia: recursos.caucho('#0f1012'),
    pernoGuia: recursos.metal('#9fa5ab', 0.3),
    pinon: recursos.metal('#8b9198', 0.4, { ...desvanece, bumpMap: ruido, bumpScale: 0.2 }),
    pernoPinon: recursos.metal('#aeb3b9', 0.28, { ...desvanece }),
    marca: recursos.estandar({ color: '#f2f2ee', roughness: 0.5, ...desvanece }),
    hueco: recursos.estandar({ color: '#0a0b0c', roughness: 0.9 }),
  };

  const geometria = <T extends BufferGeometry>(g: T) => recursos.guardar(g);
  const g = {
    cinta: geometria(crearCinta()),
    diente: geometria(diente(paso)),
    aroTensor: geometria(
      torno([
        [0.152, -0.13],
        [0.188, -0.13],
        [TENSOR.radio - BANDA.grueso / 2, -0.124],
        [TENSOR.radio - BANDA.grueso / 2, 0.124],
        [0.188, 0.13],
        [0.152, 0.13],
      ]),
    ),
    almaTensor: geometria(disco(0.158, 0.088, 0.022, { radio: 0.024, distancia: 0.123, cantidad: 6 })),
    pistaTensor: geometria(
      torno([
        [0.074, -0.065],
        [0.092, -0.065],
        [0.092, 0.065],
        [0.074, 0.065],
      ]),
    ),
    sello: geometria(disco(0.075, 0.05, 0.006, null)),
    pistaInterior: geometria(
      torno([
        [0.034, -0.07],
        [0.05, -0.07],
        [0.05, 0.07],
        [0.034, 0.07],
      ]),
    ),
    excentrica: geometria(new CylinderGeometry(0.046, 0.046, 0.04, 40).rotateX(Math.PI / 2)),
    hexagono: geometria(new CylinderGeometry(0.022, 0.022, 0.012, 6).rotateX(Math.PI / 2)),
    indicador: geometria(new RoundedBoxGeometry(0.15, 0.03, 0.018, 2, 0.008)),
    soporte: geometria(disco(0.2, 0.04, 0.024, { radio: 0.026, distancia: 0.15, cantidad: 2 })),
    esparrago: geometria(new CylinderGeometry(0.032, 0.032, 0.24, 24).rotateX(Math.PI / 2)),
    aroGuia: geometria(
      torno([
        [0.138, -0.12],
        [0.168, -0.12],
        [GUIA.radio - BANDA.grueso / 2, -0.114],
        [GUIA.radio - BANDA.grueso / 2, 0.114],
        [0.168, 0.12],
        [0.138, 0.12],
      ]),
    ),
    almaGuia: geometria(disco(0.142, 0.08, 0.02, null)),
    nervio: geometria(new RoundedBoxGeometry(0.066, 0.018, 0.2, 1, 0.006)),
    pistaGuia: geometria(
      torno([
        [0.064, -0.062],
        [0.084, -0.062],
        [0.084, 0.062],
        [0.064, 0.062],
      ]),
    ),
    selloGuia: geometria(disco(0.065, 0.045, 0.006, null)),
    cabeza: geometria(new CylinderGeometry(0.04, 0.04, 0.032, 6).rotateX(Math.PI / 2)),
    arandela: geometria(new CylinderGeometry(0.056, 0.056, 0.01, 32).rotateX(Math.PI / 2)),
    ciguenal: geometria(pinon(DIENTES.ciguenal, radios.ciguenal, null, 0.05)),
    levas: geometria(pinon(DIENTES.levas, radios.levas, { radio: 0.048, distancia: 0.205, cantidad: 5 }, 0.06)),
    guarda: geometria(disco(radios.ciguenal + 0.02, 0.05, 0.012, null)),
    buje: geometria(new CylinderGeometry(0.1, 0.1, 0.07, 40).rotateX(Math.PI / 2)),
    nariz: geometria(new CylinderGeometry(0.06, 0.06, 0.14, 32).rotateX(Math.PI / 2)),
    punto: geometria(new CircleGeometry(0.016, 20)),
  };

  const piezas = recursos.guardar(new InstancedMesh(g.diente, m.caucho, dientes));
  piezas.frustumCulled = false;

  // Fase de cada piñón: un canal debe quedar bajo cada diente al llegar a su arco.
  const fase = (indice: number, radio: number) => trayectoria.arcos[indice]!.inicio - trayectoria.arcos[indice]!.desde / radio;

  // El lazo empieza en el mismo lado que el recorrido, para que la correa no se retuerza al cambiar.
  const salida = puntoEn(trayectoria, 0, { x: 0, y: 0, nx: 0, ny: 0 });

  return {
    listo,
    inicioLazo: Math.atan2(salida.y - LAZO.y, salida.x - LAZO.x),
    trayectoria,
    paso,
    dientes,
    radios,
    fases: { ciguenal: fase(0, radios.ciguenal), levas: fase(2, radios.levas) },
    m,
    g,
    piezas,
    pinones: [m.pinon, m.pernoPinon, m.marca] as Material[],
    partes: {
      correa: [m.lomo, m.caucho],
      tensor: [m.aroTensor, m.almaTensor, m.pistaTensor, m.selloTensor, m.excentrica, m.soporte],
      guia: [m.aroGuia, m.pistaGuia, m.selloGuia, m.pernoGuia],
      pinones: [m.pinon, m.pernoPinon],
    },
  };
}

type Modelo = ReturnType<typeof crear>;

const auxiliar = { ruta: { x: 0, y: 0, nx: 0, ny: 0 } as PuntoCorrea, matriz: new Matrix4(), t: new Vector3(), n: new Vector3(), z: new Vector3(0, 0, 1) };

/** Punto de la correa mezclando el lazo suelto (forma 0) y el recorrido en el motor (forma 1). */
function mezcla(modelo: Modelo, s: number, forma: number, salida: PuntoCorrea): PuntoCorrea {
  const { trayectoria } = modelo;
  const radio = trayectoria.largo / (Math.PI * 2);
  const ruta = puntoEn(trayectoria, s, auxiliar.ruta);
  const inicio = modelo.inicioLazo;
  const angulo = inicio + s / radio;
  const lx = LAZO.x + radio * Math.cos(angulo);
  const ly = LAZO.y + radio * Math.sin(angulo);
  salida.x = lx + (ruta.x - lx) * forma;
  salida.y = ly + (ruta.y - ly) * forma;
  const nx = Math.cos(angulo) + (ruta.nx - Math.cos(angulo)) * forma;
  const ny = Math.sin(angulo) + (ruta.ny - Math.sin(angulo)) * forma;
  const largo = Math.hypot(nx, ny) || 1;
  salida.nx = nx / largo;
  salida.ny = ny / largo;
  return salida;
}

function actualizarCorrea(modelo: Modelo, cinta: Mesh, forma: number, avance: number) {
  const posiciones = cinta.geometry.getAttribute('position') as BufferAttribute;
  const normales = cinta.geometry.getAttribute('normal') as BufferAttribute;
  const p = { x: 0, y: 0, nx: 0, ny: 0 };
  const medio = BANDA.grueso / 2;
  const w = BANDA.ancho / 2;
  const { largo } = modelo.trayectoria;
  for (let i = 0; i <= MUESTRAS; i++) {
    mezcla(modelo, (i / MUESTRAS) * largo, forma, p);
    const ox = p.x + p.nx * medio;
    const oy = p.y + p.ny * medio;
    const ix = p.x - p.nx * medio;
    const iy = p.y - p.ny * medio;
    const base = i * 8;
    const vertices: [number, number, number, number, number, number][] = [
      [ox, oy, w, p.nx, p.ny, 0],
      [ox, oy, -w, p.nx, p.ny, 0],
      [ix, iy, w, -p.nx, -p.ny, 0],
      [ix, iy, -w, -p.nx, -p.ny, 0],
      [ox, oy, w, 0, 0, 1],
      [ix, iy, w, 0, 0, 1],
      [ox, oy, -w, 0, 0, -1],
      [ix, iy, -w, 0, 0, -1],
    ];
    vertices.forEach(([x, y, z, nx, ny, nz], k) => {
      posiciones.setXYZ(base + k, x, y, z);
      normales.setXYZ(base + k, nx, ny, nz);
    });
  }
  posiciones.needsUpdate = true;
  normales.needsUpdate = true;
  cinta.geometry.computeBoundingSphere();

  const { matriz, t, n, z } = auxiliar;
  for (let k = 0; k < modelo.dientes; k++) {
    mezcla(modelo, k * modelo.paso + avance, forma, p);
    t.set(-p.ny, p.nx, 0);
    n.set(-p.nx, -p.ny, 0);
    matriz.makeBasis(t, n, z).setPosition(p.x - p.nx * medio, p.y - p.ny * medio, 0);
    modelo.piezas.setMatrixAt(k, matriz);
  }
  modelo.piezas.instanceMatrix.needsUpdate = true;
  modelo.piezas.computeBoundingSphere();
}

function Distribucion(props: PropsModelo) {
  const { alterno, reducido } = props;
  const modelo = useRecursos(crear);
  const { m, g } = modelo;
  const eventos = useInteraccion(props, modelo.partes);
  const invalidate = useThree((estado) => estado.invalidate);
  const montaje = useAvance(alterno ? 1 : 0, 2.2, reducido);
  const cinta = useRef<Mesh>(null);
  const tensor = useRef<Group>(null);
  const guia = useRef<Group>(null);
  const giroTensor = useRef<Group>(null);
  const giroGuia = useRef<Group>(null);
  const ciguenal = useRef<Group>(null);
  const levas = useRef<Group>(null);
  const pinones = useRef<Group>(null);
  const estado = useRef({ forma: -1, avance: 0, rayos: false });

  useEffect(() => {
    void modelo.listo.then(() => invalidate());
    rayos(pinones.current, false);
  }, [modelo, invalidate]);

  useFrame((_, delta) => {
    const e = estado.current;
    const avance = montaje.current;
    // Gira solo con la correa ya montada; con movimiento reducido se queda quieto.
    const corre = alterno && avance === 1 && !reducido;
    if (corre) {
      e.avance += VELOCIDAD * Math.min(delta, 1 / 30);
      invalidate();
    }
    const forma = MathUtils.smootherstep(avance, 0, 0.72);
    if (cinta.current && (forma !== e.forma || corre)) {
      e.forma = forma;
      actualizarCorrea(modelo, cinta.current, forma, e.avance);
    }

    const z = ADELANTE * (1 - MathUtils.smootherstep(avance, 0.55, 1));
    if (tensor.current) tensor.current.position.z = z;
    if (guia.current) guia.current.position.z = z;
    // Las poleas lisas van por fuera: giran al revés que los piñones.
    if (giroTensor.current) giroTensor.current.rotation.z = -e.avance / TENSOR.radio;
    if (giroGuia.current) giroGuia.current.rotation.z = -e.avance / GUIA.radio;
    if (ciguenal.current) ciguenal.current.rotation.z = modelo.fases.ciguenal + e.avance / modelo.radios.ciguenal;
    if (levas.current) levas.current.rotation.z = modelo.fases.levas + e.avance / modelo.radios.levas;

    const opacidad = MathUtils.smoothstep(avance, 0.45, 0.95);
    for (const material of modelo.pinones) {
      material.opacity = opacidad;
      material.depthWrite = opacidad > 0.98;
      material.visible = opacidad > 0.002;
    }
    if (opacidad > 0.5 !== e.rayos) {
      e.rayos = opacidad > 0.5;
      rayos(pinones.current, e.rayos);
    }
  });

  return (
    <group>
      <group {...eventos('correa')}>
        <mesh ref={cinta} geometry={g.cinta} material={[m.lomo, m.caucho]} frustumCulled={false} />
        <primitive object={modelo.piezas} />
      </group>

      <group ref={tensor} position={[TENSOR.x, TENSOR.y, ADELANTE]} {...eventos('tensor')}>
        <group ref={giroTensor}>
          <mesh geometry={g.aroTensor} material={m.aroTensor} />
          <mesh geometry={g.almaTensor} material={m.almaTensor} />
          <mesh geometry={g.pistaTensor} material={m.pistaTensor} />
          <mesh geometry={g.sello} material={m.selloTensor} position={[0, 0, 0.06]} />
        </group>
        <mesh geometry={g.pistaInterior} material={m.pistaTensor} />
        {/* Excéntrica: al girarla con una llave hexagonal se ajusta la tensión; el indicador marca el punto. */}
        <group position={[0.014, 0.01, 0]}>
          <mesh geometry={g.excentrica} material={m.excentrica} position={[0, 0, 0.085]} />
          <mesh geometry={g.hexagono} material={m.hueco} position={[0, 0, 0.106]} />
          <mesh geometry={g.indicador} material={m.excentrica} position={[0.07, -0.05, 0.1]} rotation={[0, 0, -0.6]} />
        </group>
        <mesh geometry={g.soporte} material={m.soporte} position={[0.04, -0.06, -0.17]} rotation={[0, 0, 0.5]} />
        <mesh geometry={g.esparrago} material={m.soporte} position={[0, 0, -0.06]} />
      </group>

      <group ref={guia} position={[GUIA.x, GUIA.y, ADELANTE]} {...eventos('guia')}>
        <group ref={giroGuia}>
          <mesh geometry={g.aroGuia} material={m.aroGuia} />
          <mesh geometry={g.almaGuia} material={m.aroGuia} />
          {Array.from({ length: 6 }, (_, k) => {
            const angulo = (k / 6) * Math.PI * 2;
            return (
              <mesh
                key={k}
                geometry={g.nervio}
                material={m.aroGuia}
                position={[0.112 * Math.cos(angulo), 0.112 * Math.sin(angulo), 0]}
                rotation={[0, 0, angulo]}
              />
            );
          })}
          <mesh geometry={g.pistaGuia} material={m.pistaGuia} />
          <mesh geometry={g.selloGuia} material={m.selloGuia} position={[0, 0, 0.058]} />
        </group>
        <mesh geometry={g.arandela} material={m.pernoGuia} position={[0, 0, 0.074]} />
        <mesh geometry={g.cabeza} material={m.pernoGuia} position={[0, 0, 0.095]} />
        <mesh geometry={g.esparrago} material={m.pernoGuia} position={[0, 0, -0.1]} scale={[0.9, 0.9, 0.8]} />
      </group>

      <group ref={pinones} {...eventos('pinones')}>
        <group position={[CIGUENAL.x, CIGUENAL.y, 0]}>
          <group ref={ciguenal}>
            <mesh geometry={g.ciguenal} material={m.pinon} />
            <mesh geometry={g.guarda} material={m.pinon} position={[0, 0, 0.128]} />
            <mesh geometry={g.guarda} material={m.pinon} position={[0, 0, -0.128]} />
            <mesh geometry={g.punto} material={m.marca} position={[modelo.radios.ciguenal - BANDA.grueso / 2 - 0.004, 0, 0.136]} />
          </group>
          <mesh geometry={g.nariz} material={m.pernoPinon} position={[0, 0, 0.17]} />
          <mesh geometry={g.cabeza} material={m.pernoPinon} position={[0, 0, 0.25]} scale={[1.5, 1.5, 1.2]} />
        </group>
        <group position={[LEVAS.x, LEVAS.y, 0]}>
          <group ref={levas}>
            <mesh geometry={g.levas} material={m.pinon} />
            <mesh geometry={g.buje} material={m.pinon} position={[0, 0, 0.155]} />
            {/* Marca de puesta a punto, pintada cerca del borde. */}
            <mesh geometry={g.punto} material={m.marca} position={[modelo.radios.levas - 0.07, 0, 0.122]} />
          </group>
          <mesh geometry={g.arandela} material={m.pernoPinon} position={[0, 0, 0.195]} scale={[1.4, 1.4, 1]} />
          <mesh geometry={g.cabeza} material={m.pernoPinon} position={[0, 0, 0.215]} scale={[1.4, 1.4, 1]} />
        </group>
      </group>
    </group>
  );
}

const definicion: DefinicionModelo = {
  Componente: Distribucion,
  vistas: {
    inicial: { objetivo: [0, 0.95, 0.12], direccion: [0.32, 0.32, 0.89], distancia: 4.3 },
    alterna: { objetivo: [0, 1.25, 0], direccion: [0.3, 0.26, 0.92], distancia: 5.3 },
    partes: {
      correa: { objetivo: [0, 1.1, 0], direccion: [0.38, 0.36, 0.85], distancia: 6.2 },
      tensor: { objetivo: [TENSOR.x, TENSOR.y, 0.18], direccion: [-0.25, 0.3, 0.92], distancia: 3.4 },
      guia: { objetivo: [GUIA.x, GUIA.y, 0.18], direccion: [0.45, 0.26, 0.86], distancia: 3.4 },
      pinones: { objetivo: [0, 1.25, 0], direccion: [0.42, 0.3, 0.86], distancia: 6.8 },
    },
  },
  base: { ancho: 1.5, fondo: 0.6, radio: 0.3 },
};

export default definicion;
