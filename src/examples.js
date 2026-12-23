// Example programs, one per ready-made robot, in every language.
const num = (n) => ({ shadow: { type: 'math_number', fields: { NUM: n } } });
const colorIs = (port, color) => ({ block: { type: 'rf_color_is', fields: { PORT: port, COLOR: color } } });
const not = (b) => ({ block: { type: 'logic_negate', inputs: { BOOL: b } } });
const and = (a, b) => ({ block: { type: 'logic_operation', fields: { OP: 'AND' }, inputs: { A: a, B: b } } });
const or = (a, b) => ({ block: { type: 'logic_operation', fields: { OP: 'OR' }, inputs: { A: a, B: b } } });
const motors = (l, r, next) => ({ block: { type: 'rf_motors', inputs: { L: num(l), R: num(r) }, ...(next ? { next } : {}) } });
const forward = (v, next) => ({ block: { type: 'rf_forward', inputs: { SPEED: num(v) }, ...(next ? { next } : {}) } });
const backward = (v, next) => ({ block: { type: 'rf_backward', inputs: { SPEED: num(v) }, ...(next ? { next } : {}) } });
const wait = (ms, next) => ({ block: { type: 'rf_wait', inputs: { MS: num(ms) }, ...(next ? { next } : {}) } });
const turnDeg = (d, v, next) => ({ block: { type: 'rf_turn_degrees', inputs: { DEG: num(d), SPEED: num(v) }, ...(next ? { next } : {}) } });
const turnRight = (v) => ({ block: { type: 'rf_turn_right', inputs: { SPEED: num(v) } } });
const distLess = (port, cm) => ({ block: { type: 'logic_compare', fields: { OP: 'LT' }, inputs: { A: { block: { type: 'rf_distance', fields: { PORT: port } } }, B: { block: { type: 'math_number', fields: { NUM: cm } } } } } });
const forever = (body) => ({ blocks: { languageVersion: 0, blocks: [{ type: 'rf_forever', x: 30, y: 30, inputs: { DO: body } }] } });

const lineBlocks = forever({
  block: {
    type: 'controls_if', extraState: { elseIfCount: 1, hasElse: true },
    inputs: {
      IF0: and(colorIs(1, 'preto'), not(colorIs(2, 'preto'))), DO0: motors(-5, 40),
      IF1: and(colorIs(2, 'preto'), not(colorIs(1, 'preto'))), DO1: motors(40, -5),
      ELSE: forward(40)
    }
  }
});

const sumoBlocks = forever({
  block: {
    type: 'controls_if', extraState: { elseIfCount: 1, hasElse: true },
    inputs: {
      IF0: or(colorIs(1, 'branco'), colorIs(2, 'branco')),
      DO0: backward(70, wait(350, turnDeg(130, 60))),
      IF1: distLess(1, 90), DO1: forward(100),
      ELSE: turnRight(35)
    }
  }
});

