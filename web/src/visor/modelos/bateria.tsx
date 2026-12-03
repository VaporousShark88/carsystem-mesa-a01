// Batería EL-401: se abre la tapa y la carcasa se vuelve vidrio ahumado para ver las seis celdas.

import { useFrame, useThree } from '@react-three/fiber';
import { useEffect, useRef } from 'react';
import { MathUtils, type Group } from 'three';
import { rayos, useAvance, useInteraccion, useRecursos } from '../comun';
import type { DefinicionModelo, PropsModelo } from '../tipos';
import { ALTURA, BORNE, crearModelo } from './bateriaPiezas';

const X_TAPONES = [-0.675, -0.405, -0.135, 0.135, 0.405, 0.675];

function Bateria(props: PropsModelo) {
  const { alterno, seleccionada, reducido } = props;
  const invalidate = useThree((estado) => estado.invalidate);
  const modelo = useRecursos((recursos) => {
    const creado = crearModelo(recursos.anisotropia);
    recursos.guardar({ dispose: creado.liberar });
    return creado;
  });
  const { g, m, interior } = modelo;
  const eventos = useInteraccion(props, modelo.partes);

  const carcasa = useRef<Group>(null);
  const celdas = useRef<Group>(null);
  const tapa = useRef<Group>(null);
  const capuchonPositivo = useRef<Group>(null);
  const capuchonNegativo = useRef<Group>(null);
  const asa = useRef<Group>(null);
  const despiece = useAvance(alterno ? 1 : 0, 4.2, reducido);
  const giroAsa = useAvance(seleccionada === 'asa' ? 1 : 0, 5, reducido);
  const estadoRayos = useRef({ carcasa: true, celdas: false });

  useEffect(() => {
    void modelo.listo.then(() => invalidate());
  }, [modelo, invalidate]);
  useEffect(() => rayos(celdas.current, false), []);

  useFrame(() => {
    const p = despiece.current;
    if (tapa.current) tapa.current.position.y = MathUtils.smootherstep(p, 0, 1) * 0.74;
    const tapones = MathUtils.smoothstep(p, 0.3, 1) * 0.3;
    if (capuchonPositivo.current) capuchonPositivo.current.position.y = 0.035 + tapones;
    if (capuchonNegativo.current) capuchonNegativo.current.position.y = 0.035 + tapones;
    // La carcasa queda como vidrio ahumado; las etiquetas se van del todo para no tapar las celdas.
    m.carcasa.opacity = 1 - 0.86 * MathUtils.smoothstep(p, 0, 0.7);
    m.carcasa.depthWrite = m.carcasa.opacity > 0.99;
    const etiquetas = 1 - MathUtils.smoothstep(p, 0, 0.45);
    for (const material of [m.etiquetaFrontal, m.etiquetaTrasera]) {
      material.opacity = etiquetas;
      material.depthWrite = etiquetas > 0.99;
      material.visible = etiquetas > 0.001;
    }
    if (celdas.current) celdas.current.visible = p > 0.001;
    if (asa.current) asa.current.rotation.x = MathUtils.smootherstep(giroAsa.current, 0, 1) * 1.32;

    // Con la carcasa transparente, el puntero atraviesa hasta las celdas.
    const estado = estadoRayos.current;
    if (p < 0.5 !== estado.carcasa) {
      estado.carcasa = p < 0.5;
      rayos(carcasa.current, estado.carcasa);
    }
    if (p > 0.001 !== estado.celdas) {
      estado.celdas = p > 0.001;
      rayos(celdas.current, estado.celdas);
    }
  });

  return (
    <group>
      <group ref={carcasa} {...eventos('carcasa')}>
        <mesh geometry={g.cuerpo} material={m.carcasa} position={[0, ALTURA.carcasa / 2, 0]} />
        <mesh geometry={g.pestana} material={m.carcasa} position={[0, 0.03, 0.895]} />
        <mesh geometry={g.pestana} material={m.carcasa} position={[0, 0.03, -0.895]} />
        {[-1, 1].flatMap((lado) =>
          [-0.45, 0, 0.45].map((z) => (
            <mesh key={`${lado}:${z}`} geometry={g.nervio} material={m.carcasa} position={[lado * 1.172, 0.86, z]} />
          )),
        )}
        <mesh geometry={g.etiquetaFrontal} material={m.etiquetaFrontal} position={[0, 0.84, 0.8665]} />
        <mesh geometry={g.etiquetaTrasera} material={m.etiquetaTrasera} position={[0, 0.9, -0.8665]} rotation={[0, Math.PI, 0]} />
      </group>

      <group ref={celdas} visible={false} {...eventos('celdas')}>
        <primitive object={interior.tabiques} />
        <primitive object={interior.negativas} />
        <primitive object={interior.positivas} />
        <primitive object={interior.separadores} />
        <primitive object={interior.barras} />
      </group>

      {/* La tapa sube en el despiece con todo lo que lleva encima. */}
      <group ref={tapa}>
        <group {...eventos('tapa')}>
          <mesh geometry={g.losa} material={m.tapa} position={[0, 1.75, 0]} />
          <mesh geometry={g.mesetaTrasera} material={m.tapa} position={[0, 1.86, -0.28]} />
          <mesh geometry={g.mesetaDelantera} material={m.tapa} position={[0, 1.86, 0.565]} />
          <mesh geometry={g.tira} material={m.tapones} position={[0, 1.935, -0.62]} />
          {X_TAPONES.map((x) => (
            <mesh key={x} geometry={g.tapon} material={m.tapones} position={[x, 1.955, -0.62]} />
          ))}
          <mesh geometry={g.relieve} material={m.relieve} position={[-0.25, ALTURA.meseta + 0.001, 0.57]} rotation={[-Math.PI / 2, 0, 0]} />
          {/* Signos pintados detrás de cada borne. */}
          <mesh geometry={g.trazoLargo} material={m.pinturaRoja} position={[BORNE.x, ALTURA.meseta + 0.006, 0.1]} />
          <mesh geometry={g.trazoCorto} material={m.pinturaRoja} position={[BORNE.x, ALTURA.meseta + 0.006, 0.1]} />
          <mesh geometry={g.trazoLargo} material={m.pintura} position={[-BORNE.x, ALTURA.meseta + 0.006, 0.1]} />
        </group>

        <group position={[BORNE.x, ALTURA.tapa, BORNE.z]} {...eventos('positivo')}>
          <mesh geometry={g.collar} material={m.tapa} position={[0, 0.0175, 0]} />
          <mesh geometry={g.borne} material={m.bornePositivo} position={[0, 0.035, 0]} />
          <group ref={capuchonPositivo} position={[0, 0.035, 0]}>
            <mesh geometry={g.capuchon} material={m.capuchonPositivo} />
          </group>
        </group>

        <group position={[-BORNE.x, ALTURA.tapa, BORNE.z]} {...eventos('negativo')}>
          <mesh geometry={g.collar} material={m.tapa} position={[0, 0.0175, 0]} />
          {/* El negativo es un poco más delgado que el positivo, como en las baterías reales. */}
          <mesh geometry={g.borne} material={m.borneNegativo} position={[0, 0.035, 0]} scale={[0.9, 1, 0.9]} />
          <group ref={capuchonNegativo} position={[0, 0.035, 0]}>
            <mesh geometry={g.capuchon} material={m.capuchonNegativo} scale={[0.94, 1, 0.94]} />
          </group>
        </group>

        <group position={[0.46, ALTURA.meseta, 0.57]} {...eventos('indicador')}>
          <mesh geometry={g.aro} material={m.aro} rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.006, 0]} />
          <mesh geometry={g.ojo} material={m.ojo} rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.004, 0]} />
          <mesh geometry={g.cupula} material={m.cupula} position={[0, 0.004, 0]} />
        </group>

        <group position={[0, ALTURA.meseta + 0.03, -0.05]} {...eventos('asa')}>
          <mesh geometry={g.pivote} material={m.tapa} position={[-0.72, 0, 0]} rotation={[0, 0, Math.PI / 2]} />
          <mesh geometry={g.pivote} material={m.tapa} position={[0.72, 0, 0]} rotation={[0, 0, Math.PI / 2]} />
          <group ref={asa}>
            <mesh geometry={g.asa} material={m.asa} />
            <mesh geometry={g.agarre} material={m.agarre} position={[0, 0, -0.38]} rotation={[0, 0, Math.PI / 2]} />
          </group>
        </group>
      </group>
    </group>
  );
}

