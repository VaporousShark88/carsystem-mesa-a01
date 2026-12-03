// Filtro de aceite MO-201: lata spin-on de pie, con la base hacia arriba para ver el empaque, la rosca
// y los orificios de entrada. Una unidad de la escena son unos 42 mm (lata de 76 × 85 mm).
// El corte quita una cuña de 90° y deja ver el papel plisado, el tubo central y la válvula antidrenaje.

import { useFrame, useThree } from '@react-three/fiber';
import { useEffect, useRef } from 'react';
import { CircleGeometry, Euler, MathUtils, TorusGeometry, type Group } from 'three';
import { AnilloDePiezas, caraDeCorte, rayos, useAvance, useInteraccion, useRecursos, type PuntoPerfil, type Recursos } from '../comun';
import type { DefinicionModelo, PropsModelo } from '../tipos';
import { FILTREX, texturasAceite } from './filtroTexturas';
import { anilloEtiqueta, arco, enAnillo, paredDelgada, pliegues, rectanguloRedondeado, revolucion, rosca, tubo } from './revolucionPerfiles';

/** Radio de la lata y alturas de referencia. */
const R = 0.9;
const ALTO = { lata: 1.83, placa: 1.905, empaque: 1.995 } as const;
const ORIFICIOS = 8;
const CUNA = Math.PI / 2;

