// Portugol runtime: arrays, standard libraries and console helpers.
export function createPortugolRuntime({ print, clear, wait, time, random }) {
  const arr = (dims, def, init) => {
    const make = (k, src) => {
      const n = dims[k] ?? (Array.isArray(src) ? src.length : 0);
      return Array.from({ length: n }, (_, i) => {
        const v = Array.isArray(src) ? src[i] : undefined;
        return k < dims.length - 1 ? make(k + 1, v) : (v ?? def);
      });
    };
    return make(0, init);
  };
  const libs = {
    Matematica: {
      PI: Math.PI, E: Math.E,
      potencia: Math.pow, raiz: (x, i = 2) => (i === 2 ? Math.sqrt(x) : Math.pow(x, 1 / i)),
      seno: Math.sin, cosseno: Math.cos, tangente: Math.tan, arco_seno: Math.asin, arco_cosseno: Math.acos, arco_tangente: Math.atan,
      valor_absoluto: Math.abs, arredondar: (x, c = 0) => Math.round(x * 10 ** c) / 10 ** c,
      logaritmo: (x, b = Math.E) => Math.log(x) / Math.log(b), exponencial: Math.exp,
      maior_numero: Math.max, menor_numero: Math.min, piso: Math.floor, teto: Math.ceil,
      graus_para_radianos: d => d * Math.PI / 180, radianos_para_graus: r => r * 180 / Math.PI
    },
    Util: {
      aguarde: (ms) => wait(ms), sorteia: (a, b) => a + Math.floor(random() * (b - a + 1)),
      tempo_decorrido: () => Math.round(time() * 1000), numero_elementos: (v) => v.length,
      numero_linhas: (m) => m.length, numero_colunas: (m) => (m[0] || []).length
    },
    Texto: {
      numero_caracteres: s => String(s).length, caixa_alta: s => String(s).toUpperCase(), caixa_baixa: s => String(s).toLowerCase(),
      substituir: (s, a, b) => String(s).split(a).join(b), extrair_subtexto: (s, i, f) => String(s).slice(i, f),
      posicao_texto: (t, s, i = 0) => String(s).indexOf(t, i), obter_caracter: (s, i) => String(s)[i]
    },
    Tipos: {
      inteiro_para_cadeia: (n) => String(Math.trunc(n)), cadeia_para_inteiro: (s) => parseInt(s, 10),
      real_para_cadeia: (n) => String(n), cadeia_para_real: (s) => parseFloat(s),
      inteiro_para_real: (n) => n, real_para_inteiro: (n) => Math.trunc(n), logico_para_cadeia: (b) => (b ? 'verdadeiro' : 'falso')
    }
  };
  const lib = (name) => {
    if (!libs[name]) throw new Error(`biblioteca ${name}?`);
    return libs[name];
  };
  const show = (v) => (v === true ? 'verdadeiro' : v === false ? 'falso' : Array.isArray(v) ? '{' + v.map(show).join(', ') + '}' : String(v));
  const escreva = (...a) => { print(a.map(show).join('').replace(/\n$/, '')); };
  return { __pg: { arr, lib }, escreva, limpa: clear };
}