const definicion: DefinicionModelo = {
  Componente: Bateria,
  vistas: {
    inicial: { objetivo: [0, 0.98, 0], direccion: [0.56, 0.4, 0.72], distancia: 6.6 },
    // Con la tapa levantada, el encuadre sube y se abre para que quepan la tapa y las celdas.
    alterna: { objetivo: [0, 1.3, 0], direccion: [0.56, 0.42, 0.72], distancia: 8 },
    partes: {
      positivo: { objetivo: [0.6, 1.55, 0.35], direccion: [0.5, 0.6, 0.62], distancia: 4.8 },
      negativo: { objetivo: [-0.6, 1.55, 0.35], direccion: [-0.5, 0.6, 0.62], distancia: 4.8 },
      indicador: { objetivo: [0.3, 1.6, 0.35], direccion: [0.25, 0.8, 0.55], distancia: 4.6 },
      tapa: { objetivo: [0, 1.5, 0], direccion: [0.34, 0.8, 0.5], distancia: 6.2 },
      asa: { objetivo: [0, 1.45, -0.1], direccion: [0.6, 0.48, 0.64], distancia: 6.4 },
      carcasa: { objetivo: [0, 0.9, 0], direccion: [-0.62, 0.24, 0.75], distancia: 6.6 },
      celdas: { objetivo: [0, 1.25, 0], direccion: [0.34, 0.55, 0.76], distancia: 7.4 },
    },
  },
  base: { ancho: 2.32, fondo: 1.73, radio: 0.1 },
};

export default definicion;
