import type { Orden } from '../tipos.js';
import { REGLAS } from '../tipos.js';
import { aplicarOrden, estadoInicial } from '../motor/simulador.js';

// César Balladares: ejecuta el código del jugador contra un robot que gasta batería.
// Esta parte no toca la página (no usa el DOM), así que corre igual dentro de un Web Worker
// y en las pruebas automáticas.

export interface ParametrosEjecucion {
  codigo: string;
  cajas: number[];
  permitidas: string[] | null; // funciones del pedido (null = todas)
  bateria: number; // Infinity en los casos de prueba especiales
  maxOrdenes?: number;
}

export interface ErrorEjecucion {
  tipo: 'sintaxis' | 'ejecucion' | 'robot' | 'tiempo';
  mensaje: string;
  linea: number | null;
}

export interface ResultadoEjecucion {
  ordenes: Orden[];
  lineas: (number | null)[]; // línea del código que generó cada orden (para resaltarla)
  sinBateria: boolean;
  error: ErrorEjecucion | null;
}

// Detiene al robot (sin batería o demasiadas órdenes). No es un error del jugador.
class ParadaRobot extends Error {}

// El jugador pidió algo que el robot no puede hacer
class ErrorRobot extends Error {
  constructor(
    mensaje: string,
    public linea: number | null,
  ) {
    super(mensaje);
  }
}

const NOMBRE_ARCHIVO = 'jugador.js';

function lineaDelJugador(pila: string | undefined): number | null {
  const m = /jugador\.js:(\d+):\d+/.exec(pila ?? '');
  return m ? Number(m[1]) : null;
}

// El backend solo acepta números enteros en las órdenes; lo demás se manda como null y
// el simulador lo marca como "error de índice".
function entero(v: unknown): number | null {
  return typeof v === 'number' && Number.isInteger(v) ? v : null;
}

// Mensajes de JavaScript en español sencillo
export function traducirError(mensaje: string): string {
  const reglas: [RegExp, (m: RegExpExecArray) => string][] = [
    [/^(.+) is not defined$/, (m) => `${m[1]} no está definido (revisa si lo escribiste bien o si falta completar un hueco)`],
    [/^(.+) is not a function$/, (m) => `${m[1]} no es una función (revisa el nombre)`],
    [/^Unexpected end of input$/, () => 'el código termina antes de tiempo (falta cerrar un paréntesis o una llave)'],
    [/^Unexpected token '?(.+?)'?$/, (m) => `símbolo inesperado ${m[1]}`],
    [/^Invalid or unexpected token$/, () => 'símbolo no válido (¿una comilla sin cerrar?)'],
    [/^missing \) after argument list$/, () => 'falta cerrar un paréntesis )'],
    [/^Assignment to constant variable\.?$/, () => 'no puedes cambiar el valor de una constante (const)'],
    [/^Cannot read propert(?:y|ies) of (undefined|null)/, () => 'estás usando algo que no existe (undefined)'],
    [/^Maximum call stack size exceeded$/, () => 'tu función se llama a sí misma sin parar (recursión infinita)'],
    [/^Identifier '(.+)' has already been declared$/, (m) => `${m[1]} ya fue declarado antes`],
  ];
  for (const [regla, texto] of reglas) {
    const m = regla.exec(mensaje);
    if (m) return texto(m);
  }
  return mensaje;
}

// Qué paréntesis, corchetes y llaves quedaron abiertos al final del texto (ignora comillas y comentarios)
function cierresPendientes(texto: string): string {
  const pila: string[] = [];
  const pares: Record<string, string> = { '(': ')', '[': ']', '{': '}' };
  for (let n = 0; n < texto.length; n++) {
    const c = texto[n];
    const sig = texto[n + 1];
    if (c === '/' && sig === '/') {
      while (n < texto.length && texto[n] !== '\n') n++;
    } else if (c === '/' && sig === '*') {
      const fin = texto.indexOf('*/', n + 2);
      n = fin === -1 ? texto.length : fin + 1;
    } else if (c === '"' || c === "'" || c === '`') {
      for (n++; n < texto.length && texto[n] !== c; n++) {
        if (texto[n] === '\\') n++;
        else if (texto[n] === '\n' && c !== '`') break;
      }
    } else if (pares[c]) {
      pila.push(pares[c]);
    } else if (c === ')' || c === ']' || c === '}') {
      if (pila[pila.length - 1] === c) pila.pop();
    }
  }
  return pila.reverse().join('');
}

// JavaScript no dice en qué línea está un error de sintaxis, así que se busca la primera
// línea que ya rompe el código aunque se cierre y se complete lo que quedó abierto.
export function lineaDeSintaxis(codigo: string): number {
  const lineas = codigo.split('\n');
  for (let k = 1; k <= lineas.length; k++) {
    const hasta = lineas.slice(0, k).join('\n');
    try {
      new Function(`${hasta}\n0${cierresPendientes(hasta)}`);
    } catch (e) {
      if (e instanceof SyntaxError) return k;
    }
  }
  // Si solo faltaba cerrar algo, el problema se marca en la última línea con texto
  for (let k = lineas.length; k >= 1; k--) if (lineas[k - 1].trim() !== '') return k;
  return 1;
}

