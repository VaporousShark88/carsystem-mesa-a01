// Filtro de combustible FI-602: lata de acero en línea, acostada a lo largo de x, con un niple de
// conexión rápida en cada extremo. La salida es más gruesa que la entrada, como en el carro, y la
// flecha impresa marca el sentido del flujo. Una unidad de la escena son unos 65 mm.
// El corte quita una cuña de la lata y deja ver el papel plisado en estrella y el tubo central.

import { useFrame, useThree } from '@react-three/fiber';
import { useEffect, useRef } from 'react';
import { MathUtils, type Group } from 'three';
import { caraDeCorte, rayos, useAvance, useInteraccion, useRecursos, type PuntoPerfil, type Recursos } from '../comun';
import type { DefinicionModelo, PropsModelo } from '../tipos';
import { texturasCombustible } from './filtroTexturas';
import { anilloEtiqueta, arco, paredDelgada, pliegues, rectanguloRedondeado, revolucion, tubo } from './revolucionPerfiles';

const R = 0.42;
/** Altura del eje: la lata descansa sobre el cordón, que es lo más ancho. */
const EJE = 0.445;
const CUNA = 1.75;
/** Dirección de la cámara inicial. La cuña y el frente de la etiqueta miran hacia ella. */
const CAMARA: [number, number, number] = [0.38, 0.42, 0.82];
/**
 * El modelo se construye de pie (eje y) y se acuesta girándolo −90° en z: el ángulo φ de la lata
 * queda mirando hacia (0, −sen φ, cos φ). Este φ apunta a la cámara.
 */
const FRENTE = Math.atan2(-CAMARA[1], CAMARA[2]);

/** Niple de conexión rápida hacia +y, con su base metida en la cúpula y un cordón de retención. */
function niple(radio: number, signo: 1 | -1): PuntoPerfil[] {
  const interior = radio - 0.024;
  const perfil: PuntoPerfil[] = [
    [interior, 0.95],
    [0.17, 0.95],
    [0.17, 1.0],
    [radio + 0.035, 1.055],
    [radio, 1.075],
    [radio, 1.17],
    [radio + 0.026, 1.19],
    [radio + 0.026, 1.215],
    [radio, 1.235],
    [radio, 1.31],
    [radio - 0.012, 1.33],
    [interior, 1.33],
  ];
  // Reflejado hacia −y, el perfil se recorre al revés para seguir en sentido antihorario.
  return signo === 1 ? perfil : perfil.map(([r, y]) => [r, -y] as PuntoPerfil).reverse();
}

function crear(recursos: Recursos) {
  const texturas = texturasCombustible(recursos.anisotropia, FRENTE / (Math.PI * 2) + 1);
  recursos.guardar({ dispose: () => [texturas.etiqueta, texturas.perforacion].forEach((t) => t.dispose()) });
  const opciones = { centro: FRENTE };

  const m = {
    lata: recursos.metal('#c4c9ce', 0.36),
    etiqueta: recursos.pintura('#ffffff', 0.85, { map: texturas.etiqueta }),
    cordon: recursos.metal('#aeb3b8', 0.34),
    entrada: recursos.metal('#c9ccd0', 0.2),
    salida: recursos.metal('#c9ccd0', 0.2),
    papel: recursos.estandar({ color: '#d6bb85', roughness: 0.92 }),
    tapas: recursos.metal('#5b6168', 0.45),
    tubo: recursos.metal('#b5babf', 0.3, { alphaMap: texturas.perforacion, alphaTest: 0.5 }),
    corte: caraDeCorte(recursos, '#d3d6da', 0.28),
  };
  const conCorte = { ...opciones, materialCorte: m.corte };

  const contorno: PuntoPerfil[] = [...arco(0.13, -0.85, 0.29, -90, 0, 12, 0.15), [R, 0.85], ...arco(0.13, 0.85, 0.29, 0, 90, 12, 0.15)];
  const piezas = {
    lata: revolucion(recursos, paredDelgada(contorno, 0.014), m.lata, conCorte),
    etiqueta: anilloEtiqueta(recursos, R + 0.004, -0.64, 0.64, m.etiqueta, FRENTE),
    // Las dos mitades de la lata van engargoladas cerca de la salida.
    cordon: revolucion(recursos, rectanguloRedondeado(0.405, 0.71, 0.445, 0.79, 0.022), m.cordon, conCorte),
    entrada: revolucion(recursos, niple(0.06, -1), m.entrada, conCorte),
    salida: revolucion(recursos, niple(0.075, 1), m.salida, conCorte),
    papel: pliegues(recursos, m.papel, { radioInterior: 0.125, radioExterior: 0.375, desde: -0.79, hasta: 0.79, cantidad: 28, grosor: 0.01, centro: FRENTE }),
    tapaEntrada: revolucion(recursos, tubo(0.1, 0.39, -0.83, -0.79), m.tapas, conCorte),
    tapaSalida: revolucion(recursos, tubo(0.1, 0.39, 0.79, 0.83), m.tapas, conCorte),
    tubo: revolucion(recursos, tubo(0.1, 0.112, -0.79, 0.79), m.tubo, conCorte),
  };

  return {
    texturas,
    piezas,
    cortables: [piezas.lata, piezas.etiqueta, piezas.cordon, piezas.entrada, piezas.salida, piezas.tapaEntrada, piezas.tapaSalida, piezas.tubo],
    partes: {
      carcasa: [m.lata, m.etiqueta, m.cordon],
      entrada: [m.entrada],
      salida: [m.salida],
      papel: [m.papel, m.tapas, m.tubo],
    },
  };
}