function crear(recursos: Recursos) {
  const texturas = texturasAceite(recursos.anisotropia);
  recursos.guardar({ dispose: () => [texturas.etiqueta, texturas.hueco, texturas.perforacion].forEach((t) => t.dispose()) });

  const m = {
    pintura: recursos.pintura(FILTREX.azul, 0.8),
    etiqueta: recursos.pintura('#ffffff', 0.8, { map: texturas.etiqueta }),
    forro: recursos.metal('#8f959b', 0.42),
    cordon: recursos.pintura(FILTREX.azul, 0.8, { metalness: 0.3 }),
    placa: recursos.metal('#a4a9ae', 0.34),
    hueco: recursos.estandar({ map: texturas.hueco, roughness: 0.8 }),
    rosca: recursos.metal('#cdbf96', 0.26),
    empaque: recursos.fisico({ color: '#1d1e20', roughness: 0.48, clearcoat: 0.35, clearcoatRoughness: 0.35 }),
    papel: recursos.estandar({ color: '#d8bd84', roughness: 0.92 }),
    tapasPapel: recursos.metal('#5d636a', 0.45),
    tubo: recursos.metal('#b5babf', 0.3, { alphaMap: texturas.perforacion, alphaTest: 0.5 }),
    valvula: recursos.fisico({ color: '#a7372a', roughness: 0.55, clearcoat: 0.25 }),
    // Las caras del corte: chapa y caucho vistos de canto.
    corteChapa: caraDeCorte(recursos, '#c9cdd1', 0.3),
    corteCaucho: caraDeCorte(recursos, '#2a2b2e', 0.7),
    corteValvula: caraDeCorte(recursos, '#b8473a', 0.6),
  };

  // Contorno exterior de la lata: fondo con canto redondeado, pared recta y un cuello que entra al cordón.
  const contornoLata: PuntoPerfil[] = [[0, 0.03], [0.5, 0.03], [0.56, 0], [0.76, 0], ...arco(0.76, 0.14, 0.14, -90, 0, 8), [R, 1.78], [0.875, ALTO.lata]];
  const lata = revolucion(recursos, paredDelgada(contornoLata, 0.012), m.pintura, { materialCorte: m.corteChapa });
  // Por dentro la lata es acero sin pintar.
  const forro = revolucion(recursos, paredDelgada(contornoLata, 0.01, 0.012), m.forro, { materialCorte: m.corteChapa });
  const etiqueta = anilloEtiqueta(recursos, R + 0.004, 0.36, 1.66, m.etiqueta);
  // Cordón enrollado donde la lata se une con la placa base.
  const cordon = revolucion(recursos, rectanguloRedondeado(0.83, 1.8, 0.905, 1.94, 0.035), m.cordon, { materialCorte: m.corteChapa });

  // Placa base: anillo exterior con el canal del empaque y placa de entrada más gruesa hacia el centro.
  const perfilPlaca: PuntoPerfil[] = [
    [0.3, 1.82],
    [0.84, 1.82],
    [0.84, 1.87],
    [0.79, 1.87],
    ...arco(0.775, 1.925, 0.015, 0, 180, 6),
    [0.755, 1.875],
    [0.592, 1.875],
    [0.585, ALTO.placa],
    [0.3, ALTO.placa],
  ];
  const placa = revolucion(recursos, perfilPlaca, m.placa, { materialCorte: m.corteChapa });

  // Rosca central: cuello con la rosca por dentro, que sobresale un poco de la placa.
  const perfilRosca: PuntoPerfil[] = [
    [0.226, 1.76],
    [0.3, 1.76],
    [0.3, 1.955],
    [0.284, 1.975],
    [0.244, 1.975],
    ...rosca(0.226, 0.205, 1.958, 1.77, 0.038),
  ];
  const cuello = revolucion(recursos, perfilRosca, m.rosca, { materialCorte: m.corteChapa });
  const empaque = revolucion(recursos, rectanguloRedondeado(0.6, 1.872, 0.752, ALTO.empaque, 0.03), m.empaque, { materialCorte: m.corteCaucho });

  // Orificios de entrada: hueco oscuro con un reborde, repartidos entre la rosca y el empaque.
  const discoHueco = recursos.guardar(new CircleGeometry(0.066, 40));
  const aro = recursos.guardar(new TorusGeometry(0.072, 0.011, 10, 40));
  const acostado = new Euler(-Math.PI / 2, 0, 0);
  const angulos = Array.from({ length: ORIFICIOS }, (_, i) => ((i + 0.5) * Math.PI * 2) / ORIFICIOS);
  const huecos = recursos.guardar(
    new AnilloDePiezas(discoHueco, m.hueco, angulos.map((angulo) => ({ angulo, matriz: enAnillo(angulo, 0.445, ALTO.placa + 0.002, acostado) }))),
  );
  const aros = recursos.guardar(
    new AnilloDePiezas(aro, m.placa, angulos.map((angulo) => ({ angulo, matriz: enAnillo(angulo, 0.445, ALTO.placa, acostado) }))),
  );

  // Elemento filtrante: papel plisado entre dos tapas, alrededor de un tubo perforado.
  const papel = pliegues(recursos, m.papel, { radioInterior: 0.29, radioExterior: 0.76, desde: 0.2, hasta: 1.66, cantidad: 40 });
  const tapaSuperior = revolucion(recursos, tubo(0.27, 0.79, 1.66, 1.7), m.tapasPapel, { materialCorte: m.corteChapa });
  const tapaInferior = revolucion(recursos, tubo(0.27, 0.79, 0.16, 0.2), m.tapasPapel, { materialCorte: m.corteChapa });
  const tuboCentral = revolucion(recursos, tubo(0.255, 0.27, 0.2, 1.66), m.tubo, { materialCorte: m.corteChapa });
  // Membrana antidrenaje: un cono de silicona bajo la placa que tapa los orificios con el motor apagado.
  const perfilValvula: PuntoPerfil[] = [
    [0.3, 1.755],
    [0.33, 1.755],
    [0.62, 1.8],
    [0.62, 1.818],
    [0.33, 1.776],
    [0.3, 1.776],
  ];
  const valvula = revolucion(recursos, perfilValvula, m.valvula, { materialCorte: m.corteValvula });

  return {
    m,
    texturas,
    cortables: [lata, forro, etiqueta, cordon, placa, cuello, empaque, tapaSuperior, tapaInferior, tuboCentral, valvula],
    anillos: [huecos, aros, papel],
    piezas: { lata, forro, etiqueta, cordon, placa, cuello, empaque, huecos, aros, papel, tapaSuperior, tapaInferior, tuboCentral, valvula },
    partes: {
      carcasa: [m.pintura, m.etiqueta, m.forro, m.cordon],
      empaque: [m.empaque],
      rosca: [m.rosca],
      entradas: [m.placa, m.hueco],
      papel: [m.papel, m.tapasPapel, m.tubo],
      valvula: [m.valvula],
    },
  };
}