// ---- phone remote (CapForge app or phone browser) ----
const rb = (type, fields) => ({ block: { type, ...(fields ? { fields } : {}) } });
const arith = (op, a, b) => ({ block: { type: 'math_arithmetic', fields: { OP: op }, inputs: { A: a, B: b } } });
const cmp = (op, a, b) => ({ block: { type: 'logic_compare', fields: { OP: op }, inputs: { A: a, B: b } } });
const n = (v) => ({ block: { type: 'math_number', fields: { NUM: v } } });
const motorsV = (l, r, next) => ({ block: { type: 'rf_motors', inputs: { L: l, R: r }, ...(next ? { next } : {}) } });
const servoTo = (port, a, next) => ({ block: { type: 'rf_servo', fields: { PORT: port }, inputs: { ANGLE: num(a) }, ...(next ? { next } : {}) } });
const ifThen = (cond, body, next) => ({ block: { type: 'controls_if', inputs: { IF0: cond, DO0: body }, ...(next ? { next } : {}) } });
const X = rb('rf_remote_x'), Y = rb('rf_remote_y');
const remoteBlocks = forever({
  block: {
    type: 'controls_if', extraState: { elseIfCount: 1, hasElse: true },
    inputs: {
      IF0: { block: { type: 'logic_negate', inputs: { BOOL: rb('rf_remote_connected') } } },
      DO0: { block: { type: 'rf_stop' } },
      // the distance sensor brakes: going forward with something closer than 8 cm only turns
      IF1: and(distLess(1, 8), cmp('GT', Y, n(0))),
      DO1: motorsV(arith('DIVIDE', X, n(2)), arith('MINUS', n(0), arith('DIVIDE', X, n(2)))),
      ELSE: motorsV(arith('ADD', Y, arith('DIVIDE', X, n(2))), arith('MINUS', Y, arith('DIVIDE', X, n(2))))
    },
    next: ifThen(rb('rf_remote_button', { BTN: 'A' }), servoTo('S2', 40, servoTo('S3', 40)),
      ifThen(rb('rf_remote_button', { BTN: 'B' }), servoTo('S2', -20, servoTo('S3', -20)),
        ifThen(rb('rf_remote_button', { BTN: 'C' }), servoTo('S1', 50),
          ifThen(rb('rf_remote_button', { BTN: 'D' }), servoTo('S1', 0), wait(20)))))
  }
});

