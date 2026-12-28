// The robot programming interface. One table drives the runtime, the code editor's
// autocomplete, the Blockly blocks and the help panel. Every function exists with a
// Portuguese, an English and a Spanish name.
export const API = [
  { key: 'forward', pt: 'frente', en: 'forward', es: 'adelante', args: ['vel=50'], group: 'move',
    doc: { pt: 'Anda para frente (velocidade de -100 a 100).', en: 'Drive forward (speed -100 to 100).', es: 'Avanza (velocidad de -100 a 100).' } },
  { key: 'backward', pt: 'tras', en: 'backward', es: 'atras', args: ['vel=50'], group: 'move',
    doc: { pt: 'Anda para trás.', en: 'Drive backward.', es: 'Retrocede.' } },
  { key: 'turnLeft', pt: 'girarEsquerda', en: 'turnLeft', es: 'girarIzquierda', args: ['vel=50'], group: 'move',
    doc: { pt: 'Gira no lugar para a esquerda.', en: 'Spin left in place.', es: 'Gira a la izquierda en el sitio.' } },
  { key: 'turnRight', pt: 'girarDireita', en: 'turnRight', es: 'girarDerecha', args: ['vel=50'], group: 'move',
    doc: { pt: 'Gira no lugar para a direita.', en: 'Spin right in place.', es: 'Gira a la derecha en el sitio.' } },
  { key: 'stop', pt: 'parar', en: 'stop', es: 'detener', args: [], group: 'move',
    doc: { pt: 'Para todos os motores.', en: 'Stop all motors.', es: 'Detiene todos los motores.' } },
  { key: 'motors', pt: 'motores', en: 'motors', es: 'motores', args: ['esquerda', 'direita'], group: 'move',
    doc: { pt: 'Define a velocidade das rodas da esquerda e da direita.', en: 'Set left and right wheel speeds.', es: 'Define la velocidad de las ruedas izquierda y derecha.' } },
  { key: 'motor', pt: 'motor', en: 'motor', es: 'motor', args: ['porta', 'vel'], group: 'move',
    doc: { pt: 'Velocidade de um motor pela porta (ex.: "M1").', en: 'Speed of one motor by port (e.g. "M1").', es: 'Velocidad de un motor por puerto (ej.: "M1").' } },
  { key: 'turnDegrees', pt: 'girarGraus', en: 'turnDegrees', es: 'girarGrados', args: ['graus', 'vel=40'], group: 'move', blocking: true,
    doc: { pt: 'Gira usando o giroscópio. Positivo vira à direita.', en: 'Turn using the gyro. Positive turns right.', es: 'Gira usando el giroscopio. Positivo gira a la derecha.' } },
  { key: 'driveCm', pt: 'andarCm', en: 'driveCm', es: 'avanzarCm', args: ['cm', 'vel=50'], group: 'move', blocking: true,
    doc: { pt: 'Anda a distância pedida (negativo vai para trás).', en: 'Drive a distance (negative goes back).', es: 'Avanza la distancia pedida (negativo retrocede).' } },
  { key: 'servo', pt: 'servo', en: 'servo', es: 'servo', args: ['porta', 'angulo'], group: 'arm',
    doc: { pt: 'Move um servo (garra, braço) para o ângulo.', en: 'Move a servo (claw, arm) to an angle.', es: 'Mueve un servo (garra, brazo) al ángulo.' } },
  { key: 'distance', pt: 'distancia', en: 'distance', es: 'distancia', args: ['porta=1'], group: 'sense', returns: 'number',
    doc: { pt: 'Distância em cm (999 quando não vê nada).', en: 'Distance in cm (999 when nothing is seen).', es: 'Distancia en cm (999 si no ve nada).' } },
  { key: 'color', pt: 'cor', en: 'color', es: 'colorEs', args: ['porta=1'], group: 'sense', returns: 'string',
    doc: { pt: 'Nome da cor vista: "preto", "branco", "verde"...', en: 'Name of the colour seen: "black", "white", "green"...', es: 'Nombre del color: "negro", "blanco", "verde"...' } },
  { key: 'light', pt: 'luz', en: 'light', es: 'luz', args: ['porta=1'], group: 'sense', returns: 'number',
    doc: { pt: 'Claridade de 0 (escuro) a 100 (claro).', en: 'Brightness from 0 (dark) to 100 (bright).', es: 'Brillo de 0 (oscuro) a 100 (claro).' } },
  { key: 'rgb', pt: 'rgb', en: 'rgb', es: 'rgb', args: ['porta=1'], group: 'sense', returns: 'list',
    doc: { pt: 'Lista [vermelho, verde, azul] de 0 a 255.', en: 'List [red, green, blue] from 0 to 255.', es: 'Lista [rojo, verde, azul] de 0 a 255.' } },
  { key: 'touch', pt: 'toque', en: 'touch', es: 'tacto', args: ['porta=1'], group: 'sense', returns: 'bool',
    doc: { pt: 'Verdadeiro quando o sensor de toque encosta em algo.', en: 'True while the touch sensor is pressed.', es: 'Verdadero cuando el sensor de tacto toca algo.' } },
  { key: 'encoder', pt: 'encoder', en: 'encoder', es: 'encoder', args: ['porta'], group: 'sense', returns: 'number',
    doc: { pt: 'Quanto a roda girou, em graus.', en: 'How far the wheel turned, in degrees.', es: 'Cuánto giró la rueda, en grados.' } },
  { key: 'resetEncoders', pt: 'zerarEncoders', en: 'resetEncoders', es: 'reiniciarEncoders', args: [], group: 'sense',
    doc: { pt: 'Zera os encoders e a distância percorrida.', en: 'Reset encoders and travelled distance.', es: 'Reinicia los encoders y la distancia recorrida.' } },
  { key: 'gyro', pt: 'giroscopio', en: 'gyro', es: 'giroscopio', args: [], group: 'sense', returns: 'number',
    doc: { pt: 'Direção do robô de 0 a 360 graus (cresce virando à direita).', en: 'Robot heading 0 to 360 degrees (grows turning right).', es: 'Dirección del robot de 0 a 360 grados.' } },
  { key: 'tilt', pt: 'inclinacao', en: 'tilt', es: 'inclinacion', args: [], group: 'sense', returns: 'number',
    doc: { pt: 'Inclinação para frente/trás em graus (rampas).', en: 'Pitch in degrees (ramps).', es: 'Inclinación en grados (rampas).' } },
  { key: 'remoteConnected', pt: 'remotoConectado', en: 'remoteConnected', es: 'remotoConectado', args: [], group: 'remote', returns: 'bool',
    doc: { pt: 'Verdadeiro quando um celular está conectado como controle remoto.', en: 'True while a phone is connected as a remote control.', es: 'Verdadero cuando un celular está conectado como control remoto.' } },
  { key: 'remoteX', pt: 'remotoX', en: 'remoteX', es: 'remotoX', args: [], group: 'remote', returns: 'number',
    doc: { pt: 'Joystick ou inclinação do celular para os lados, de -100 (esquerda) a 100 (direita).', en: 'Phone joystick or sideways tilt, -100 (left) to 100 (right).', es: 'Joystick o inclinación lateral del celular, de -100 a 100.' } },
  { key: 'remoteY', pt: 'remotoY', en: 'remoteY', es: 'remotoY', args: [], group: 'remote', returns: 'number',
    doc: { pt: 'Joystick ou inclinação do celular para frente/trás, de -100 (trás) a 100 (frente).', en: 'Phone joystick or forward tilt, -100 (back) to 100 (forward).', es: 'Joystick o inclinación adelante/atrás, de -100 a 100.' } },
  { key: 'remoteButton', pt: 'botaoRemoto', en: 'remoteButton', es: 'botonRemoto', args: ['botao="A"'], group: 'remote', returns: 'bool',
    doc: { pt: 'Verdadeiro enquanto o botão (A, B, C ou D) do celular está apertado.', en: 'True while the phone button (A, B, C or D) is held.', es: 'Verdadero mientras el botón (A, B, C o D) está presionado.' } },
  { key: 'remoteValue', pt: 'valorRemoto', en: 'remoteValue', es: 'valorRemoto', args: ['nome'], group: 'remote', returns: 'number',
    doc: { pt: 'Outro valor enviado pelo celular: "velocidade", "inclinacaoX", "inclinacaoY", "chacoalhar" ou um nome seu.', en: 'Another value sent by the phone: "speed", "tiltX", "tiltY", "shake" or a name of your own.', es: 'Otro valor del celular: "velocidad", "inclinacionX", "inclinacionY", "agitar" o un nombre propio.' } },
  { key: 'time', pt: 'tempo', en: 'time', es: 'tiempo', args: [], group: 'control', returns: 'number',
    doc: { pt: 'Segundos desde o início.', en: 'Seconds since the start.', es: 'Segundos desde el inicio.' } },
  { key: 'wait', pt: 'esperar', en: 'wait', es: 'esperar', args: ['ms'], group: 'control', blocking: true,
    doc: { pt: 'Espera em milissegundos.', en: 'Wait in milliseconds.', es: 'Espera en milisegundos.' } },
  { key: 'print', pt: 'escrever', en: 'log', es: 'escribir', args: ['texto'], group: 'control',
    doc: { pt: 'Mostra uma mensagem no console.', en: 'Show a message in the console.', es: 'Muestra un mensaje en la consola.' } },
  { key: 'randomInt', pt: 'aleatorio', en: 'randomInt', es: 'azar', args: ['min', 'max'], group: 'control', returns: 'number',
    doc: { pt: 'Número inteiro sorteado entre min e max.', en: 'Random integer between min and max.', es: 'Entero al azar entre min y max.' } },
  { key: 'beep', pt: 'bip', en: 'beep', es: 'pitido', args: ['freq=880', 'ms=150'], group: 'control',
    doc: { pt: 'Toca um som.', en: 'Play a sound.', es: 'Toca un sonido.' } },
  { key: 'led', pt: 'led', en: 'led', es: 'led', args: ['cor'], group: 'control',
    doc: { pt: 'Acende os LEDs do robô com uma cor ("vermelho", "#00ff00"...).', en: 'Light the robot LEDs ("red", "#00ff00"...).', es: 'Enciende los LEDs del robot.' } },
  { key: 'reportVictim', pt: 'sinalizarVitima', en: 'reportVictim', es: 'reportarVictima', args: [], group: 'control',
    doc: { pt: 'Avisa que há uma vítima ao lado (Rescue Maze).', en: 'Report a victim next to the robot (Rescue Maze).', es: 'Avisa que hay una víctima al lado (Rescue Maze).' } }
];

