// Blockly 13 workspace with robot blocks that generate JavaScript and Python.
import * as Blockly from 'blockly/core';
import 'blockly/blocks';
import { javascriptGenerator, Order as JsOrder } from 'blockly/javascript';
import { pythonGenerator, Order as PyOrder } from 'blockly/python';
import * as En from 'blockly/msg/en';
import * as Pt from 'blockly/msg/pt-br';
import * as Es from 'blockly/msg/es';
import { t, getLang } from '../i18n.velo';

const COLORS = ['preto', 'branco', 'cinza', 'vermelho', 'laranja', 'amarelo', 'verde', 'azul', 'roxo'];
const MOVE = '#4c6ef5', SENSE = '#12b886', ARM = '#f08c00', CTRL = '#ae3ec9', REMOTE = '#e8590c';

let defined = false;
function defineBlocks() {
  if (defined) return;
  defined = true;
  const B = Blockly.Blocks;
  const def = (type, init) => { B[type] = { init() { init.call(this); } }; };
  const speed = (b, name = 'SPEED', label) => { b.appendValueInput(name).setCheck('Number').appendField(label); };
  const stmt = (b, color, tip) => { b.setPreviousStatement(true); b.setNextStatement(true); b.setColour(color); b.setTooltip(tip || ''); b.setInputsInline(true); };
  const colorOptions = () => COLORS.map(c => [t('color_' + c), c]);

  def('rf_forever', function () { this.appendDummyInput().appendField(t('blk_forever')); this.appendStatementInput('DO'); this.setPreviousStatement(true); this.setColour(CTRL); });
  def('rf_forward', function () { speed(this, 'SPEED', t('blk_forward')); stmt(this, MOVE); });
  def('rf_backward', function () { speed(this, 'SPEED', t('blk_backward')); stmt(this, MOVE); });
  def('rf_turn_left', function () { speed(this, 'SPEED', t('blk_turn_left')); stmt(this, MOVE); });
  def('rf_turn_right', function () { speed(this, 'SPEED', t('blk_turn_right')); stmt(this, MOVE); });
  def('rf_stop', function () { this.appendDummyInput().appendField(t('blk_stop')); stmt(this, MOVE); });
  def('rf_motors', function () {
    this.appendValueInput('L').setCheck('Number').appendField(t('blk_motors_left'));
    this.appendValueInput('R').setCheck('Number').appendField(t('blk_motors_right'));
    stmt(this, MOVE);
  });
  def('rf_motor', function () {
    this.appendDummyInput().appendField(t('blk_motor')).appendField(new Blockly.FieldTextInput('M1'), 'PORT');
    speed(this, 'SPEED', t('blk_speed'));
    stmt(this, MOVE);
  });
  def('rf_turn_degrees', function () {
    this.appendValueInput('DEG').setCheck('Number').appendField(t('blk_turn_degrees'));
    speed(this, 'SPEED', t('blk_speed'));
    stmt(this, MOVE, t('blk_turn_degrees_tip'));
  });
  def('rf_drive_cm', function () {
    this.appendValueInput('CM').setCheck('Number').appendField(t('blk_drive_cm'));
    speed(this, 'SPEED', t('blk_speed'));
    stmt(this, MOVE);
  });
  def('rf_servo', function () {
    this.appendDummyInput().appendField(t('blk_servo')).appendField(new Blockly.FieldTextInput('S1'), 'PORT');
    this.appendValueInput('ANGLE').setCheck('Number').appendField(t('blk_angle'));
    stmt(this, ARM);
  });
  const sensorPort = (b, label) => b.appendDummyInput().appendField(label).appendField(new Blockly.FieldNumber(1, 1, 16, 1), 'PORT');
  def('rf_distance', function () { sensorPort(this, t('blk_distance')); this.setOutput(true, 'Number'); this.setColour(SENSE); });
  def('rf_color', function () { sensorPort(this, t('blk_color')); this.setOutput(true, 'String'); this.setColour(SENSE); });
  def('rf_color_is', function () {
    sensorPort(this, t('blk_color_sensor'));
    this.appendDummyInput().appendField(t('blk_sees')).appendField(new Blockly.FieldDropdown(colorOptions), 'COLOR');
    this.setOutput(true, 'Boolean'); this.setColour(SENSE); this.setInputsInline(true);
  });
  def('rf_light', function () { sensorPort(this, t('blk_light')); this.setOutput(true, 'Number'); this.setColour(SENSE); });
  def('rf_touch', function () { sensorPort(this, t('blk_touch')); this.setOutput(true, 'Boolean'); this.setColour(SENSE); });
  def('rf_gyro', function () { this.appendDummyInput().appendField(t('blk_gyro')); this.setOutput(true, 'Number'); this.setColour(SENSE); });
  def('rf_encoder', function () { this.appendDummyInput().appendField(t('blk_encoder')).appendField(new Blockly.FieldTextInput('M1'), 'PORT'); this.setOutput(true, 'Number'); this.setColour(SENSE); });
  def('rf_reset_encoders', function () { this.appendDummyInput().appendField(t('blk_reset_encoders')); stmt(this, SENSE); });
  def('rf_remote_connected', function () { this.appendDummyInput().appendField(t('blk_remote_connected')); this.setOutput(true, 'Boolean'); this.setColour(REMOTE); });
  def('rf_remote_x', function () { this.appendDummyInput().appendField(t('blk_remote_x')); this.setOutput(true, 'Number'); this.setColour(REMOTE); });
  def('rf_remote_y', function () { this.appendDummyInput().appendField(t('blk_remote_y')); this.setOutput(true, 'Number'); this.setColour(REMOTE); });
  def('rf_remote_button', function () { this.appendDummyInput().appendField(t('blk_remote_button')).appendField(new Blockly.FieldDropdown([['A', 'A'], ['B', 'B'], ['C', 'C'], ['D', 'D']]), 'BTN'); this.setOutput(true, 'Boolean'); this.setColour(REMOTE); });
  def('rf_remote_value', function () { this.appendDummyInput().appendField(t('blk_remote_value')).appendField(new Blockly.FieldDropdown([[t('rv_speed'), 'speed'], [t('rv_tiltX'), 'tiltX'], [t('rv_tiltY'), 'tiltY'], [t('rv_shake'), 'shake']]), 'NAME'); this.setOutput(true, 'Number'); this.setColour(REMOTE); });
  def('rf_time', function () { this.appendDummyInput().appendField(t('blk_time')); this.setOutput(true, 'Number'); this.setColour(CTRL); });
  def('rf_wait', function () { this.appendValueInput('MS').setCheck('Number').appendField(t('blk_wait')); this.appendDummyInput().appendField('ms'); stmt(this, CTRL); });
  def('rf_print', function () { this.appendValueInput('TEXT').appendField(t('blk_print')); stmt(this, CTRL); });
  def('rf_beep', function () { this.appendDummyInput().appendField(t('blk_beep')); stmt(this, CTRL); });
  def('rf_led', function () { this.appendDummyInput().appendField(t('blk_led')).appendField(new Blockly.FieldDropdown(colorOptions), 'COLOR'); stmt(this, CTRL); });
  def('rf_report_victim', function () { this.appendDummyInput().appendField(t('blk_report_victim')); stmt(this, CTRL); });

  for (const [gen, O] of [[javascriptGenerator, JsOrder], [pythonGenerator, PyOrder]]) {
    const isPy = gen === pythonGenerator;
    const v = (b, name, d = '0') => gen.valueToCode(b, name, O.NONE) || d;
    const end = isPy ? '\n' : ';\n';
    const s = (code) => code + end;
    const F = gen.forBlock;
    F.rf_forever = (b) => {
      const body = gen.statementToCode(b, 'DO') || gen.INDENT + (isPy ? 'pass\n' : '');
      return isPy ? `while True:\n${body}` : `while (true) {\n${body}}\n`;
    };
    F.rf_forward = (b) => s(`frente(${v(b, 'SPEED', '50')})`);
    F.rf_backward = (b) => s(`tras(${v(b, 'SPEED', '50')})`);
    F.rf_turn_left = (b) => s(`girarEsquerda(${v(b, 'SPEED', '50')})`);
    F.rf_turn_right = (b) => s(`girarDireita(${v(b, 'SPEED', '50')})`);
    F.rf_stop = () => s('parar()');
    F.rf_motors = (b) => s(`motores(${v(b, 'L')}, ${v(b, 'R')})`);
    F.rf_motor = (b) => s(`motor(${JSON.stringify(b.getFieldValue('PORT'))}, ${v(b, 'SPEED')})`);
    F.rf_turn_degrees = (b) => s(`girarGraus(${v(b, 'DEG', '90')}, ${v(b, 'SPEED', '40')})`);
    F.rf_drive_cm = (b) => s(`andarCm(${v(b, 'CM', '10')}, ${v(b, 'SPEED', '50')})`);
    F.rf_servo = (b) => s(`servo(${JSON.stringify(b.getFieldValue('PORT'))}, ${v(b, 'ANGLE')})`);
    F.rf_distance = (b) => [`distancia(${b.getFieldValue('PORT')})`, O.FUNCTION_CALL];
    F.rf_color = (b) => [`cor(${b.getFieldValue('PORT')})`, O.FUNCTION_CALL];
    F.rf_color_is = (b) => [`cor(${b.getFieldValue('PORT')}) == ${JSON.stringify(b.getFieldValue('COLOR'))}`, O.EQUALITY ?? O.RELATIONAL];
    F.rf_light = (b) => [`luz(${b.getFieldValue('PORT')})`, O.FUNCTION_CALL];
    F.rf_touch = (b) => [`toque(${b.getFieldValue('PORT')})`, O.FUNCTION_CALL];
    F.rf_gyro = () => ['giroscopio()', O.FUNCTION_CALL];
    F.rf_encoder = (b) => [`encoder(${JSON.stringify(b.getFieldValue('PORT'))})`, O.FUNCTION_CALL];
    F.rf_reset_encoders = () => s('zerarEncoders()');
    F.rf_remote_connected = () => ['remotoConectado()', O.FUNCTION_CALL];
    F.rf_remote_x = () => ['remotoX()', O.FUNCTION_CALL];
    F.rf_remote_y = () => ['remotoY()', O.FUNCTION_CALL];
    F.rf_remote_button = (b) => [`botaoRemoto(${JSON.stringify(b.getFieldValue('BTN'))})`, O.FUNCTION_CALL];
    F.rf_remote_value = (b) => [`valorRemoto(${JSON.stringify(b.getFieldValue('NAME'))})`, O.FUNCTION_CALL];
    F.rf_time = () => ['tempo()', O.FUNCTION_CALL];
    F.rf_wait = (b) => s(`esperar(${v(b, 'MS', '500')})`);
    F.rf_print = (b) => s(`${isPy ? 'print' : 'escrever'}(${v(b, 'TEXT', '""')})`);
    F.rf_beep = () => s('bip()');
    F.rf_led = (b) => s(`led(${JSON.stringify(b.getFieldValue('COLOR'))})`);
    F.rf_report_victim = () => s('sinalizarVitima()');
    gen.addReservedWords('__B,__ln,__y,__py,__pg,frente,tras,motores,motor,servo,distancia,cor,luz,toque,esperar,escrever,tempo,giroscopio,girarGraus,andarCm');
  }
}