function FiltroCombustible(props: PropsModelo) {
  const { alterno, reducido } = props;
  const invalidate = useThree((estado) => estado.invalidate);
  const modelo = useRecursos(crear);
  const { piezas: p } = modelo;
  const eventos = useInteraccion(props, modelo.partes);
  const corte = useAvance(alterno ? 1 : 0, 3.6, reducido);
  const interior = useRef<Group>(null);
  const rayosInterior = useRef(false);

  useEffect(() => {
    void modelo.texturas.listas.then(() => invalidate());
  }, [modelo, invalidate]);
  useEffect(() => rayos(interior.current, false), []);

  useFrame(() => {
    const avance = corte.current;
    const abertura = MathUtils.smootherstep(avance, 0, 1) * CUNA;
    for (const pieza of modelo.cortables) pieza.abrir(abertura);
    p.papel.abrir(abertura);
    if (interior.current) interior.current.visible = avance > 0.001;
    if (avance > 0.4 !== rayosInterior.current) {
      rayosInterior.current = avance > 0.4;
      rayos(interior.current, rayosInterior.current);
    }
  });

  return (
    <group position={[0, EJE, 0]} rotation={[0, 0, -Math.PI / 2]}>
      <group {...eventos('carcasa')}>
        <primitive object={p.lata} />
        <primitive object={p.etiqueta} />
        <primitive object={p.cordon} />
      </group>
      <group {...eventos('entrada')}>
        <primitive object={p.entrada} />
      </group>
      <group {...eventos('salida')}>
        <primitive object={p.salida} />
      </group>
      <group ref={interior} visible={false} {...eventos('papel')}>
        <primitive object={p.papel} />
        <primitive object={p.tapaEntrada} />
        <primitive object={p.tapaSalida} />
        <primitive object={p.tubo} />
      </group>
    </group>
  );
}

const definicion: DefinicionModelo = {
  Componente: FiltroCombustible,
  vistas: {
    inicial: { objetivo: [0, 0.42, 0], direccion: CAMARA, distancia: 4.3 },
    partes: {
      carcasa: { objetivo: [0, 0.42, 0], direccion: [0.22, 0.3, 0.93], distancia: 5.2 },
      entrada: { objetivo: [-1.05, 0.45, 0], direccion: [-0.6, 0.36, 0.72], distancia: 2.8 },
      salida: { objetivo: [1.05, 0.45, 0], direccion: [0.6, 0.36, 0.72], distancia: 2.8 },
      papel: { objetivo: [0, 0.45, 0], direccion: [0.3, 0.46, 0.84], distancia: 4.3 },
    },
  },
  base: { ancho: 2.0, fondo: 0.86, radio: 0.4 },
};

export default definicion;