function FiltroAceite(props: PropsModelo) {
  const { alterno, reducido } = props;
  const invalidate = useThree((estado) => estado.invalidate);
  const modelo = useRecursos(crear);
  const { piezas: p } = modelo;
  const eventos = useInteraccion(props, modelo.partes);
  const corte = useAvance(alterno ? 1 : 0, 3.6, reducido);
  const interior = useRef<Group>(null);
  const valvula = useRef<Group>(null);
  const rayosInterior = useRef(false);

  useEffect(() => {
    void modelo.texturas.listas.then(() => invalidate());
  }, [modelo, invalidate]);
  useEffect(() => {
    rayos(interior.current, false);
    rayos(valvula.current, false);
  }, []);

  useFrame(() => {
    const avance = corte.current;
    const abertura = MathUtils.smootherstep(avance, 0, 1) * CUNA;
    for (const pieza of modelo.cortables) pieza.abrir(abertura);
    for (const anillo of modelo.anillos) anillo.abrir(abertura);
    const visible = avance > 0.001;
    if (interior.current) interior.current.visible = visible;
    if (valvula.current) valvula.current.visible = visible;
    // El papel y la válvula solo reciben el puntero cuando el corte ya los deja ver.
    if (avance > 0.4 !== rayosInterior.current) {
      rayosInterior.current = avance > 0.4;
      rayos(interior.current, rayosInterior.current);
      rayos(valvula.current, rayosInterior.current);
    }
  });

  return (
    <group>
      <group {...eventos('carcasa')}>
        <primitive object={p.lata} />
        <primitive object={p.forro} />
        <primitive object={p.etiqueta} />
        <primitive object={p.cordon} />
      </group>
      <group {...eventos('entradas')}>
        <primitive object={p.placa} />
        <primitive object={p.huecos} />
        <primitive object={p.aros} />
      </group>
      <group {...eventos('rosca')}>
        <primitive object={p.cuello} />
      </group>
      <group {...eventos('empaque')}>
        <primitive object={p.empaque} />
      </group>
      <group ref={interior} visible={false} {...eventos('papel')}>
        <primitive object={p.papel} />
        <primitive object={p.tapaSuperior} />
        <primitive object={p.tapaInferior} />
        <primitive object={p.tuboCentral} />
      </group>
      <group ref={valvula} visible={false} {...eventos('valvula')}>
        <primitive object={p.valvula} />
      </group>
    </group>
  );
}

const definicion: DefinicionModelo = {
  Componente: FiltroAceite,
  vistas: {
    inicial: { objetivo: [0, 1.0, 0], direccion: [0.56, 0.52, 0.72], distancia: 6.6 },
    alterna: { objetivo: [0, 0.98, 0], direccion: [0.6, 0.46, 0.66], distancia: 6.4 },
    partes: {
      carcasa: { objetivo: [0, 0.95, 0], direccion: [0.5, 0.28, 0.82], distancia: 6.2 },
      empaque: { objetivo: [0.1, 1.85, 0.1], direccion: [0.42, 0.8, 0.5], distancia: 4.4 },
      rosca: { objetivo: [0, 1.9, 0], direccion: [0.3, 0.88, 0.4], distancia: 3.4 },
      entradas: { objetivo: [0, 1.9, 0], direccion: [0.36, 0.86, 0.46], distancia: 3.9 },
      papel: { objetivo: [0.1, 0.95, 0.1], direccion: [0.62, 0.42, 0.66], distancia: 5.2 },
      valvula: { objetivo: [0.2, 1.62, 0.2], direccion: [0.62, 0.4, 0.66], distancia: 4.4 },
    },
  },
  base: { ancho: 1.8, fondo: 1.8, radio: 0.9 },
};

export default definicion;