export function ejecutarCodigo(p: ParametrosEjecucion): ResultadoEjecucion {
  const maxOrdenes = p.maxOrdenes ?? REGLAS.maxOrdenes;
  const estado = estadoInicial(p.cajas);
  const ordenes: Orden[] = [];
  const lineas: (number | null)[] = [];
  let sinBateria = false;
  let detenido = false;
  let ultimaLinea: number | null = null;

  const registrar = (orden: Orden): number => {
    if (detenido) throw new ParadaRobot();
    ultimaLinea = lineaDelJugador(new Error().stack);

    const permitida = p.permitidas === null || p.permitidas.includes(orden.op);
    ordenes.push(orden);
    lineas.push(ultimaLinea);
    const numero = ordenes.length;

    // La orden que no alcanza con la batería se guarda igual: así el servidor ve que se pasó
    if (numero > p.bateria) {
      sinBateria = true;
      detenido = true;
      throw new ParadaRobot();
    }
    if (numero > maxOrdenes) {
      detenido = true;
      throw new ParadaRobot();
    }

    const r = permitida ? aplicarOrden(orden, estado, p.permitidas) : { error: `robot.${orden.op} no está disponible en este pedido.`, tipo: null };
    if (r.error !== null) {
      detenido = true;
      throw new ErrorRobot(`Orden ${numero}: ${r.error}`, ultimaLinea);
    }
    return numero;
  };

  const robot = {
    cantidad(): number {
      if (detenido) throw new ParadaRobot();
      if (p.permitidas !== null && !p.permitidas.includes('cantidad')) {
        throw new ErrorRobot('robot.cantidad no está disponible en este pedido.', lineaDelJugador(new Error().stack));
      }
      return p.cajas.length;
    },
    comparar(i: number, j: number): number {
      registrar({ op: 'comparar', i: entero(i) ?? undefined, j: entero(j) ?? undefined });
      return (estado.principal[i] as number) - (estado.principal[j] as number);
    },
    intercambiar(i: number, j: number): void {
      registrar({ op: 'intercambiar', i: entero(i) ?? undefined, j: entero(j) ?? undefined });
    },
    mover(origen: number, destino: number): void {
      registrar({ op: 'mover', origen: entero(origen) ?? undefined, destino: entero(destino) ?? undefined });
    },
    guardar(i: number, k: number): void {
      registrar({ op: 'guardar', i: entero(i) ?? undefined, k: entero(k) ?? undefined });
    },
    devolver(k: number, i: number): void {
      registrar({ op: 'devolver', k: entero(k) ?? undefined, i: entero(i) ?? undefined });
    },
    compararAux(k: number, j: number): number {
      registrar({ op: 'compararAux', k: entero(k) ?? undefined, j: entero(j) ?? undefined });
      return (estado.auxiliar[k] as number) - (estado.principal[j] as number);
    },
  };

  const resultado = (error: ErrorEjecucion | null): ResultadoEjecucion => ({ ordenes, lineas, sinBateria, error });

  // El código del jugador se evalúa en el ámbito global (eval indirecto) con un nombre de archivo
  // fijo, para poder leer en qué línea falló.
  const global = globalThis as unknown as { __ordenar?: (robot: unknown) => void; ordenar?: unknown };
  global.__ordenar = undefined;
  delete global.ordenar; // por si una ejecución anterior dejó su función declarada
  const fuente = `${p.codigo}\n;globalThis.__ordenar = typeof ordenar === 'function' ? ordenar : undefined;\n//# sourceURL=${NOMBRE_ARCHIVO}`;

  try {
    (0, eval)(fuente);
  } catch (e) {
    const mensaje = e instanceof Error ? e.message : String(e);
    if (e instanceof SyntaxError) {
      return resultado({ tipo: 'sintaxis', mensaje: `Error de sintaxis: ${traducirError(mensaje)}`, linea: lineaDeSintaxis(p.codigo) });
    }
    return resultado({ tipo: 'ejecucion', mensaje: traducirError(mensaje), linea: lineaDelJugador(e instanceof Error ? e.stack : undefined) });
  }

  const ordenar = (globalThis as unknown as { __ordenar?: (robot: unknown) => void }).__ordenar;
  global.__ordenar = undefined;
  delete global.ordenar;
  if (typeof ordenar !== 'function') {
    return resultado({ tipo: 'ejecucion', mensaje: 'Tu código debe definir la función ordenar(robot).', linea: null });
  }

  try {
    ordenar(robot);
  } catch (e) {
    if (e instanceof ParadaRobot) return resultado(null);
    if (e instanceof ErrorRobot) return resultado({ tipo: 'robot', mensaje: e.message, linea: e.linea });
    const mensaje = e instanceof Error ? e.message : String(e);
    return resultado({
      tipo: 'ejecucion',
      mensaje: traducirError(mensaje),
      linea: lineaDelJugador(e instanceof Error ? e.stack : undefined) ?? ultimaLinea,
    });
  }

  return resultado(null);
}