export const API_BY_KEY = Object.fromEntries(API.map(a => [a.key, a]));

const COLOR_EN = { preto: 'black', branco: 'white', cinza: 'gray', vermelho: 'red', laranja: 'orange', amarelo: 'yellow', verde: 'green', azul: 'blue', roxo: 'purple', negro: 'black', blanco: 'white', gris: 'gray', rojo: 'red', naranja: 'orange', amarillo: 'yellow', morado: 'purple' };
const COLOR_HEX = { black: '#111111', white: '#ffffff', gray: '#9aa0a6', red: '#ff3b3b', orange: '#ff9f1c', yellow: '#ffe14d', green: '#2bd96b', blue: '#3b82ff', purple: '#b06bff' };
const COLOR_PT = { none: 'nenhuma', black: 'preto', white: 'branco', gray: 'cinza', red: 'vermelho', orange: 'laranja', yellow: 'amarelo', green: 'verde', blue: 'azul', purple: 'roxo' };
const COLOR_ES = { none: 'ninguno', black: 'negro', white: 'blanco', gray: 'gris', red: 'rojo', orange: 'naranja', yellow: 'amarillo', green: 'verde', blue: 'azul', purple: 'morado' };

export function ledColor(v) {
  if (v == null || v === false) return null;
  const s = String(v).trim().toLowerCase();
  if (/^#[0-9a-f]{3,6}$/.test(s)) return s;
  const en = COLOR_EN[s] || s;
  return COLOR_HEX[en] || null;
}

const REMOTE_ALIAS = { velocidade: 'speed', velocidad: 'speed', inclinacaox: 'tiltX', inclinacionx: 'tiltX', tiltx: 'tiltX', inclinacaoy: 'tiltY', inclinaciony: 'tiltY', tilty: 'tiltY', chacoalhar: 'shake', agitar: 'shake' };

// Seeded random numbers so matches are repeatable.
export function seeded(seed) {
  let a = seed >>> 0 || 1;
  return () => { a |= 0; a = (a + 0x6D2B79F5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}

// ctx: { snap(), info, setMotor(port, v), setServo(port, a), wait(ms), nextTick(), print(text), beep(f, ms), led(c), report(), random() }
export function createRobotApi(ctx) {
  const info = ctx.info;
  const num = (v, d) => { const n = Number(v); return Number.isFinite(n) ? n : d; };
  const portOf = (list, p, kind) => {
    if (p === undefined || p === null) p = 1;
    if (typeof p === 'number' || /^\d+$/.test(String(p))) {
      const port = list[Number(p) - 1];
      if (!port) throw new Error(`${kind} ${p}?`);
      return port;
    }
    const s = String(p);
    if (!list.includes(s)) throw new Error(`${kind} "${s}"?`);
    return s;
  };
  const wheels = info.wheels;
  const motors = (l, r) => {
    l = num(l, 0); r = num(r, 0);
    for (const w of wheels) ctx.setMotor(w.port, w.side === 'right' ? r : w.side === 'left' ? l : (l + r) / 2);
  };
  const sensor = (kind, list, p) => ctx.snap().sensors[portOf(list, p, kind)];
  const encBase = {};
  let odoBase = 0;
  const odo = () => ctx.snap().odo - odoBase;

  const impl = {
    forward: (v = 50) => motors(v, v),
    backward: (v = 50) => motors(-v, -v),
    turnLeft: (v = 50) => motors(-v, v),
    turnRight: (v = 50) => motors(v, -v),
    stop: () => motors(0, 0),
    motors,
    motor: (p, v) => ctx.setMotor(portOf(wheels.map(w => w.port), p, 'motor'), num(v, 0)),
    servo: (p, a) => ctx.setServo(portOf(info.servo, p, 'servo'), num(a, 0)),
    distance: (p) => sensor('distance', info.distance, p),
    color: (p) => { const s = sensor('color', info.color, p); return s.name === 'none' ? 'none' : s.name; },
    light: (p) => sensor('color', info.color, p).light,
    rgb: (p) => sensor('color', info.color, p).rgb.slice(),
    touch: (p) => !!sensor('touch', info.touch, p),
    encoder: (p) => { const port = portOf(wheels.map(w => w.port), p, 'motor'); return Math.round((ctx.snap().enc[port] - (encBase[port] || 0)) * 10) / 10; },
    resetEncoders: () => { const s = ctx.snap(); for (const k in s.enc) encBase[k] = s.enc[k]; odoBase = s.odo; },
    gyro: () => ctx.snap().gyro,
    tilt: () => ctx.snap().tilt,
    remoteConnected: () => !!ctx.snap().remote?.on,
    remoteX: () => num(ctx.snap().remote?.x, 0),
    remoteY: () => num(ctx.snap().remote?.y, 0),
    remoteButton: (b = 'A') => !!ctx.snap().remote?.b?.[String(b).trim().toUpperCase()],
    remoteValue: (name) => {
      const r = ctx.snap().remote || {};
      const k = REMOTE_ALIAS[String(name).trim().toLowerCase()] || String(name);
      return num(r.v?.[k], 0);
    },
    time: () => ctx.snap().t,
    wait: (ms) => ctx.wait(num(ms, 0)),
    print: (...a) => ctx.print(a.map(x => typeof x === 'string' ? x : JSON.stringify(x)).join(' ')),
    randomInt: (a, b) => { a = Math.ceil(num(a, 0)); b = Math.floor(num(b, 100)); return a + Math.floor(ctx.random() * (b - a + 1)); },
    beep: (f = 880, ms = 150) => ctx.beep(num(f, 880), num(ms, 150)),
    led: (c) => ctx.led(ledColor(c)),
    reportVictim: () => ctx.report('victim'),
    async turnDegrees(deg, v = 40) {
      deg = num(deg, 90); v = Math.abs(num(v, 40));
      const start = ctx.snap().gyro;
      const target = Math.abs(deg);
      const turned = () => { let d = ctx.snap().gyro - start; d = ((d + 540) % 360) - 180; return deg >= 0 ? d : -d; };
      let guard = 0;
      // keep a running count so turns larger than 180 degrees work
      let total = 0, last = 0;
      while (total < target - 1 && guard < 6000) {
        guard++;
        const remain = target - total;
        const speed = Math.max(12, Math.min(v, remain * 1.2));
        deg >= 0 ? motors(speed, -speed) : motors(-speed, speed);
        await ctx.nextTick();
        const now = turned();
        let step = now - last; if (step < -180) step += 360; if (step > 180) step -= 360;
        total += step; last = now;
      }
      motors(0, 0);
    },
    async driveCm(cm, v = 50) {
      cm = num(cm, 10); v = Math.abs(num(v, 50));
      const start = odo();
      let guard = 0;
      while (Math.abs(odo() - start) < Math.abs(cm) - 0.3 && guard < 12000) {
        guard++;
        const remain = Math.abs(cm) - Math.abs(odo() - start);
        const s = Math.max(15, Math.min(v, remain * 6));
        cm >= 0 ? motors(s, s) : motors(-s, -s);
        await ctx.nextTick();
      }
      motors(0, 0);
    }
  };

  const names = {};
  for (const a of API) {
    const f = impl[a.key];
    names[a.pt] = f; names[a.en] = f; names[a.es] = f;
  }
  // colour names by language
  names.cor = (p) => COLOR_PT[impl.color(p)] || impl.color(p);
  names.color = (p) => impl.color(p);
  names.colorEs = (p) => COLOR_ES[impl.color(p)] || impl.color(p);
  names.print = impl.print;
  const obj = Object.freeze({ ...names });
  names.robo = obj; names.robot = obj;
  return names;
}