export function setBlocklyLocale(lang) {
  Blockly.setLocale(lang === 'pt' ? Pt : lang === 'es' ? Es : En);
}

function toolbox() {
  const blk = (type, inputs) => ({ kind: 'block', type, ...(inputs ? { inputs } : {}) });
  const n = (v) => ({ shadow: { type: 'math_number', fields: { NUM: v } } });
  return {
    kind: 'categoryToolbox',
    contents: [
      { kind: 'category', name: t('cat_move'), colour: MOVE, contents: [
        blk('rf_forward', { SPEED: n(50) }), blk('rf_backward', { SPEED: n(50) }), blk('rf_turn_left', { SPEED: n(50) }), blk('rf_turn_right', { SPEED: n(50) }),
        blk('rf_stop'), blk('rf_motors', { L: n(50), R: n(50) }), blk('rf_motor', { SPEED: n(50) }),
        blk('rf_turn_degrees', { DEG: n(90), SPEED: n(40) }), blk('rf_drive_cm', { CM: n(20), SPEED: n(50) })
      ] },
      { kind: 'category', name: t('cat_sense'), colour: SENSE, contents: [
        blk('rf_distance'), blk('rf_color_is'), blk('rf_color'), blk('rf_light'), blk('rf_touch'), blk('rf_gyro'), blk('rf_encoder'), blk('rf_reset_encoders')
      ] },
      { kind: 'category', name: t('cat_arm'), colour: ARM, contents: [blk('rf_servo', { ANGLE: n(45) })] },
      { kind: 'category', name: t('cat_remote'), colour: REMOTE, contents: [
        blk('rf_remote_connected'), blk('rf_remote_x'), blk('rf_remote_y'), blk('rf_remote_button'), blk('rf_remote_value')
      ] },
      { kind: 'category', name: t('cat_control'), colour: CTRL, contents: [
        blk('rf_forever'), blk('rf_wait', { MS: n(500) }), blk('rf_time'), blk('rf_print', { TEXT: { shadow: { type: 'text', fields: { TEXT: 'Olá' } } } }),
        blk('rf_beep'), blk('rf_led'), blk('rf_report_victim')
      ] },
      { kind: 'sep' },
      { kind: 'category', name: t('cat_logic'), categorystyle: 'logic_category', contents: [
        blk('controls_if'), { kind: 'block', type: 'controls_if', extraState: { hasElse: true } }, blk('logic_compare'), blk('logic_operation'), blk('logic_negate'), blk('logic_boolean')
      ] },
      { kind: 'category', name: t('cat_loops'), categorystyle: 'loop_category', contents: [
        blk('controls_repeat_ext', { TIMES: n(10) }), blk('controls_whileUntil'), blk('controls_for', { FROM: n(1), TO: n(10), BY: n(1) }), blk('controls_flow_statements')
      ] },
      { kind: 'category', name: t('cat_math'), categorystyle: 'math_category', contents: [
        blk('math_number'), blk('math_arithmetic', { A: n(1), B: n(1) }), blk('math_single'), blk('math_round'), blk('math_modulo'), blk('math_random_int', { FROM: n(1), TO: n(100) }), blk('math_constrain', { LOW: n(0), HIGH: n(100) })
      ] },
      { kind: 'category', name: t('cat_text'), categorystyle: 'text_category', contents: [blk('text'), blk('text_join')] },
      { kind: 'category', name: t('cat_variables'), categorystyle: 'variable_category', custom: 'VARIABLE' },
      { kind: 'category', name: t('cat_functions'), categorystyle: 'procedure_category', custom: 'PROCEDURE' }
    ]
  };
}

