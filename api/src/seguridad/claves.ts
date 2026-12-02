import { randomBytes, scrypt, timingSafeEqual } from 'node:crypto';

// Contraseñas con hash scrypt (incluido en Node, sin dependencias nativas). La base nunca guarda
// la contraseña: guarda «scrypt$N$r$p$sal$hash» (control 1).

const N = 32_768;
const R = 8;
const P = 1;
const LARGO = 64;

function derivar(clave: string, sal: Buffer, n: number, r: number, p: number): Promise<Buffer> {
  return new Promise((resolver, rechazar) => {
    scrypt(clave.normalize('NFKC'), sal, LARGO, { N: n, r, p, maxmem: 256 * n * r }, (error, hash) =>
      error ? rechazar(error) : resolver(hash),
    );
  });
}

export async function crearHash(clave: string): Promise<string> {
  const sal = randomBytes(16);
  const hash = await derivar(clave, sal, N, R, P);
  return ['scrypt', N, R, P, sal.toString('base64'), hash.toString('base64')].join('$');
}

export async function verificarClave(clave: string, guardado: string): Promise<boolean> {
  const [esquema, n, r, p, sal, hash] = guardado.split('$');
  if (esquema !== 'scrypt' || !n || !r || !p || !sal || !hash) return false;
  const esperado = Buffer.from(hash, 'base64');
  const calculado = await derivar(clave, Buffer.from(sal, 'base64'), Number(n), Number(r), Number(p));
  return esperado.length === calculado.length && timingSafeEqual(esperado, calculado);
}
