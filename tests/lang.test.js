import { describe, it, expect } from 'vitest';
import { compile } from '../src/runtime/compile.velo';
import { pythonToJs } from '../src/lang/python.velo';
import { portugolToJs } from '../src/lang/portugol.velo';
import { Match, makeInlineTransport } from '../src/runtime/match.velo';
import { PRESETS } from '../src/core/robot.velo';
import { getCompetition } from '../src/core/competitions.velo';
import { EXAMPLES } from '../src/examples.velo';

async function runProgram(lang, source, seconds = 1, comp = 'free') {
  const logs = [], errors = [];
  const m = new Match({ comp: getCompetition(comp), transport: makeInlineTransport, robots: [{ design: PRESETS.line(), program: { lang, source } }],
    events: { onLog: (i, t) => logs.push(t), onError: (i, e) => errors.push(e) } });
  await m.prepare();
  await m.runFor(seconds);
  m.dispose();
  return { logs, errors };
}

describe('python translator', () => {
  it('runs common Python', async () => {
    const src = `
import math
def soma(a, b=2):
    return a + b
nums = [3, 1, 2]
nums.sort()
d = {"x": 1}
d["y"] = 5
total = 0
for k, v in d.items():
    total += v
sq = [i * i for i in range(4) if i > 0]
print(soma(1), soma(1, b=5), nums, total, sq, f"{math.pi:.2f}", len("abc"), 7 // 2, -7 % 3, "a" * 3)
x, y = 1, 2
x, y = y, x
print(x, y, nums[-1], nums[0:2], "Ola".upper(), " - ".join(["a", "b"]))
try:
    z = 1 / 0
except ZeroDivisionError as e:
    print("erro")
print(True and not False, None is None, 3 in nums, 5 not in nums)
`;
    const { logs, errors } = await runProgram('python', src, 0.2);
    expect(errors).toEqual([]);
    expect(logs[0]).toBe("3 6 [1, 2, 3] 6 [1, 4, 9] 3.14 3 3 2 aaa");
    expect(logs[1]).toBe("2 1 3 [1, 2] OLA a - b");
    expect(logs[2]).toBe('erro');
    expect(logs[3]).toBe('True True True True');
  });
  it('reports syntax errors with a line', () => {
    const r = compile('python', 'x = 1\nif x\n    print(x)');
    expect(r.error.line).toBe(2);
  });
  it('time.sleep waits simulated time', async () => {
    const { logs } = await runProgram('python', 'import time\ntime.sleep(0.5)\nprint(round(tempo(), 1))', 1);
    expect(logs[0]).toBe('0.5');
  });
  it('translates without crashing on every example', () => {
    for (const e of EXAMPLES) if (e.code) expect(() => pythonToJs(e.code.python)).not.toThrow();
  });
});

describe('portugol translator', () => {
  it('runs a Portugol program', async () => {
    const src = `programa {
  inclua biblioteca Matematica --> mat
  funcao inteiro dobro(inteiro x) {
    retorne x * 2
  }
  funcao inicio() {
    inteiro v[3] = {1, 2, 3}
    inteiro soma = 0
    para (inteiro i = 0; i < 3; i++) {
      soma = soma + v[i]
    }
    se (soma == 6 e nao falso) {
      escreva("soma=", soma, " dobro=", dobro(soma), " pot=", mat.potencia(2, 3))
    } senao {
      escreva("errado")
    }
    logico ok = verdadeiro
    escolha (soma) {
      caso 6: escreva("seis") pare
      caso contrario: escreva("outro")
    }
  }
}`;
    const { logs, errors } = await runProgram('portugol', src, 0.2);
    expect(errors).toEqual([]);
    expect(logs).toEqual(['soma=6 dobro=12 pot=8', 'seis']);
  });
  it('keeps line numbers', () => {
    const r = compile('portugol', 'programa {\n funcao inicio() {\n  se (1 > 0 {\n  }\n }\n}');
    expect(r.error.line).toBe(3);
  });
  it('translates every example', () => {
    for (const e of EXAMPLES) if (e.code) expect(() => portugolToJs(e.code.portugol)).not.toThrow();
  });
});

describe('javascript', () => {
  it('awaits robot commands and yields in loops', async () => {
    const { logs, errors } = await runProgram('javascript', 'let n = 0;\nwhile (n < 1000) n++;\nesperar(300);\nescrever(n, Math.round(tempo() * 10) / 10);', 1);
    expect(errors).toEqual([]);
    expect(logs[0]).toBe('1000 0.3');
  });
  it('reports runtime errors with a line', async () => {
    const { errors } = await runProgram('javascript', 'frente(10);\nnaoExiste();', 0.2);
    expect(errors[0].line).toBe(2);
  });
});

describe('examples drive robots', () => {
  for (const lang of ['javascript', 'python', 'portugol']) {
    it(`line follower completes a lap in ${lang}`, async () => {
      const ex = EXAMPLES.find(e => e.id === 'line');
      const m = new Match({ comp: getCompetition('line_race'), transport: makeInlineTransport, robots: [{ design: PRESETS.line(), program: { lang, source: ex.code[lang] } }] });
      await m.prepare();
      const st = await m.runFor(60);
      m.dispose();
      expect(st.reason).toBe('lap');
    }, 30000);
  }
});
