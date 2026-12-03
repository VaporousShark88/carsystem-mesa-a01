// Amortiguador delantero SU-301 (McPherson): acostado a lo largo de x, con el vástago a la derecha y el
// soporte de la mangueta abajo a la izquierda. Una unidad de la escena son unos 200 mm.
// El corte abre el cuerpo y deja ver el tubo interior, el pistón en el aceite y la cámara de gas.

import { useFrame, useThree } from '@react-three/fiber';
import { useEffect, useRef } from 'react';
import { DoubleSide, ExtrudeGeometry, LatheGeometry, MathUtils, Path, Shape, TorusGeometry, Vector2, type Group } from 'three';
import { caraDeCorte, rayos, useAvance, useInteraccion, useRecursos, type PuntoPerfil, type Recursos } from '../comun';
import type { DefinicionModelo, PropsModelo } from '../tipos';
import { conFuentes, letra, lienzo, MONO, SANS, texturaDeColor, type Pincel } from '../texturas';
import { ajustarEtiqueta, anilloEtiqueta, arco, paredDelgada, revolucion, rosca, tubo } from './revolucionPerfiles';

/** Altura del eje: el soporte casi toca el piso. */
const EJE = 0.6;
const CUNA = 1.4;
const CAMARA: [number, number, number] = [0.3, 0.42, 0.86];
/** El modelo se arma de pie y se acuesta −90° en z: el ángulo φ mira hacia (0, −sen φ, cos φ). */
const FRENTE = Math.atan2(-CAMARA[1], CAMARA[2]);

const PINTURA = '#1d2024';
/** Acento de la marca Suspenflex (ficticia). Es arte del producto, no un color de la interfaz. */
const LIMA = '#a6d13c';

/**
 * Leyenda impresa en el cuerpo, a lo largo del eje. El lienzo va alrededor (x) y a lo largo (y, de
 * arriba hacia abajo = del vástago al soporte); el texto se gira para leerse con la pieza acostada.
 */
function dibujarLeyenda(ctx: Pincel, ancho: number, alto: number, frente: number) {
  ctx.fillStyle = PINTURA;
  ctx.fillRect(0, 0, ancho, alto);
  for (const desplazamiento of [-ancho, 0, ancho]) {
    ctx.save();
    ctx.translate(frente * ancho + desplazamiento, alto / 2);
    ctx.rotate(-Math.PI / 2);
    ctx.fillStyle = '#f2f3f4';
    letra(ctx, `820 66px ${SANS}`, -1);
    ctx.fillText('SUSPENFLEX', -330, -24);
    ctx.fillStyle = LIMA;
    ctx.fillRect(-330, 2, 660, 9);
    ctx.fillStyle = '#c9cdd2';
    letra(ctx, `500 34px ${MONO}`, 1);
    ctx.fillText('SF-A3320', -330, 56);
    ctx.textAlign = 'right';
    letra(ctx, `640 24px ${SANS}`, 5);
    ctx.fillText('GAS · McPHERSON', 330, 54);
    ctx.textAlign = 'left';
    ctx.restore();
  }
}

/** Placa del soporte: rectángulo redondeado con un agujero y la ranura de ajuste de la caída. */
function placaSoporte(): Shape {
  const [x0, y0, ancho, alto, r] = [0, -1.32, 0.56, 0.54, 0.07];
  const forma = new Shape();
  forma.moveTo(x0 + r, y0);
  forma.lineTo(x0 + ancho - r, y0);
  forma.quadraticCurveTo(x0 + ancho, y0, x0 + ancho, y0 + r);
  forma.lineTo(x0 + ancho, y0 + alto - r);
  forma.quadraticCurveTo(x0 + ancho, y0 + alto, x0 + ancho - r, y0 + alto);
  forma.lineTo(x0 + r, y0 + alto);
  forma.quadraticCurveTo(x0, y0 + alto, x0, y0 + alto - r);
  forma.lineTo(x0, y0 + r);
  forma.quadraticCurveTo(x0, y0, x0 + r, y0);
  const agujero = new Path();
  agujero.absarc(0.37, -1.17, 0.066, 0, Math.PI * 2, false);
  const ranura = new Path();
  ranura.absarc(0.32, -0.93, 0.062, Math.PI / 2, (Math.PI * 3) / 2, false);
  ranura.lineTo(0.43, -0.992);
  ranura.absarc(0.43, -0.93, 0.062, -Math.PI / 2, Math.PI / 2, false);
  ranura.lineTo(0.32, -0.868);
  forma.holes.push(agujero, ranura);
  return forma;
}

