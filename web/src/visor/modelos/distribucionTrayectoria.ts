// Recorrido de la correa de distribución: una curva cerrada que abraza poleas en el plano xy y se
// recorre en sentido antihorario. Sin three.js: son cuentas puras y se pueden probar aparte.

/** Polea sobre la línea de paso de la correa. `signo` 1: queda dentro del lazo (piñones, contra los
 * dientes); −1: queda afuera y empuja el lomo liso (tensor y polea guía). */
export interface Circulo {
  x: number;
  y: number;
  radio: number;
  signo: 1 | -1;
}

interface Recta {
  tipo: 'recta';
  x: number;
  y: number;
  nx: number;
  ny: number;
  largo: number;
}

interface Arco {
  tipo: 'arco';
  circulo: Circulo;
  /** Ángulo del punto de llegada, medido desde el centro de la polea. */
  inicio: number;
  largo: number;
}

type Tramo = (Recta | Arco) & { desde: number };

export interface Trayectoria {
  largo: number;
  tramos: Tramo[];
  /** Por polea: dónde empieza su arco (s) y el ángulo de llegada, para sincronizar los dientes. */
  arcos: { desde: number; inicio: number }[];
}

export interface PuntoCorrea {
  x: number;
  y: number;
  /** Normal hacia afuera del lazo, del lado del lomo. */
  nx: number;
  ny: number;
}

const VUELTA = Math.PI * 2;
const modulo = (valor: number, base: number) => ((valor % base) + base) % base;

/**
 * Tangente de A hacia B. Con n la normal hacia afuera, el punto de salida es A + ρA·n y el de llegada
 * B + ρB·n (ρ = signo·radio). Para que sea tangente, (B − A)·n = ρA − ρB; de las dos soluciones queda
 * la que avanza de A hacia B con el lazo a la izquierda.
 */
function tangente(a: Circulo, b: Circulo) {
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const distancia = Math.hypot(dx, dy);
  const rhoA = a.signo * a.radio;
  const rhoB = b.signo * b.radio;
  const phi = Math.atan2(dy, dx) - Math.acos((rhoA - rhoB) / distancia);
  const nx = Math.cos(phi);
  const ny = Math.sin(phi);
  return { phi, nx, ny, x0: a.x + rhoA * nx, y0: a.y + rhoA * ny, x1: b.x + rhoB * nx, y1: b.y + rhoB * ny };
}

/** El recorrido empieza al salir de la primera polea. */
export function trazar(circulos: Circulo[]): Trayectoria {
  const n = circulos.length;
  const tangentes = circulos.map((circulo, i) => tangente(circulo, circulos[(i + 1) % n]!));
  const tramos: Tramo[] = [];
  const arcos: Trayectoria['arcos'] = new Array(n);
  let s = 0;
  for (let i = 0; i < n; i++) {
    const recta = tangentes[i]!;
    const largoRecta = Math.hypot(recta.x1 - recta.x0, recta.y1 - recta.y0);
    tramos.push({ tipo: 'recta', x: recta.x0, y: recta.y0, nx: recta.nx, ny: recta.ny, largo: largoRecta, desde: s });
    s += largoRecta;

    const j = (i + 1) % n;
    const polea = circulos[j]!;
    const salida = tangentes[j]!;
    // Ángulo del punto de la correa visto desde el centro: el de la normal, o el opuesto si la polea va afuera.
    const llegada = recta.phi + (polea.signo > 0 ? 0 : Math.PI);
    const partida = salida.phi + (polea.signo > 0 ? 0 : Math.PI);
    const barrido = polea.signo > 0 ? modulo(partida - llegada, VUELTA) : modulo(llegada - partida, VUELTA);
    const largoArco = barrido * polea.radio;
    arcos[j] = { desde: s, inicio: llegada };
    tramos.push({ tipo: 'arco', circulo: polea, inicio: llegada, largo: largoArco, desde: s });
    s += largoArco;
  }
  return { largo: s, tramos, arcos };
}

/** Punto de la línea de paso a una distancia s del inicio, con su normal hacia afuera. */
export function puntoEn(trayectoria: Trayectoria, s: number, salida: PuntoCorrea): PuntoCorrea {
  const distancia = modulo(s, trayectoria.largo);
  let tramo = trayectoria.tramos[trayectoria.tramos.length - 1]!;
  for (const candidato of trayectoria.tramos) {
    if (distancia < candidato.desde + candidato.largo) {
      tramo = candidato;
      break;
    }
  }
  const avance = distancia - tramo.desde;
  if (tramo.tipo === 'recta') {
    // La dirección de avance es la normal girada 90°: (−ny, nx).
    salida.x = tramo.x - tramo.ny * avance;
    salida.y = tramo.y + tramo.nx * avance;
    salida.nx = tramo.nx;
    salida.ny = tramo.ny;
  } else {
    const { circulo } = tramo;
    const angulo = tramo.inicio + (circulo.signo * avance) / circulo.radio;
    const cx = Math.cos(angulo);
    const cy = Math.sin(angulo);
    salida.x = circulo.x + circulo.radio * cx;
    salida.y = circulo.y + circulo.radio * cy;
    salida.nx = circulo.signo * cx;
    salida.ny = circulo.signo * cy;
  }
  return salida;
}