export const EXAMPLES = [
  {
    id: 'line', preset: 'line',
    title: { en: 'Line follower (2 colour sensors)', pt: 'Seguidor de linha (2 sensores de cor)', es: 'Seguidor de línea (2 sensores de color)' },
    blocks: lineBlocks,
    code: {
      javascript: `// Line follower: sensor 1 is on the left, sensor 2 on the right.
const speed = 40;
while (true) {
  const left = cor(1), right = cor(2);
  if (left == "preto" && right != "preto") {
    motores(-5, speed);          // line under the left sensor: turn left
  } else if (right == "preto" && left != "preto") {
    motores(speed, -5);          // line under the right sensor: turn right
  } else {
    frente(speed);
  }
}
`,
      python: `# Seguidor de linha: sensor 1 na esquerda, sensor 2 na direita.
velocidade = 40

while True:
    esquerda = cor(1)
    direita = cor(2)
    if esquerda == "preto" and direita != "preto":
        motores(-5, velocidade)      # linha no sensor esquerdo: vira à esquerda
    elif direita == "preto" and esquerda != "preto":
        motores(velocidade, -5)      # linha no sensor direito: vira à direita
    else:
        frente(velocidade)
`,
      portugol: `programa {
  // Seguidor de linha: sensor 1 na esquerda, sensor 2 na direita.
  funcao inicio() {
    inteiro velocidade = 40
    cadeia esq, dir
    enquanto (verdadeiro) {
      esq = cor(1)
      dir = cor(2)
      se (esq == "preto" e dir != "preto") {
        motores(-5, velocidade)
      } senao se (dir == "preto" e esq != "preto") {
        motores(velocidade, -5)
      } senao {
        frente(velocidade)
      }
    }
  }
}
`
    }
  },
  {
    id: 'sumo', preset: 'sumo',
    title: { en: 'Sumo: search, attack, stay inside', pt: 'Sumô: procurar, atacar, não cair', es: 'Sumo: buscar, atacar, no caer' },
    blocks: sumoBlocks,
    code: {
      javascript: `// Sumo: the colour sensors see the white edge of the ring.
while (true) {
  if (cor(1) == "branco" || cor(2) == "branco") {
    tras(70);
    esperar(350);
    girarGraus(130, 60);
  } else if (distancia(1) < 90) {
    frente(100);                 // opponent ahead: attack
  } else {
    girarDireita(35);            // search
  }
}
`,
      python: `# Sumô: os sensores de cor veem a borda branca do ringue.
while True:
    if cor(1) == "branco" or cor(2) == "branco":
        tras(70)
        esperar(350)
        girarGraus(130, 60)
    elif distancia(1) < 90:
        frente(100)        # adversário à frente: ataca
    else:
        girarDireita(35)   # procurando
`,
      portugol: `programa {
  funcao inicio() {
    enquanto (verdadeiro) {
      se (cor(1) == "branco" ou cor(2) == "branco") {
        tras(70)
        esperar(350)
        girarGraus(130, 60)
      } senao se (distancia(1) < 90) {
        frente(100)
      } senao {
        girarDireita(35)
      }
    }
  }
}
`
    }
  },
  {
    id: 'minisumo', preset: 'minisumo',
    title: { en: 'Mini sumo', pt: 'Mini sumô', es: 'Minisumo' },
    blocks: sumoBlocks,
    code: null
  },
  {
    id: 'gripper', preset: 'gripper',
    title: { en: 'Gripper: grab and carry', pt: 'Garra: pegar e levar', es: 'Garra: agarrar y llevar' },
    blocks: null,
    code: {
      javascript: `// Gripper: S1 lifts the arm (positive = up), S2 and S3 open the claws (positive = open).
function abrir() { servo("S2", 40); servo("S3", 40); esperar(400); }
function fechar() { servo("S2", -20); servo("S3", -20); esperar(500); }

servo("S1", 0);
abrir();
while (distancia(1) > 6) {        // drive until something is close
  frente(30);
}
parar();
andarCm(5, 25);
fechar();
servo("S1", 45);                  // lift
esperar(600);
girarGraus(180);
andarCm(40);
servo("S1", 0);
esperar(500);
abrir();
tras(30);
esperar(800);
parar();
`,
      python: `# Garra: S1 levanta o braço (positivo = sobe), S2 e S3 abrem as garras (positivo = abre).
def abrir():
    servo("S2", 40)
    servo("S3", 40)
    esperar(400)

def fechar():
    servo("S2", -20)
    servo("S3", -20)
    esperar(500)

servo("S1", 0)
abrir()
while distancia(1) > 6:
    frente(30)
parar()
andarCm(5, 25)
fechar()
servo("S1", 45)
esperar(600)
girarGraus(180)
andarCm(40)
servo("S1", 0)
esperar(500)
abrir()
tras(30)
esperar(800)
parar()
`,
      portugol: `programa {
  funcao abrir() {
    servo("S2", 40)
    servo("S3", 40)
    esperar(400)
  }
  funcao fechar() {
    servo("S2", -20)
    servo("S3", -20)
    esperar(500)
  }
  funcao inicio() {
    servo("S1", 0)
    abrir()
    enquanto (distancia(1) > 6) {
      frente(30)
    }
    parar()
    andarCm(5, 25)
    fechar()
    servo("S1", 45)
    esperar(600)
    girarGraus(180)
    andarCm(40)
    servo("S1", 0)
    esperar(500)
    abrir()
    tras(30)
    esperar(800)
    parar()
  }
}
`
    }
  },
  {
    id: 'remote', preset: 'gripper',
    title: { en: 'Phone remote (CapForge app): drive and grab', pt: 'Controle pelo celular (app CapForge): dirigir e pegar', es: 'Control por celular (app CapForge): manejar y agarrar' },
    blocks: remoteBlocks,
    code: {
      javascript: `// Phone remote: open the RoboForge Remote app (CapForge Studio) or the phone page and type
// the code shown by the controller button. Joystick or tilt drives, the speed bar limits speed.
// A opens the claw, B closes it, C lifts the arm, D lowers it.
// The distance sensor brakes: with something closer than 8 cm the robot only turns.
while (true) {
  if (!remotoConectado()) {
    parar();
  } else {
    const limite = valorRemoto("velocidade") || 60;
    let v = remotoY() * limite / 100;
    const g = remotoX() * limite / 100;
    if (v > 0 && distancia(1) < 8) v = 0;
    motores(v + g / 2, v - g / 2);
    if (botaoRemoto("A")) { servo("S2", 40); servo("S3", 40); }
    if (botaoRemoto("B")) { servo("S2", -20); servo("S3", -20); }
    if (botaoRemoto("C")) servo("S1", 50);
    if (botaoRemoto("D")) servo("S1", 0);
    if (valorRemoto("chacoalhar") > 50) bip();   // shake the phone to honk
  }
  esperar(20);
}
`,
      python: `# Controle pelo celular: abra o app RoboForge Remote (CapForge Studio) ou a página do celular
# e digite o código do botão do controle. Joystick ou inclinação dirige, a barra limita a velocidade.
# A abre a garra, B fecha, C levanta o braço, D abaixa.
# O sensor de distância freia: com algo a menos de 8 cm o robô só gira.
while True:
    if not remotoConectado():
        parar()
    else:
        limite = valorRemoto("velocidade")
        if limite == 0:
            limite = 60
        v = remotoY() * limite / 100
        g = remotoX() * limite / 100
        if v > 0 and distancia(1) < 8:
            v = 0
        motores(v + g / 2, v - g / 2)
        if botaoRemoto("A"):
            servo("S2", 40)
            servo("S3", 40)
        if botaoRemoto("B"):
            servo("S2", -20)
            servo("S3", -20)
        if botaoRemoto("C"):
            servo("S1", 50)
        if botaoRemoto("D"):
            servo("S1", 0)
        if valorRemoto("chacoalhar") > 50:
            bip()
    esperar(20)
`,
      portugol: `programa {
  // Controle pelo celular (app RoboForge Remote do CapForge Studio ou página do celular).
  // A abre a garra, B fecha, C levanta o braço, D abaixa. O sensor de distância freia.
  funcao inicio() {
    enquanto (verdadeiro) {
      se (nao remotoConectado()) {
        parar()
      } senao {
        real limite = valorRemoto("velocidade")
        se (limite == 0) {
          limite = 60
        }
        real v = remotoY() * limite / 100
        real g = remotoX() * limite / 100
        se (v > 0 e distancia(1) < 8) {
          v = 0
        }
        motores(v + g / 2, v - g / 2)
        se (botaoRemoto("A")) {
          servo("S2", 40)
          servo("S3", 40)
        }
        se (botaoRemoto("B")) {
          servo("S2", -20)
          servo("S3", -20)
        }
        se (botaoRemoto("C")) {
          servo("S1", 50)
        }
        se (botaoRemoto("D")) {
          servo("S1", 0)
        }
        se (valorRemoto("chacoalhar") > 50) {
          bip()
        }
      }
      esperar(20)
    }
  }
}
`
    }
  },
  {
    id: 'maze', preset: 'gripper',
    title: { en: 'Maze: follow the right wall', pt: 'Labirinto: seguir a parede da direita', es: 'Laberinto: seguir la pared derecha' },
    blocks: null,
    code: {
      javascript: `// Right-hand rule. D1 looks forward, D2 looks to the right.
while (true) {
  if (cor(1) == "preto") {          // black tile: go back and turn
    andarCm(-12); girarGraus(-90);
  } else if (distancia(2) > 25) {   // opening on the right
    andarCm(10); girarGraus(90); andarCm(18);
  } else if (distancia(1) < 12) {   // wall ahead
    girarGraus(-90);
  } else {
    frente(40);
  }
}
`,
      python: `# Regra da mão direita. D1 olha para frente, D2 para a direita.
while True:
    if cor(1) == "preto":          # ladrilho preto: volta e vira
        andarCm(-12)
        girarGraus(-90)
    elif distancia(2) > 25:        # abertura à direita
        andarCm(10)
        girarGraus(90)
        andarCm(18)
    elif distancia(1) < 12:        # parede à frente
        girarGraus(-90)
    else:
        frente(40)
`,
      portugol: `programa {
  funcao inicio() {
    enquanto (verdadeiro) {
      se (cor(1) == "preto") {
        andarCm(-12)
        girarGraus(-90)
      } senao se (distancia(2) > 25) {
        andarCm(10)
        girarGraus(90)
        andarCm(18)
      } senao se (distancia(1) < 12) {
        girarGraus(-90)
      } senao {
        frente(40)
      }
    }
  }
}
`
    }
  }
];

// minisumo reuses the sumo programs
EXAMPLES.find(e => e.id === 'minisumo').code = EXAMPLES.find(e => e.id === 'sumo').code;