function crear(recursos: Recursos) {
  const leyenda = lienzo(1024, 788);
  const dibujar = () => dibujarLeyenda(leyenda.ctx, 1024, 788, FRENTE / (Math.PI * 2) + 1);
  dibujar();
  const textura = recursos.guardar(ajustarEtiqueta(texturaDeColor(leyenda.canvas, recursos.anisotropia)));
  const listas = conFuentes(dibujar, [textura]);

  const m = {
    cuerpo: recursos.pintura(PINTURA, 0.75),
    leyenda: recursos.pintura('#ffffff', 0.75, { map: textura }),
    forro: recursos.metal('#80868d', 0.42),
    tapaSello: recursos.metal('#9399a0', 0.3),
    tuboInterior: recursos.metal('#a2a8ae', 0.32),
    plato: recursos.pintura('#26292e', 0.35, { roughness: 0.5 }),
    soporte: recursos.pintura('#212428', 0.45, { roughness: 0.48, side: DoubleSide }),
    cromo: recursos.metal('#e6e9ec', 0.07),
    roscaVastago: recursos.metal('#a3a9af', 0.32),
    piston: recursos.metal('#80878e', 0.36),
    banda: recursos.estandar({ color: '#2e3136', roughness: 0.6 }),
    aceite: recursos.fisico({ color: '#d08a17', roughness: 0.12, clearcoat: 0.6, transparent: true, opacity: 0.62, depthWrite: false }),
    flotante: recursos.metal('#8c929a', 0.34),
    junta: recursos.caucho('#18191b'),
    gas: recursos.fisico({ color: '#bfe1f2', roughness: 0.08, clearcoat: 0.6, transparent: true, opacity: 0.32, depthWrite: false }),
    corte: caraDeCorte(recursos, '#c8ccd0', 0.3),
  };
  const conCorte = { centro: FRENTE, materialCorte: m.corte };
  const opciones = { centro: FRENTE };

  // Cuerpo: fondo redondeado dentro del soporte, pared recta y un hombro donde entra la tapa del sello.
  const contornoCuerpo: PuntoPerfil[] = [...arco(0, -1.22, 0.145, -90, 0, 10, 0.1), [0.145, 0.5], [0.132, 0.53]];
  // El plato se recorre por su cara de abajo: baja por el cuello, sale por el fondo y sube por el labio.
  const contornoPlato: PuntoPerfil[] = [[0.147, 0.3], [0.147, 0.13], ...arco(0.182, 0.13, 0.035, 180, 270, 4), [0.33, 0.095], ...arco(0.33, 0.165, 0.07, -90, -10, 6), [0.405, 0.23]];

  const piezas = {
    cuerpo: revolucion(recursos, paredDelgada(contornoCuerpo, 0.014), m.cuerpo, conCorte),
    forro: revolucion(recursos, paredDelgada(contornoCuerpo, 0.008, 0.014), m.forro, conCorte),
    leyenda: anilloEtiqueta(recursos, 0.149, -0.72, 0, m.leyenda, FRENTE),
    tapaSello: revolucion(recursos, [[0.058, 0.49], [0.142, 0.49], [0.142, 0.545], ...arco(0.09, 0.545, 0.052, 0, 90, 6), [0.058, 0.6]], m.tapaSello, conCorte),
    tuboInterior: revolucion(recursos, tubo(0.106, 0.117, -1.2, 0.49), m.tuboInterior, conCorte),
    plato: revolucion(recursos, paredDelgada(contornoPlato, 0.024), m.plato, conCorte),
    // El vástago no se corta: se ve entero dentro del aceite.
    vastago: revolucion(recursos, [[0, 0.06], [0.055, 0.06], [0.055, 1.18], [0.046, 1.195], [0, 1.195]], m.cromo, opciones),
    roscaVastago: revolucion(recursos, [[0, 1.19], [0.04, 1.19], ...rosca(0.04, 0.034, 1.21, 1.37, 0.022), [0.03, 1.385], [0, 1.39]], m.roscaVastago, opciones),
    piston: revolucion(
      recursos,
      [[0, -0.045], [0.05, -0.045], [0.05, -0.004], [0.104, -0.004], [0.104, 0.064], [0.086, 0.064], [0.086, 0.076], [0.07, 0.076], [0.07, 0.086], [0, 0.086]],
      m.piston,
      opciones,
    ),
    banda: revolucion(recursos, tubo(0.098, 0.1052, 0.008, 0.05), m.banda, opciones),
    aceiteAbajo: revolucion(recursos, [[0, -0.6], [0.105, -0.6], [0.105, -0.045], [0, -0.045]], m.aceite, opciones),
    aceiteArriba: revolucion(recursos, tubo(0.056, 0.105, 0.086, 0.48), m.aceite, opciones),
    flotante: revolucion(recursos, [[0, -0.665], [0.105, -0.665], [0.105, -0.6], [0, -0.6]], m.flotante, opciones),
    gas: revolucion(recursos, [[0, -1.2], [0.105, -1.2], [0.105, -0.665], [0, -0.665]], m.gas, opciones),
  };
  const junta = recursos.guardar(new TorusGeometry(0.102, 0.009, 10, 48));
  const placa = recursos.guardar(
    new ExtrudeGeometry(placaSoporte(), { depth: 0.04, bevelEnabled: true, bevelThickness: 0.008, bevelSize: 0.008, bevelSegments: 2, curveSegments: 20 }),
  );
  // Media caña que abraza el cuerpo del lado del soporte (en +x, que acostado queda abajo).
  const abrazadera = recursos.guardar(
    new LatheGeometry(
      [new Vector2(0.147, -1.32), new Vector2(0.172, -1.32), new Vector2(0.172, -1.32), new Vector2(0.172, -0.78), new Vector2(0.172, -0.78), new Vector2(0.147, -0.78)],
      48,
      0.25,
      Math.PI - 0.5,
    ),
  );

  return {
    m,
    listas,
    piezas,
    geometrias: { junta, placa, abrazadera },
    // Lo que abre la cuña: el pistón y el vástago se ven enteros a través del corte.
    cortables: [piezas.cuerpo, piezas.forro, piezas.leyenda, piezas.tapaSello, piezas.tuboInterior, piezas.plato, piezas.aceiteAbajo, piezas.aceiteArriba, piezas.gas],
    partes: {
      vastago: [m.cromo, m.roscaVastago],
      cuerpo: [m.cuerpo, m.leyenda, m.forro, m.tapaSello, m.tuboInterior],
      plato: [m.plato],
      soporte: [m.soporte],
      piston: [m.piston, m.banda, m.aceite],
      gas: [m.gas, m.flotante, m.junta],
    },
  };
}