const theme = () => Blockly.Theme.defineTheme('rfDark', {
  base: Blockly.Themes.Classic,
  componentStyles: {
    workspaceBackgroundColour: '#1a1f2b', toolboxBackgroundColour: '#141821', toolboxForegroundColour: '#e6e9ef',
    flyoutBackgroundColour: '#232a38', flyoutForegroundColour: '#e6e9ef', flyoutOpacity: 0.96,
    scrollbarColour: '#4a5468', insertionMarkerColour: '#ffffff', insertionMarkerOpacity: 0.3, cursorColour: '#d0d0d0'
  },
  fontStyle: { family: 'Inter, system-ui, sans-serif', size: 11 }
});

export class BlocksEditor {
  constructor(container, { onChange } = {}) {
    defineBlocks();
    setBlocklyLocale(getLang());
    this.container = container;
    this.onChange = onChange;
    this.ws = Blockly.inject(container, {
      toolbox: toolbox(), renderer: 'zelos', theme: theme(), trashcan: true, sounds: false,
      zoom: { controls: true, wheel: true, startScale: 0.8, maxScale: 2, minScale: 0.4 },
      grid: { spacing: 24, length: 2, colour: '#2a3142', snap: true }, move: { scrollbars: true, drag: true, wheel: false }
    });
    this.loading = false;
    this.ws.addChangeListener((e) => {
      if (this.loading || e.isUiEvent) return;
      clearTimeout(this.t);
      this.t = setTimeout(() => this.onChange?.(this.json(), this.code('js-run')), 250);
    });
  }
  json() { return Blockly.serialization.workspaces.save(this.ws); }
  load(json) {
    this.loading = true;
    try {
      Blockly.Events.disable();
      this.ws.clear();
      if (json) Blockly.serialization.workspaces.load(json, this.ws);
    } finally {
      Blockly.Events.enable();
      this.loading = false;
    }
  }
  // kind: 'js' (readable), 'js-run' (with block highlighting), 'py'
  code(kind = 'js') { return generate(this.ws, kind); }
  highlight(id) { this.ws.highlightBlock(id || null); }
  resize() { Blockly.svgResize(this.ws); }
  rebuildToolbox() { this.ws.updateToolbox(toolbox()); }
  dispose() { this.ws.dispose(); }
}

function generate(ws, kind) {
  if (kind === 'py') { pythonGenerator.STATEMENT_PREFIX = null; return pythonGenerator.workspaceToCode(ws); }
  javascriptGenerator.STATEMENT_PREFIX = kind === 'js-run' ? '__B(%1);\n' : null;
  javascriptGenerator.INFINITE_LOOP_TRAP = null;
  const code = javascriptGenerator.workspaceToCode(ws);
  javascriptGenerator.STATEMENT_PREFIX = null;
  return code;
}

// Generate runnable code from saved blocks without a visible editor.
export function blocksToCode(json, kind = 'js-run') {
  defineBlocks();
  const ws = new Blockly.Workspace();
  try {
    Blockly.Events.disable();
    if (json) Blockly.serialization.workspaces.load(json, ws);
    Blockly.Events.enable();
    return generate(ws, kind);
  } finally {
    ws.dispose();
  }
}