function Amortiguador(props: PropsModelo) {
  const { alterno, reducido } = props;
  const invalidate = useThree((estado) => estado.invalidate);
  const modelo = useRecursos(crear);
  const { piezas: p, m, geometrias: g } = modelo;
  const eventos = useInteraccion(props, modelo.partes);
  const corte = useAvance(alterno ? 1 : 0, 3.6, reducido);
  const piston = useRef<Group>(null);
  const gas = useRef<Group>(null);
  const rayosInterior = useRef(false);

  useEffect(() => {
    void modelo.listas.then(() => invalidate());
  }, [modelo, invalidate]);
  useEffect(() => {
    rayos(piston.current, false);
    rayos(gas.current, false);
  }, []);

  useFrame(() => {
    const avance = corte.current;
    const abertura = MathUtils.smootherstep(avance, 0, 1) * CUNA;
    for (const pieza of modelo.cortables) pieza.abrir(abertura);
    const visible = avance > 0.001;
    if (piston.current) piston.current.visible = visible;
    if (gas.current) gas.current.visible = visible;
    if (avance > 0.4 !== rayosInterior.current) {
      rayosInterior.current = avance > 0.4;
      rayos(piston.current, rayosInterior.current);
      rayos(gas.current, rayosInterior.current);
    }
  });

  return (
    <group position={[0, EJE, 0]} rotation={[0, 0, -Math.PI / 2]}>
      <group {...eventos('cuerpo')}>
        <primitive object={p.cuerpo} />
        <primitive object={p.forro} />
        <primitive object={p.leyenda} />
        <primitive object={p.tapaSello} />
        <primitive object={p.tuboInterior} />
      </group>
      <group {...eventos('plato')}>
        <primitive object={p.plato} />
      </group>
      <group {...eventos('vastago')}>
        <primitive object={p.vastago} />
        <primitive object={p.roscaVastago} />
      </group>
      <group {...eventos('soporte')}>
        <mesh geometry={g.placa} material={m.soporte} position={[0, 0, 0.17]} />
        <mesh geometry={g.placa} material={m.soporte} position={[0, 0, -0.21]} />
        <mesh geometry={g.abrazadera} material={m.soporte} />
      </group>
      <group ref={piston} visible={false} {...eventos('piston')}>
        <primitive object={p.piston} />
        <primitive object={p.banda} />
        <primitive object={p.aceiteAbajo} />
        <primitive object={p.aceiteArriba} />
      </group>
      <group ref={gas} visible={false} {...eventos('gas')}>
        <primitive object={p.flotante} />
        <mesh geometry={g.junta} material={m.junta} position={[0, -0.632, 0]} rotation={[Math.PI / 2, 0, 0]} />
        <primitive object={p.gas} />
      </group>
    </group>
  );
}

const definicion: DefinicionModelo = {
  Componente: Amortiguador,
  vistas: {
    inicial: { objetivo: [0.04, 0.48, 0], direccion: CAMARA, distancia: 4.7 },
    partes: {
      vastago: { objetivo: [0.95, 0.6, 0], direccion: [0.45, 0.4, 0.8], distancia: 3.4 },
      cuerpo: { objetivo: [-0.35, 0.58, 0], direccion: [0.15, 0.4, 0.9], distancia: 5 },
      plato: { objetivo: [0.2, 0.6, 0], direccion: [0.62, 0.36, 0.7], distancia: 3.6 },
      soporte: { objetivo: [-1.05, 0.34, 0.1], direccion: [-0.25, 0.3, 0.92], distancia: 3.4 },
      piston: { objetivo: [0.05, 0.6, 0], direccion: [0.12, 0.45, 0.88], distancia: 2.8 },
      gas: { objetivo: [-0.9, 0.6, 0], direccion: [0.05, 0.45, 0.89], distancia: 2.9 },
    },
  },
  base: { ancho: 2.6, fondo: 0.8, radio: 0.3 },
};

export default definicion;
