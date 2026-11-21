(() => {
  var __defProp = Object.defineProperty;
  var __defNormalProp = (obj, key, value) => key in obj ? __defProp(obj, key, { enumerable: true, configurable: true, writable: true, value }) : obj[key] = value;
  var __export = (target, all) => {
    for (var name2 in all)
      __defProp(target, name2, { get: all[name2], enumerable: true });
  };
  var __publicField = (obj, key, value) => __defNormalProp(obj, typeof key !== "symbol" ? key + "" : key, value);

  // node_modules/kipphi-player/polyfill.ts
  if (window)
    window.OffscreenCanvas = window.OffscreenCanvas ?? function(...argArray) {
      const canvas = document.createElement("canvas");
      canvas.width = argArray[0];
      canvas.height = argArray[1];
      return canvas;
    };

  // node_modules/kipphi-player/constants.ts
  var NOTE_WIDTH = 200;
  var NOTE_HEIGHT = 30;

  // node_modules/kipphi-player/image.ts
  var _Images = class _Images {
    // static readonly HIT_FX: ImageBitmap
    // #enddefault
    static async loadAndOptimize({
      anchor,
      below
    }) {
      _Images.ANCHOR = await createImageBitmap(await _Images.loadImage(anchor));
      _Images.BELOW = await createImageBitmap(await _Images.loadNoteImage(below));
    }
    static async loadImage(src) {
      src = src instanceof Blob ? URL.createObjectURL(src) : src;
      const img = new Image();
      return await new Promise((resolve, reject) => {
        img.onload = () => resolve(img);
        img.onerror = reject;
        img.src = src;
      });
    }
    static async loadNoteImage(src) {
      const img = await _Images.loadImage(src);
      const canvas = new OffscreenCanvas(NOTE_WIDTH, NOTE_HEIGHT);
      const w = img.naturalWidth;
      const h = img.naturalHeight;
      canvas.getContext("2d").drawImage(img, NOTE_WIDTH / 2 - w / 2, NOTE_HEIGHT / 2 - h / 2, w, h);
      return canvas;
    }
    static async loadHoldImage(src) {
      const img = await _Images.loadImage(src);
      const w = img.naturalWidth;
      const h = img.naturalHeight;
      const canvas = new OffscreenCanvas(NOTE_WIDTH, h);
      canvas.getContext("2d").drawImage(img, NOTE_WIDTH / 2 - w / 2, 0, w, h);
      return canvas;
    }
    // static getImageFromType(type: NoteType, hightlighted?: boolean) {
    //     return [void 0, Images.TAP, Images.HOLD_HEAD, Images.FLICK, Images.DRAG,
    //         Images.TAP_HL, Images.HOLD_HEAD_HL, Images.FLICK_HL, Images.DRAG_HL
    //     ][type + (hightlighted ? 4 : 0)]
    // }
  };
  // #default
  __publicField(_Images, "ANCHOR");
  /** 多押 */
  __publicField(_Images, "BELOW");
  var Images = _Images;

  // node_modules/kipphi-player/audio.ts
  var AudioProcessor = class _AudioProcessor {
    constructor() {
      __publicField(this, "audioContext");
      __publicField(this, "initialized");
      __publicField(this, "tap");
      __publicField(this, "drag");
      __publicField(this, "flick");
      __publicField(this, "gainNode");
      this.audioContext = "AudioContext" in window ? new AudioContext() : new globalThis.webkitAudioContext();
    }
    static fromRespack(respack) {
      const instance = new _AudioProcessor();
      instance.init({
        tap: respack.TAP_SE,
        drag: respack.DRAG_SE,
        flick: respack.FLICK_SE
      });
      return instance;
    }
    async init({ tap, drag, flick }) {
      this.tap = await this.loadAudioBuffer(tap);
      this.drag = await this.loadAudioBuffer(drag);
      this.flick = await this.loadAudioBuffer(flick);
      this.gainNode = this.audioContext.createGain();
      this.gainNode.connect(this.audioContext.destination);
      this.volume = 3.5;
      this.initialized = true;
    }
    async loadAudioBuffer(src) {
      if (typeof src === "object" && src instanceof Blob) {
        return await this.audioContext.decodeAudioData(await src.arrayBuffer());
      }
      const res = await fetch(src);
      return await this.audioContext.decodeAudioData(await res.arrayBuffer());
    }
    play(buffer) {
      const source = this.audioContext.createBufferSource();
      source.buffer = buffer;
      source.connect(this.gainNode);
      source.start(0);
    }
    playNoteSound(type) {
      if (!this.initialized) {
        return;
      }
      this.play([this.tap, this.tap, this.flick, this.drag][type - 1]);
    }
    /**
     * 音量，默认值是3.5
     */
    set volume(value) {
      this.gainNode.gain.value = value;
    }
  };

  // node_modules/kipphi-player/matrix.ts
  var Coordinate = class _Coordinate {
    constructor(x, y) {
      this.x = x;
      this.y = y;
    }
    mul(matrix) {
      const { x, y } = this;
      return new _Coordinate(x * matrix.a + y * matrix.c + matrix.e, x * matrix.b + y * matrix.d + matrix.f);
    }
    static from([x, y]) {
      return new _Coordinate(x, y);
    }
  };
  var Matrix33 = class _Matrix33 {
    constructor(a, b, c, d, e, f) {
      this.a = a;
      this.b = b;
      this.c = c;
      this.d = d;
      this.e = e;
      this.f = f;
    }
    rotate(angle) {
      const { a, b, c, d, e, f } = this;
      const cos = Math.cos(angle);
      const sin = Math.sin(angle);
      return new _Matrix33(
        a * cos + c * sin,
        b * cos + d * sin,
        a * -sin + c * cos,
        b * -sin + d * cos,
        e,
        f
      );
    }
    translate(x, y) {
      const { a, b, c, d, e, f } = this;
      return new _Matrix33(a, b, c, d, a * x + c * y + e, b * x + d * y + f);
    }
    transform(matrix) {
      const { a, b, c, d, e, f } = this;
      return new _Matrix33(
        a * matrix.a + c * matrix.b,
        b * matrix.a + d * matrix.b,
        a * matrix.c + c * matrix.d,
        b * matrix.c + d * matrix.d,
        a * matrix.e + c * matrix.f + e,
        b * matrix.e + d * matrix.f + f
      );
    }
    scale(x, y) {
      const { a, b, c, d, e, f } = this;
      return new _Matrix33(a * x, b * x, c * y, d * y, e, f);
    }
    invert() {
      const { a, b, c, d, e, f } = this;
      const det = a * d - b * c;
      return new _Matrix33(d / det, -b / det, -c / det, a / det, (c * f - d * e) / det, (b * e - a * f) / det);
    }
    xmul(x, y) {
      return x * this.a + y * this.c + this.e;
    }
    ymul(x, y) {
      return x * this.b + y * this.d + this.f;
    }
    static fromDOMMatrix({ a, b, c, d, e, f }) {
      return new _Matrix33(a, b, c, d, e, f);
    }
  };
  var identity = new Matrix33(1, 0, 0, 1, 0, 0);

  // node_modules/kipphi-player/util.ts
  var innerProduct = (v1, v2) => {
    return v1[0] * v2[0] + v1[1] * v2[1];
  };
  var rgba = (r, g, b, a) => `rgba(${r}, ${g}, ${b}, ${a})`;
  var rgb = (r, g, b) => `rgba(${r}, ${g}, ${b})`;
  function drawLine(context, startX, startY, endX, endY) {
    context.beginPath();
    context.moveTo(startX, startY);
    context.lineTo(endX, endY);
    context.stroke();
  }

  // node_modules/kipphi/util.ts
  var checkType = (value, type) => {
    if (Array.isArray(type)) {
      return Array.isArray(value) && value.length === type.length && type.every((t, i) => checkType(value[i], t));
    } else if (typeof type === "string") {
      if (type.startsWith("int")) {
        if (typeof value !== "number" || !Number.isInteger(value)) {
          return false;
        }
        const match = type.match(/^int(\(|\[)(\-?\d+),(\-?\d+|\+)(\)|\])$/);
        if (!match) {
          return true;
        }
        const [, leftBrac, left, right, rightBrac] = match;
        if (!leftBrac) {
          return true;
        }
        const leftN = left === "-" ? -Infinity : Number(left);
        const rightN = right === "+" ? Infinity : Number(right);
        if (value < leftN) {
          return false;
        }
        if (leftBrac === "(" && value === leftN) {
          return false;
        }
        if (value > rightN) {
          return false;
        }
        if (rightBrac === ")" && value === rightN) {
          return false;
        }
        return true;
      } else if (type.startsWith("number")) {
        if (typeof value !== "number") {
          return false;
        }
        const match = type.match(/^number(\(|\[)(\-?\d+),(\-?\d+|\+)(\)|\])$/);
        if (!match) {
          return true;
        }
        const [, leftBrac, left, right, rightBrac] = match;
        if (!leftBrac) {
          return true;
        }
        const leftN = left === "-" ? -Infinity : Number(left);
        const rightN = right === "+" ? Infinity : Number(right);
        if (value < leftN) {
          return false;
        }
        if (leftBrac === "(" && value === leftN) {
          return false;
        }
        if (value > rightN) {
          return false;
        }
        if (rightBrac === ")" && value === rightN) {
          return false;
        }
        return true;
      }
      return typeof value === type;
    } else {
      return value instanceof type;
    }
  };
  var rgb2hex = (rgb2) => {
    return rgb2[0] << 16 | rgb2[1] << 8 | rgb2[2];
  };
  var hex2rgb = (hex) => {
    return [hex >> 16, hex >> 8 & 255, hex & 255];
  };
  var DENO = 324324e3;
  var numberToRatio = (num) => {
    return [Math.round(num * DENO), DENO];
  };
  var toTimeString = (beaT) => `${beaT[0]}:${beaT[1]}/${beaT[2]}`;

  // node_modules/kipphi/env.ts
  var CHART = 256;
  var ENS = 1536;
  var EVENT_NODE = 2048;
  var EVALUATOR = 2304;
  var EASING = 2560;
  var NOTE = 2816;
  var TC = 3072;
  var MACRO = 3328;
  var OCCPIED = 16;
  var INVALID_DATA = 32;
  var INVALID_USAGE = 48;
  var INVALID_TYPE = 64;
  var ERROR_IDS = ((ERROR_IDS5) => {
    ERROR_IDS5[ERROR_IDS5["UI_OCCUPIED"] = CHART | OCCPIED] = "UI_OCCUPIED";
    ERROR_IDS5[ERROR_IDS5["SEQUENCE_NAME_OCCUPIED"] = ENS | OCCPIED | 0] = "SEQUENCE_NAME_OCCUPIED";
    ERROR_IDS5[ERROR_IDS5["SEQUENCE_NODE_TIME_OCCUPIED"] = ENS | OCCPIED | 1] = "SEQUENCE_NODE_TIME_OCCUPIED";
    ERROR_IDS5[ERROR_IDS5["INVALID_EVENT_NODE_SEQUENCE_TYPE"] = ENS | INVALID_DATA | 0] = "INVALID_EVENT_NODE_SEQUENCE_TYPE";
    ERROR_IDS5[ERROR_IDS5["EVENT_NODE_TIME_NOT_INCREMENTAL"] = ENS | INVALID_DATA | 1] = "EVENT_NODE_TIME_NOT_INCREMENTAL";
    ERROR_IDS5[ERROR_IDS5["EVENT_NODE_NOT_DENSE"] = ENS | INVALID_DATA | 2] = "EVENT_NODE_NOT_DENSE";
    ERROR_IDS5[ERROR_IDS5["PARENT_SEQUENCE_NOT_FOUND"] = ENS | INVALID_USAGE | 1] = "PARENT_SEQUENCE_NOT_FOUND";
    ERROR_IDS5[ERROR_IDS5["NEEDS_AT_LEAST_ONE_ENS"] = ENS | INVALID_USAGE | 2] = "NEEDS_AT_LEAST_ONE_ENS";
    ERROR_IDS5[ERROR_IDS5["SEQUENCE_TYPE_NOT_CONSISTENT"] = ENS | INVALID_USAGE | 3] = "SEQUENCE_TYPE_NOT_CONSISTENT";
    ERROR_IDS5[ERROR_IDS5["EXPECTED_TYPED_ENS"] = ENS | INVALID_TYPE | 0] = "EXPECTED_TYPED_ENS";
    ERROR_IDS5[ERROR_IDS5["CANNOT_SUBSTITUTE_EXPRESSION_EVALUATOR"] = EVENT_NODE | INVALID_USAGE | 0] = "CANNOT_SUBSTITUTE_EXPRESSION_EVALUATOR";
    ERROR_IDS5[ERROR_IDS5["CANNOT_INSERT_BEFORE_HEAD"] = EVENT_NODE | INVALID_USAGE | 1] = "CANNOT_INSERT_BEFORE_HEAD";
    ERROR_IDS5[ERROR_IDS5["CANNOT_GET_FULL_INTEGRAL_OF_FINAL_START_NODE"] = EVENT_NODE | INVALID_USAGE | 2] = "CANNOT_GET_FULL_INTEGRAL_OF_FINAL_START_NODE";
    ERROR_IDS5[ERROR_IDS5["CANNOT_INTERPOLATE_TAILING_START_NODE"] = EVENT_NODE | INVALID_USAGE | 3] = "CANNOT_INTERPOLATE_TAILING_START_NODE";
    ERROR_IDS5[ERROR_IDS5["INVALID_EASING_ID"] = EASING | INVALID_DATA | 0] = "INVALID_EASING_ID";
    ERROR_IDS5[ERROR_IDS5["CANNOT_IMPLEMENT_TEMEAS_WITH_NON_EASING_ENS"] = EASING | INVALID_DATA | 1] = "CANNOT_IMPLEMENT_TEMEAS_WITH_NON_EASING_ENS";
    ERROR_IDS5[ERROR_IDS5["CANNOT_IMPLEMENT_TEMEAS_WITH_NON_NUMERIC_ENS"] = EASING | INVALID_DATA | 2] = "CANNOT_IMPLEMENT_TEMEAS_WITH_NON_NUMERIC_ENS";
    ERROR_IDS5[ERROR_IDS5["UNIMPLEMENTED_TEMPLATE_EASING"] = EASING | INVALID_DATA | 3] = "UNIMPLEMENTED_TEMPLATE_EASING";
    ERROR_IDS5[ERROR_IDS5["MUST_INTERPOLATE_TEMPLATE_EASING"] = EASING | INVALID_USAGE | 0] = "MUST_INTERPOLATE_TEMPLATE_EASING";
    ERROR_IDS5[ERROR_IDS5["NODES_NOT_CONTINUOUS"] = EASING | INVALID_USAGE | 1] = "NODES_NOT_CONTINUOUS";
    ERROR_IDS5[ERROR_IDS5["NODES_NOT_BELONG_TO_SAME_SEQUENCE"] = EASING | INVALID_USAGE | 2] = "NODES_NOT_BELONG_TO_SAME_SEQUENCE";
    ERROR_IDS5[ERROR_IDS5["NODES_HAS_ZERO_DELTA"] = EASING | INVALID_USAGE | 3] = "NODES_HAS_ZERO_DELTA";
    ERROR_IDS5[ERROR_IDS5["TEMPLATE_EASING_CIRCULAR_REFERENCE"] = EASING | INVALID_USAGE | 4] = "TEMPLATE_EASING_CIRCULAR_REFERENCE";
    ERROR_IDS5[ERROR_IDS5["EASING_DELTA_CANNOT_BE_ZERO"] = EASING | INVALID_USAGE | 5] = "EASING_DELTA_CANNOT_BE_ZERO";
    ERROR_IDS5[ERROR_IDS5["CANNOT_DIVIDE_EXPRESSION_EVALUATOR"] = EVALUATOR | INVALID_USAGE | 0] = "CANNOT_DIVIDE_EXPRESSION_EVALUATOR";
    ERROR_IDS5[ERROR_IDS5["MISSING_MACRO_EVALUATOR_KEY"] = EVALUATOR | INVALID_DATA | 0] = "MISSING_MACRO_EVALUATOR_KEY";
    ERROR_IDS5[ERROR_IDS5["MACRO_EVALUATOR_NOT_FOUND"] = EVALUATOR | INVALID_DATA | 1] = "MACRO_EVALUATOR_NOT_FOUND";
    ERROR_IDS5[ERROR_IDS5["INVALID_NOTE_PROP_TYPE"] = NOTE | INVALID_TYPE | 0] = "INVALID_NOTE_PROP_TYPE";
    ERROR_IDS5[ERROR_IDS5["HOLD_HAS_NO_DURATION"] = NOTE | INVALID_DATA | 0] = "HOLD_HAS_NO_DURATION";
    ERROR_IDS5[ERROR_IDS5["SPEED_0_NOTE_CANNOT_HAVE_NON_0_Y_OFFSET"] = NOTE | INVALID_DATA | 1] = "SPEED_0_NOTE_CANNOT_HAVE_NON_0_Y_OFFSET";
    ERROR_IDS5[ERROR_IDS5["INVALID_TIME_TUPLE"] = TC | INVALID_DATA | 0] = "INVALID_TIME_TUPLE";
    ERROR_IDS5[ERROR_IDS5["TIME_MACRO_NOT_FOUND"] = MACRO | INVALID_DATA | 0] = "TIME_MACRO_NOT_FOUND";
    ERROR_IDS5[ERROR_IDS5["VALUE_MACRO_NOT_FOUND"] = MACRO | INVALID_DATA | 1] = "VALUE_MACRO_NOT_FOUND";
    ERROR_IDS5[ERROR_IDS5["NOTE_MACRO_NOT_FOUND"] = MACRO | INVALID_DATA | 2] = "NOTE_MACRO_NOT_FOUND";
    ERROR_IDS5[ERROR_IDS5["UNKNOWN_MACRO_EXPRESSION"] = MACRO | INVALID_DATA | 2] = "UNKNOWN_MACRO_EXPRESSION";
    ERROR_IDS5[ERROR_IDS5["JAVASCRIPT_SYNTAX_ERROR"] = MACRO | INVALID_DATA | 3] = "JAVASCRIPT_SYNTAX_ERROR";
    ERROR_IDS5[ERROR_IDS5["PROTO_PRESENT_IN_NONPARAMETRIC"] = MACRO | INVALID_USAGE | 0] = "PROTO_PRESENT_IN_NONPARAMETRIC";
    ERROR_IDS5[ERROR_IDS5["PARAMETRIC_MACRO_REQUIRES_PROTO_KEY"] = MACRO | INVALID_DATA | 4] = "PARAMETRIC_MACRO_REQUIRES_PROTO_KEY";
    ERROR_IDS5[ERROR_IDS5["MACRO_NOT_PARAMETRIC"] = MACRO | INVALID_DATA | 5] = "MACRO_NOT_PARAMETRIC";
    return ERROR_IDS5;
  })(ERROR_IDS || {});
  var ERRORS = {
    UI_OCCUPIED: (name2) => `UI '${name2}' is occupied`,
    SEQUENCE_NAME_OCCUPIED: (name2) => `Sequence name '${name2}' is occupied`,
    SEQUENCE_NODE_TIME_OCCUPIED: (time, id) => `Time ${toTimeString(time)} already has a node (in sequence ${id})`,
    INVALID_EVENT_NODE_SEQUENCE_TYPE: (type) => `Invalid event node sequence type: '${type}'`,
    EXPECTED_TYPED_ENS: (typeStr, id, value) => `Expected EventNodeSequence for ${typeStr} but seen value ${value} (Processing ${id})`,
    EVENT_NODE_TIME_NOT_INCREMENTAL: (pos) => `EventNode time is not incremental (at ${pos})`,
    PARENT_SEQUENCE_NOT_FOUND: (nodeTime) => `Parent EventNodeSequence not found for an EventNode at time ${toTimeString(nodeTime)} (Did you forget to add it to a sequence?)`,
    NEEDS_AT_LEAST_ONE_ENS: () => `Needs at least one EventNodeSequence`,
    SEQUENCE_TYPE_NOT_CONSISTENT: (typeStr, but) => `EventNodeSequence type is not consistent (expected ${typeStr} but seen value ${but})`,
    CANNOT_SUBSTITUTE_EXPRESSION_EVALUATOR: () => `Cannot substitute ExpressionEvaluator`,
    CANNOT_INSERT_BEFORE_HEAD: () => "Cannot insert before the first EventStartNode",
    CANNOT_GET_FULL_INTEGRAL_OF_FINAL_START_NODE: () => "Cannot get full integral of final start node",
    CANNOT_INTERPOLATE_TAILING_START_NODE: () => "Cannot interpolate tailing start node",
    INVALID_EASING_ID: (id) => `Invalid easing id: '${id}'`,
    CANNOT_IMPLEMENT_TEMEAS_WITH_NON_EASING_ENS: (temEasName) => `Cannot implement TemplateEasing with a non-easing-typed EventNodeSequence (Processing template '${temEasName}')`,
    CANNOT_IMPLEMENT_TEMEAS_WITH_NON_NUMERIC_ENS: (temEasName) => `Cannot implement TemplateEasing with a non-numeric EventNodeSequence (Processing template '${temEasName}')`,
    MUST_INTERPOLATE_TEMPLATE_EASING: () => "Must interpolate template easing",
    NODES_NOT_CONTINUOUS: () => "The EventNodes to encapsulate are not continuous",
    NODES_NOT_BELONG_TO_SAME_SEQUENCE: () => "The EventNodes to encapsulate does not belong to same sequence",
    NODES_HAS_ZERO_DELTA: () => "The EventNodes to encapsulate has zero delta",
    INVALID_NOTE_PROP_TYPE: (prop, value, type) => `Invalid type for ${prop}. Got *${value}*, expected ${type}`,
    INVALID_TIME_TUPLE: (tuple) => `Invalid time tuple: '${typeof tuple === "undefined" ? "undefined" : tuple.valueOf()}'`,
    CANNOT_DIVIDE_EXPRESSION_EVALUATOR: (id) => `Cannot divide ExpressionEvaluator (Compiling ${id})`,
    UNIMPLEMENTED_TEMPLATE_EASING: (temEasName) => `Unimplemented template easing: '${temEasName}'`,
    MISSING_MACRO_EVALUATOR_KEY: (pos) => `Missing Macro Evaluator key. At ${pos}`,
    MACRO_EVALUATOR_NOT_FOUND: (evaluatorId, pos) => `Macro Evaluator '${evaluatorId}' not found. At ${pos}`,
    TIME_MACRO_NOT_FOUND: (macroId, pos) => `Time Macro '${macroId}' not found. At ${pos}`,
    VALUE_MACRO_NOT_FOUND: (macroId, pos) => `Value Macro '${macroId}' not found. At ${pos}`,
    NOTE_MACRO_NOT_FOUND: (macroId, pos) => `Note Macro '${macroId}' not found. At ${pos}`,
    UNKNOWN_MACRO_EXPRESSION: (expression, macroId) => `Unknown Macro Expression '${expression}'. At ${macroId}`,
    PROTO_PRESENT_IN_NONPARAMETRIC: (macroId) => `'@proto can only be used in parametric Macros. At ${macroId}'`,
    JAVASCRIPT_SYNTAX_ERROR: (error, macroId) => `JavaScript Syntax Error: ${error.message}. At ${macroId}`,
    PARAMETRIC_MACRO_REQUIRES_PROTO_KEY: (pos) => `Parametric Macro requires key. At ${pos}`,
    MACRO_NOT_PARAMETRIC: (macroId, pos) => `Macro '${macroId}' is not parametric. At ${pos}`,
    EVENT_NODE_NOT_DENSE: (pos) => `EventNode is not dense. At ${pos}`,
    HOLD_HAS_NO_DURATION: () => `Hold should have a duration.`,
    TEMPLATE_EASING_CIRCULAR_REFERENCE: (temEasName) => `Template Easing '${temEasName}' has circular reference`,
    EASING_DELTA_CANNOT_BE_ZERO: (seqName, time) => `Easing delta cannot be zero. (at ${seqName}, ${toTimeString(time)}`,
    SPEED_0_NOTE_CANNOT_HAVE_NON_0_Y_OFFSET: () => `Speed=0 Note cannot have non-0 yOffset.`
  };
  var _KPAError = class _KPAError extends Error {
    constructor(message, id) {
      super(message);
      this.id = id;
      __publicField(this, "fixed", false);
      __publicField(this, "args");
    }
    /**
     * 对于解析谱面等场景，有时可能需要找出全部的错误，不宜直接抛出错误中断代码执行
     * 
     * 此时可以调用该方法，该方法会输出错误并把它保存到KPAError的一个`buffer`静态属性下。
     */
    warn(...args) {
      console.warn(this.stack);
      this.args = args;
      _KPAError.buffer.push(this);
    }
    fix(...args) {
      console.warn("[Auto Fixed]" + this.stack);
      this.fixed = true;
      this.args = args;
      _KPAError.buffer.push(this);
    }
    static flush() {
      _KPAError.buffer = [];
    }
  };
  __publicField(_KPAError, "buffer", []);
  var KPAError = _KPAError;
  var err = new Proxy(ERRORS, {
    get(target, name2) {
      return (...args) => new KPAError(target[name2](...args) + `(KP${ERROR_IDS[name2].toString(16)})`, ERROR_IDS[name2]);
    }
  });
  var env_default = {
    DEFAULT_TEMPLATE_LENGTH: 16,
    BEZIER_INTERPOLATION_DENSITY: 256,
    NNLIST_Y_OFFSET_HALF_SPAN: 100,
    JUMPARRAY_MIN_LENGTH: 64,
    JUMPARRAY_MAX_LENGTH: 4096,
    JUMPARRAY_MINOR_SCALE_COUNT: 16,
    ERROR_IDS,
    err,
    freeze() {
      Object.freeze(this);
    }
  };

  // node_modules/kipphi/time.ts
  var TC2 = class {
    constructor() {
    }
    static toBeats(beaT) {
      return beaT[0] + beaT[1] / beaT[2];
    }
    static getDelta(beaT1, beaT2) {
      return this.toBeats(beaT1) - this.toBeats(beaT2);
    }
    /**
     * @returns beaT1 == beaT2
     */
    static eq(beaT1, beaT2) {
      return beaT1[0] === beaT2[0] && beaT1[1] * beaT2[2] === beaT1[2] * beaT2[1];
    }
    /** @returns beaT1 > beaT2 */
    static gt(beaT1, beaT2) {
      return beaT1[0] > beaT2[0] || beaT1[0] === beaT2[0] && beaT1[1] * beaT2[2] > beaT1[2] * beaT2[1];
    }
    /** @returns beaT1 < beaT2 */
    static lt(beaT1, beaT2) {
      return beaT1[0] < beaT2[0] || beaT1[0] === beaT2[0] && beaT1[1] * beaT2[2] < beaT1[2] * beaT2[1];
    }
    static cmp(beaT1, beaT2) {
      if (beaT1[0] > beaT2[0]) {
        return 1;
      } else if (beaT1[0] < beaT2[0]) {
        return -1;
      } else {
        return beaT1[1] * beaT2[2] > beaT1[2] * beaT2[1] ? 1 : -1;
      }
      return 0;
    }
    /** @returns beaT1 != beaT2 */
    static ne(beaT1, beaT2) {
      return beaT1[0] !== beaT2[0] || beaT1[1] * beaT2[2] !== beaT1[2] * beaT2[1];
    }
    /**
     * @returns beaT1 + beaT2
     */
    static add(beaT1, beaT2) {
      return [beaT1[0] + beaT2[0], beaT1[1] * beaT2[2] + beaT1[2] * beaT2[1], beaT1[2] * beaT2[2]];
    }
    /**
     * @returns beaT1 - beaT2
     */
    static sub(beaT1, beaT2) {
      return [beaT1[0] - beaT2[0], beaT1[1] * beaT2[2] - beaT1[2] * beaT2[1], beaT1[2] * beaT2[2]];
    }
    /**
     * @returns Ratio(a 2-number tuple) = beaT1 / beaT2
     */
    static div(beaT1, beaT2) {
      return [(beaT1[0] * beaT1[2] + beaT1[1]) * beaT2[2], (beaT2[0] * beaT2[2] + beaT2[1]) * beaT1[2]];
    }
    /**
     * @returns beaT1 * [numerator, denominator]
     */
    static mul(beaT, ratio) {
      const [numerator, denominator] = ratio;
      const b0nume = beaT[0] * numerator;
      const remainder = b0nume % denominator;
      if (remainder === 0) {
        return [b0nume / denominator, beaT[1] * numerator, beaT[2] * denominator];
      } else {
        return [Math.floor(b0nume / denominator), beaT[1] * numerator + remainder * beaT[2], beaT[2] * denominator];
      }
    }
    /**
     * 原地规范化时间元组，但仍然返回这个元组，方便使用
     * validate TimeT in place
     * @param beaT 
     */
    static validateIp(beaT) {
      if (beaT === void 0 || beaT[2] === 0) {
        throw err.INVALID_TIME_TUPLE(beaT);
      }
      if (beaT[1] >= beaT[2]) {
        const quotient = Math.floor(beaT[1] / beaT[2]);
        const remainder = beaT[1] % beaT[2];
        beaT[0] += quotient;
        beaT[1] = remainder;
      } else if (beaT[1] < 0) {
        const quotient = Math.floor(beaT[1] / beaT[2]);
        const remainder = beaT[2] + beaT[1] % beaT[2];
        beaT[0] += quotient;
        beaT[1] = remainder;
      }
      if (beaT[1] === 0) {
        beaT[2] = 1;
        return beaT;
      }
      const gcd = this.gcd(beaT[2], beaT[1]);
      if (gcd > 1) {
        beaT[1] /= gcd;
        beaT[2] /= gcd;
      }
      return beaT;
    }
    /**
     * 相加并约简
     */
    static vadd(beaT1, beaT2) {
      return this.validateIp(this.add(beaT1, beaT2));
    }
    /**
     * 相减并约简
     */
    static vsub(beaT1, beaT2) {
      return this.validateIp(this.sub(beaT1, beaT2));
    }
    /**
     * 相乘并约简
     */
    static vmul(beaT, ratio) {
      return this.validateIp(this.mul(beaT, ratio));
    }
    static gcd(a, b) {
      if (a === 0 || b === 0) {
        return 0;
      }
      while (b !== 0) {
        const r = a % b;
        a = b;
        b = r;
      }
      return a;
    }
  };

  // node_modules/kipphi/chartTypes.ts
  var EventType = /* @__PURE__ */ ((EventType2) => {
    EventType2[EventType2["moveX"] = 0] = "moveX";
    EventType2[EventType2["moveY"] = 1] = "moveY";
    EventType2[EventType2["rotate"] = 2] = "rotate";
    EventType2[EventType2["alpha"] = 3] = "alpha";
    EventType2[EventType2["speed"] = 4] = "speed";
    EventType2[EventType2["easing"] = 5] = "easing";
    EventType2[EventType2["bpm"] = 6] = "bpm";
    EventType2[EventType2["scaleX"] = 7] = "scaleX";
    EventType2[EventType2["scaleY"] = 8] = "scaleY";
    EventType2[EventType2["text"] = 9] = "text";
    EventType2[EventType2["color"] = 10] = "color";
    return EventType2;
  })(EventType || {});

  // node_modules/kipphi/easing.ts
  var easeOutElastic = (x) => {
    const c4 = 2 * Math.PI / 3;
    return x === 0 ? 0 : x === 1 ? 1 : Math.pow(2, -10 * x) * Math.sin((x * 10 - 0.75) * c4) + 1;
  };
  var easeOutBounce = (x) => {
    const n1 = 7.5625;
    const d1 = 2.75;
    if (x < 1 / d1) {
      return n1 * x * x;
    } else if (x < 2 / d1) {
      return n1 * (x -= 1.5 / d1) * x + 0.75;
    } else if (x < 2.5 / d1) {
      return n1 * (x -= 2.25 / d1) * x + 0.9375;
    } else {
      return n1 * (x -= 2.625 / d1) * x + 0.984375;
    }
  };
  var easeOutExpo = (x) => {
    return x === 1 ? 1 : 1 - Math.pow(2, -10 * x);
  };
  var easeOutBack = (x) => {
    const c1 = 1.70158;
    const c3 = c1 + 1;
    return 1 + c3 * Math.pow(x - 1, 3) + c1 * Math.pow(x - 1, 2);
  };
  var linear = (x) => x;
  var easeOutSine = (x) => Math.sin(x * Math.PI / 2);
  var easeInQuad = (x) => Math.pow(x, 2);
  var easeInCubic = (x) => Math.pow(x, 3);
  var easeInQuart = (x) => Math.pow(x, 4);
  var easeInQuint = (x) => Math.pow(x, 5);
  var easeInCirc = (x) => 1 - Math.sqrt(1 - Math.pow(x, 2));
  function mirror(easeOut) {
    return (x) => 1 - easeOut(1 - x);
  }
  function toEaseInOut(easeIn, easeOut) {
    return (x) => x < 0.5 ? easeIn(2 * x) / 2 : (1 + easeOut(2 * x - 1)) / 2;
  }
  var easeOutQuad = mirror(easeInQuad);
  var easeInSine = mirror(easeOutSine);
  var easeOutQuart = mirror(easeInQuart);
  var easeOutCubic = mirror(easeInCubic);
  var easeOutQuint = mirror(easeInQuint);
  var easeOutCirc = mirror(easeInCirc);
  var easeInExpo = mirror(easeOutExpo);
  var easeInElastic = mirror(easeOutElastic);
  var easeInBounce = mirror(easeOutBounce);
  var easeInBack = mirror(easeOutBack);
  var easeInOutSine = toEaseInOut(easeInSine, easeOutSine);
  var easeInOutQuad = toEaseInOut(easeInQuad, easeOutQuad);
  var easeInOutCubic = toEaseInOut(easeInCubic, easeOutCubic);
  var easeInOutQuart = toEaseInOut(easeInQuart, easeOutQuart);
  var easeInOutQuint = toEaseInOut(easeInQuint, easeOutQuint);
  var easeInOutExpo = toEaseInOut(easeInExpo, easeOutExpo);
  var easeInOutCirc = toEaseInOut(easeInCirc, easeOutCirc);
  var easeInOutBack = toEaseInOut(easeInBack, easeOutBack);
  var easeInOutElastic = toEaseInOut(easeInElastic, easeOutElastic);
  var easeInOutBounce = toEaseInOut(easeInBounce, easeOutBounce);
  var easingFnMap = {
    "linear": [linear, linear, linear],
    "sine": [easeInSine, easeOutSine, toEaseInOut(easeInSine, easeOutSine)],
    "quad": [easeInQuad, easeOutQuad, toEaseInOut(easeInQuad, easeOutQuad)],
    "cubic": [easeInCubic, easeOutCubic, toEaseInOut(easeInCubic, easeOutCubic)],
    "quart": [easeInQuart, easeOutQuart, toEaseInOut(easeInQuart, easeOutQuart)],
    "quint": [easeInQuint, easeOutQuint, toEaseInOut(easeInQuint, easeOutQuint)],
    "expo": [easeInExpo, easeOutExpo, toEaseInOut(easeInExpo, easeOutExpo)],
    "circ": [easeInCirc, easeOutCirc, toEaseInOut(easeInCirc, easeOutCirc)],
    "back": [easeInBack, easeOutBack, toEaseInOut(easeInBack, easeOutBack)],
    "elastic": [easeInElastic, easeOutElastic, toEaseInOut(easeInElastic, easeOutElastic)],
    "bounce": [easeInBounce, easeOutBounce, toEaseInOut(easeInBounce, easeOutBounce)]
  };
  var Easing = class {
    constructor() {
    }
    segmentedValueGetter(easingLeft, easingRight) {
      const leftValue = this.getValue(easingLeft);
      const rightValue = this.getValue(easingRight);
      const timeDelta = easingRight - easingLeft;
      const delta = rightValue - leftValue;
      if (delta === 0) {
        throw new Error("Easing delta cannot be zero.");
      }
      return (t) => (this.getValue(easingLeft + timeDelta * t) - leftValue) / delta;
    }
  };
  var SegmentedEasing = class _SegmentedEasing extends Easing {
    constructor(easing, left, right) {
      super();
      this.easing = easing;
      this.left = left;
      this.right = right;
      __publicField(this, "getter");
      this.getter = easing.segmentedValueGetter(left, right);
    }
    getValue(t) {
      return this.getter(t);
    }
    replace(easing) {
      return new _SegmentedEasing(easing, this.left, this.right);
    }
    dump() {
      return {
        left: this.left,
        right: this.right,
        inner: this.easing.dump(),
        type: 3 /* segmented */
      };
    }
  };
  var NormalEasing = class extends Easing {
    constructor(fn) {
      super();
      __publicField(this, "rpeId");
      __publicField(this, "id");
      __publicField(this, "funcType");
      __publicField(this, "easeType");
      __publicField(this, "_getValue");
      __publicField(this, "dumpCache");
      this._getValue = fn;
    }
    getValue(t) {
      return this._getValue(t);
    }
    dump() {
      return this.dumpCache ?? (this.dumpCache = {
        type: 0 /* normal */,
        identifier: this.rpeId
      });
    }
  };
  var BezierEasing = class extends Easing {
    constructor(cp1, cp2) {
      super();
      this.cp1 = cp1;
      this.cp2 = cp2;
      __publicField(this, "xs");
      __publicField(this, "ys");
      __publicField(this, "jumper");
      const BEZIER_INTERPOLATION_DENSITY = env_default.BEZIER_INTERPOLATION_DENSITY;
      const BEZIER_INTERPOLATION_STEP = 1 / BEZIER_INTERPOLATION_DENSITY;
      const xs = new Float64Array(BEZIER_INTERPOLATION_DENSITY - 1);
      const ys = new Float64Array(BEZIER_INTERPOLATION_DENSITY - 1);
      const jumper = new Uint8Array(BEZIER_INTERPOLATION_DENSITY);
      let nextToFill = 0;
      for (let i = 1; i < BEZIER_INTERPOLATION_DENSITY; i++) {
        const t = i * BEZIER_INTERPOLATION_STEP;
        const s = 1 - t;
        const x = 3 * cp1[0] * Math.pow(s, 2) * t + 3 * cp2[0] * Math.pow(t, 2) * s + Math.pow(t, 3);
        xs[i - 1] = x;
        ys[i - 1] = 3 * cp1[1] * Math.pow(s, 2) * t + 3 * cp2[1] * Math.pow(t, 2) * s + Math.pow(t, 3);
        for (; x > nextToFill * BEZIER_INTERPOLATION_STEP; nextToFill++) {
          jumper[nextToFill] = i - 1;
        }
      }
      for (; 1 > nextToFill * BEZIER_INTERPOLATION_STEP; nextToFill++) {
        jumper[nextToFill] = BEZIER_INTERPOLATION_DENSITY - 1;
      }
      this.xs = xs;
      this.ys = ys;
      this.jumper = jumper;
    }
    /**
     * 从横坐标获得纵坐标
     * @param t 并不是贝塞尔曲线的参数，它对应一个横坐标数值，范围[0, 1]
     * @returns 
     */
    getValue(t) {
      if (t === 0 || t === 1) return t;
      const BEZIER_INTERPOLATION_DENSITY = env_default.BEZIER_INTERPOLATION_DENSITY;
      let index = this.jumper[Math.floor(t * BEZIER_INTERPOLATION_DENSITY)];
      const xs = this.xs;
      const ys = this.ys;
      let next;
      for (; index < BEZIER_INTERPOLATION_DENSITY - 1; index++) {
        next = xs[index + 1];
        if (t < next) {
          break;
        }
      }
      const atLastSegment = index === BEZIER_INTERPOLATION_DENSITY - 1;
      const here = atLastSegment ? 1 : xs[index];
      const yhere = atLastSegment ? 1 : ys[index];
      const yprev = ys[index - 1] || 0;
      const k = (yprev - yhere) / ((xs[index - 1] || 0) - here);
      return k * (t - here) + yhere;
    }
    dump() {
      return {
        type: 2 /* bezier */,
        bezier: [this.cp1[0], this.cp1[1], this.cp2[0], this.cp2[1]]
      };
    }
  };
  var TemplateEasing = class extends Easing {
    constructor(name2, sequence) {
      super();
      __publicField(this, "eventNodeSequence");
      __publicField(this, "name");
      this.eventNodeSequence = sequence;
      this.name = name2;
    }
    getValue(t) {
      if (t === 1) {
        return 1;
      }
      const seq2 = this.eventNodeSequence;
      const delta = this.valueDelta;
      if (delta === 0) {
        throw new Error("Easing delta cannot be zero.");
      }
      const frac = seq2.getValueAt(t * seq2.effectiveBeats, true) - this.headValue;
      return delta === 0 ? frac : frac / delta;
    }
    dump() {
      return {
        type: 1 /* template */,
        identifier: this.name
      };
    }
    get valueDelta() {
      const seq2 = this.eventNodeSequence;
      return seq2.tail.previous.value - seq2.head.next.value;
    }
    get headValue() {
      return this.eventNodeSequence.head.next.value;
    }
    segmentedValueGetter(easingLeft, easingRight) {
      return (t) => {
        const leftValue = this.getValue(easingLeft);
        const rightValue = this.getValue(easingRight);
        const timeDelta = easingRight - easingLeft;
        const delta = rightValue - leftValue;
        if (delta === 0) {
          return 0;
        }
        return (this.getValue(easingLeft + timeDelta * t) - leftValue) / delta;
      };
    }
    static checkCircularReference(seq2, template) {
      const seq22 = template.eventNodeSequence;
      if (seq2 === seq22) {
        return true;
      }
      if (seq22.hasReferenceTo(seq2)) {
        return true;
      }
      return false;
    }
  };
  var WrapperEasing = class extends Easing {
    // 需要一对面对面节点
    constructor(evaluator, start, end, name2) {
      super();
      this.evaluator = evaluator;
      this.start = start;
      this.end = end;
      this.name = name2;
    }
    getValue(t) {
      const end = this.end;
      const start = this.start;
      return (this.evaluator.func(t) - start) / (end - start);
    }
    dump() {
      return {
        type: 4 /* wrapper */,
        identifier: this.name
      };
    }
  };
  var TemplateEasingLib = class {
    // 被迫给一个静态方法进行依赖注入，恨死你了，ESM
    constructor(getNewSequence, ExpressionEvaluatorCon) {
      this.getNewSequence = getNewSequence;
      this.ExpressionEvaluatorCon = ExpressionEvaluatorCon;
      __publicField(this, "easings", /* @__PURE__ */ new Map());
      __publicField(this, "wrapperEasings", /* @__PURE__ */ new Map());
    }
    getOrNew(name2) {
      const DEFAULT_TEMPLATE_LENGTH = env_default.DEFAULT_TEMPLATE_LENGTH;
      if (this.easings.has(name2)) {
        return this.easings.get(name2);
      } else {
        const easing = new TemplateEasing(name2, this.getNewSequence(5 /* easing */, DEFAULT_TEMPLATE_LENGTH));
        easing.eventNodeSequence.id = "*" + name2;
        this.easings.set(name2, easing);
        return easing;
      }
    }
    readWrapperEasings(data) {
      const len = data.length;
      for (let i = 0; i < len; i++) {
        const datum = data[i];
        this.wrapperEasings.set(datum.id, new WrapperEasing(new this.ExpressionEvaluatorCon(datum.jsExpr), datum.start, datum.end, datum.id));
      }
    }
    getWrapper(name2) {
      return this.wrapperEasings.get(name2);
    }
    /**
     * 注册一个模板缓动，但不会实现它
     * register a template easing when reading eventNodeSequences, but does not implement it immediately
     */
    require(name2) {
      this.easings.set(name2, new TemplateEasing(name2, null));
    }
    implement(name2, sequence) {
      this.easings.get(name2).eventNodeSequence = sequence;
    }
    /**
     * 检查所有模板缓动是否实现
     * check if all easings are implemented
     * 应当在读取完所有模板缓动后调用
     * should be invoked after all template easings are read
     */
    check() {
      for (const [name2, easing] of this.easings) {
        if (!easing.eventNodeSequence) {
          err.UNIMPLEMENTED_TEMPLATE_EASING(name2).warn();
        }
      }
    }
    get(key) {
      return this.easings.get(key);
    }
    dump(eventNodeSequences) {
      const customEasingDataList = [];
      for (const [key, templateEasing] of this.easings) {
        const eventNodeSequence = templateEasing.eventNodeSequence;
        if (eventNodeSequences.has(eventNodeSequence)) {
          continue;
        }
        eventNodeSequences.add(eventNodeSequence);
        customEasingDataList.push({
          name: key,
          content: eventNodeSequence.id
          // 这里只存储编号，具体内容在保存时再编码
        });
      }
      return customEasingDataList;
    }
    dumpWrapperEasings() {
      const wrapperEasingDataList = [];
      for (const [key, wrapperEasing] of this.wrapperEasings) {
        wrapperEasingDataList.push({
          id: key,
          jsExpr: wrapperEasing.evaluator.jsExpr,
          start: wrapperEasing.start,
          end: wrapperEasing.end
        });
      }
      return wrapperEasingDataList;
    }
  };
  var linearEasing = new NormalEasing(linear);
  var fixedEasing = new NormalEasing((x) => x === 1 ? 1 : 0);
  var easingMap = {
    "fixed": { out: fixedEasing, in: fixedEasing, inout: fixedEasing },
    "linear": { out: linearEasing, in: linearEasing, inout: linearEasing },
    "sine": { in: new NormalEasing(easeInSine), out: new NormalEasing(easeOutSine), inout: new NormalEasing(easeInOutSine) },
    "quad": { in: new NormalEasing(easeInQuad), out: new NormalEasing(easeOutQuad), inout: new NormalEasing(easeInOutQuad) },
    "cubic": { in: new NormalEasing(easeInCubic), out: new NormalEasing(easeOutCubic), inout: new NormalEasing(easeInOutCubic) },
    "quart": { in: new NormalEasing(easeInQuart), out: new NormalEasing(easeOutQuart), inout: new NormalEasing(easeInOutQuart) },
    "quint": { in: new NormalEasing(easeInQuint), out: new NormalEasing(easeOutQuint), inout: new NormalEasing(easeInOutQuint) },
    "expo": { in: new NormalEasing(easeInExpo), out: new NormalEasing(easeOutExpo), inout: new NormalEasing(easeInOutExpo) },
    "circ": { in: new NormalEasing(easeInCirc), out: new NormalEasing(easeOutCirc), inout: new NormalEasing(easeInOutCirc) },
    "back": { in: new NormalEasing(easeInBack), out: new NormalEasing(easeOutBack), inout: new NormalEasing(easeInOutBack) },
    "elastic": { in: new NormalEasing(easeInElastic), out: new NormalEasing(easeOutElastic), inout: new NormalEasing(easeInOutElastic) },
    "bounce": { in: new NormalEasing(easeInBounce), out: new NormalEasing(easeOutBounce), inout: new NormalEasing(easeInOutBounce) }
  };
  for (const funcType in easingMap) {
    for (const easeType in easingMap[funcType]) {
      const easing = easingMap[funcType][easeType];
      easing.funcType = funcType;
      easing.easeType = easeType;
    }
  }
  fixedEasing.funcType = "fixed";
  fixedEasing.easeType = "in";
  var easingArray = [
    fixedEasing,
    linearEasing,
    easingMap.sine.out,
    easingMap.sine.in,
    easingMap.sine.inout,
    easingMap.quad.out,
    easingMap.quad.in,
    easingMap.quad.inout,
    easingMap.cubic.out,
    easingMap.cubic.in,
    easingMap.cubic.inout,
    easingMap.quart.out,
    easingMap.quart.in,
    easingMap.quart.inout,
    easingMap.quint.out,
    easingMap.quint.in,
    easingMap.quint.inout,
    easingMap.circ.out,
    easingMap.circ.in,
    easingMap.circ.inout,
    easingMap.expo.out,
    easingMap.expo.in,
    easingMap.expo.inout,
    easingMap.back.out,
    easingMap.back.in,
    easingMap.back.inout,
    easingMap.elastic.out,
    easingMap.elastic.in,
    easingMap.elastic.inout,
    easingMap.bounce.out,
    easingMap.bounce.in,
    easingMap.bounce.inout
  ];
  easingArray.forEach((easing, index) => {
    easing.id = index;
  });
  var rpeEasingArray = [
    fixedEasing,
    linearEasing,
    // 1
    easingMap.sine.out,
    // 2
    easingMap.sine.in,
    // 3
    easingMap.quad.out,
    // 4
    easingMap.quad.in,
    // 5
    easingMap.sine.inout,
    // 6
    easingMap.quad.inout,
    // 7
    easingMap.cubic.out,
    // 8
    easingMap.cubic.in,
    // 9
    easingMap.quart.out,
    // 10
    easingMap.quart.in,
    // 11
    easingMap.cubic.inout,
    // 12
    easingMap.quart.inout,
    // 13
    easingMap.quint.out,
    // 14
    easingMap.quint.in,
    // 15
    // easingMap.quint.inout,
    easingMap.expo.out,
    // 16
    easingMap.expo.in,
    // 17
    // easingMap.expo.inout,
    easingMap.circ.out,
    // 18
    easingMap.circ.in,
    // 19
    easingMap.back.out,
    // 20
    easingMap.back.in,
    // 21
    easingMap.circ.inout,
    // 22
    easingMap.back.inout,
    // 23
    easingMap.elastic.out,
    // 24
    easingMap.elastic.in,
    // 25
    easingMap.bounce.out,
    // 26
    easingMap.bounce.in,
    // 27
    easingMap.bounce.inout,
    //28
    easingMap.elastic.inout
    // 29
  ];
  rpeEasingArray.forEach((easing, index) => {
    if (!easing) {
      return;
    }
    easing.rpeId = index;
  });
  easingMap.expo.inout.rpeId = 101;
  easingMap.quint.inout.rpeId = 102;

  // node_modules/kipphi/macro.ts
  var getLine = (node, chart) => {
    const canBeId = node.parentSeq.id.match(/#(\d+)/);
    if (!canBeId) {
      return null;
    }
    return chart.judgeLines[parseInt(canBeId[1])];
  };
  var getLineForNote = (note) => {
    return note.parentNode.parentSeq.parentLine;
  };
  var EVENT_MACROS = {
    "line.id": (node, chart) => getLine(node, chart)?.id,
    "line.name": (node, chart) => getLine(node, chart)?.name,
    "line.group": (node, chart) => getLine(node, chart)?.group,
    "node.time": (node) => node.time,
    "node.value": (node) => node.value,
    "seq.id": (node) => node.parentSeq.id,
    "seq.type": (node) => node.parentSeq.type
  };
  var NOTE_MACROS = {
    "note.type": (note) => note.type,
    "note.size": (note) => note.size,
    "note.speed": (note) => note.speed,
    "note.alpha": (note) => note.alpha,
    "note.yOffset": (note) => note.yOffset,
    "note.positionX": (note) => note.positionX,
    "note.visibleBeats": (note) => note.visibleBeats,
    "note.above": (note) => note.above,
    "note.isFake": (note) => note.isFake,
    "note.startTime": (note) => note.startTime,
    "note.endTime": (note) => note.endTime,
    "line.id": (note) => getLineForNote(note).id,
    "line.name": (note) => getLineForNote(note).name,
    "line.group": (note) => getLineForNote(note).group
  };
  var Macro = class {
    /**
     * 
     * @param macro 
     * @param id 
     * @param parametric 是否为参数宏，即是否可以把一个节点作为参数。     
     */
    constructor(macro, id, parametric) {
      this.macro = macro;
      this.id = id;
      this.parametric = parametric;
      __publicField(this, "consumers", /* @__PURE__ */ new Map());
      /**
       * **原形节点**
       * 
       * 作为参数，向其他节点派生数值。
       * 
       * 需要parametric为true。
       * 
       * 如：若节点A存在于这个数组，下标为1：
       * 
       * 节点B设有数值宏，即这个宏，宏表达式： @proto.value + 2。
       * 
       * 那么评估B的宏时可以调用节点A的数值。
       * 
       * 在转储时，是节点存储宏的ID，而不是宏去找节点，因为节点并没有全谱面编号系统。
       */
      __publicField(this, "protoNodes", []);
    }
  };
  var EventMacro = class extends Macro {
    eval(node, chart) {
      let jsExpr = this.parametric ? this.macro.replace(/@proto\.(value|time)/, (k) => {
        return JSON.stringify(this.protoNodes[this.consumers.get(node)][k]) + " ";
      }) : this.macro;
      jsExpr = this.macro.replace(/@([a-z]+\.[a-z])/, (k) => {
        return JSON.stringify(EVENT_MACROS[k](node, chart)) + " ";
      });
      return new Function("return " + jsExpr)();
    }
    checkSyntax() {
      let jsExpr;
      if (this.parametric) {
        jsExpr = this.macro.replace(/@proto\.(value|time)/, (k) => {
          return '"aaa" ';
        });
      } else {
        if (/@proto/.test(this.macro)) {
          return err.PROTO_PRESENT_IN_NONPARAMETRIC(this.id);
        }
      }
      try {
        jsExpr = this.macro.replace(/@([a-z]+\.[a-z])/, (k) => {
          if (!(k in EVENT_MACROS)) {
            throw err.UNKNOWN_MACRO_EXPRESSION(k, this.id);
          }
          return '"aaa" ';
        });
      } catch (e) {
        if (e instanceof KPAError) {
          return e;
        } else {
          throw e;
        }
      }
      try {
        new Function("return " + jsExpr);
      } catch (e) {
        return err.JAVASCRIPT_SYNTAX_ERROR(e, this.id);
      }
    }
    bindNode(node, macroData, pos) {
      if (this.parametric) {
        if (typeof macroData === "string") {
          throw err.PARAMETRIC_MACRO_REQUIRES_PROTO_KEY(pos);
        }
        this.consumers.set(node, macroData[1]);
      } else {
        if (Array.isArray(macroData)) {
          throw err.MACRO_NOT_PARAMETRIC(this.id, pos);
        }
        this.consumers.set(node, -1);
      }
    }
    linkProtoNode(node, id) {
      this.protoNodes[id] = node;
      node.linkedMacros.add(this);
    }
    dumpContent() {
      return {
        id: this.id,
        macro: this.macro,
        parametric: this.parametric ? true : void 0
      };
    }
    /**
     * 为单个节点导出宏名称和参数（若有）
     * @param node 
     * @example
     * return {
     *     start: node.value,
     *     end: node.next.value,
     *     macroStart: node.valueMacro.dumpForNode(node),
     *     macroEnd: node.valueMacro.dumpForNode(node.next),
     *     ...
     * } satisfies EvenDataKPA2
     * 
     */
    dumpForNode(node) {
      if (this.parametric) {
        return [this.id, this.consumers.get(node)];
      } else {
        return this.id;
      }
    }
  };
  var EventMacroValue = class extends EventMacro {
    dumpLinkForNode(node) {
      return [`value:${this.id}`, this.protoNodes.indexOf(node)];
    }
  };
  var EventMacroTime = class extends EventMacro {
    dumpLinkForNode(node) {
      return [`time:${this.id}`, this.protoNodes.indexOf(node)];
    }
  };
  var NoteMacro = class extends Macro {
    eval(note, chart) {
      let jsExpr = this.parametric ? this.macro.replace(/@proto\.(value|time)/, (k) => {
        return JSON.stringify(this.protoNodes[this.consumers.get(note)][k]) + " ";
      }) : this.macro;
      jsExpr = this.macro.replace(/@([a-z]+\.[a-z])/, (k) => {
        return JSON.stringify(NOTE_MACROS[k](note, chart)) + " ";
      });
      return new Function("return " + jsExpr)();
    }
    checkSyntax() {
      let jsExpr;
      if (this.parametric) {
        jsExpr = this.macro.replace(/@proto\.(above|alpha|endTime|isFake|positionX|size|speed|startTime|type|visibleBeats|yOffset)/, (k) => {
          return '"aaa" ';
        });
      } else {
        if (/@proto/.test(this.macro)) {
          return err.PROTO_PRESENT_IN_NONPARAMETRIC(this.id);
        }
      }
      try {
        jsExpr = this.macro.replace(/@([a-z]+\.[a-z])/, (k) => {
          if (!(k in EVENT_MACROS)) {
            throw err.UNKNOWN_MACRO_EXPRESSION(k, this.id);
          }
          return '"aaa" ';
        });
      } catch (e) {
        if (e instanceof KPAError) {
          return e;
        } else {
          throw e;
        }
      }
      try {
        new Function("return " + jsExpr);
      } catch (e) {
        return err.JAVASCRIPT_SYNTAX_ERROR(e, this.id);
      }
    }
    bindNote(note, macroData, pos) {
      if (this.parametric) {
        if (typeof macroData === "string") {
          throw err.PARAMETRIC_MACRO_REQUIRES_PROTO_KEY(pos);
        }
        this.consumers.set(note, macroData[1]);
      } else {
        if (Array.isArray(macroData)) {
          throw err.MACRO_NOT_PARAMETRIC(this.id, pos);
        }
        this.consumers.set(note, -1);
      }
    }
    linkProtoNote(note, id) {
      this.protoNodes[id] = note;
      note.linkedMacros.add(this);
    }
    dumpContent() {
      return {
        id: this.id,
        macro: this.macro,
        parametric: this.parametric ? true : void 0
      };
    }
    /**
     * 为单个节点导出宏名称和参数（若有）
     * @param node 
     * @example
     * return {
     *     start: node.value,
     *     end: node.next.value,
     *     macroStart: node.valueMacro.dumpForNode(node),
     *     macroEnd: node.valueMacro.dumpForNode(node.next),
     *     ...
     * } satisfies EvenDataKPA2
     * 
     */
    dumpForNote(node) {
      if (this.parametric) {
        return [this.id, this.consumers.get(node)];
      } else {
        return this.id;
      }
    }
    dumpLinkForNote(note) {
      return [this.id, this.protoNodes.indexOf(note)];
    }
  };
  var MacroLib = class {
    constructor() {
      __publicField(this, "timeMacros", /* @__PURE__ */ new Map());
      __publicField(this, "valueMacros", /* @__PURE__ */ new Map());
      __publicField(this, "noteMacros", /* @__PURE__ */ new Map());
      __publicField(this, "macroEvaluators", /* @__PURE__ */ new Map());
    }
    dumpTimeMacros() {
      const arr = [];
      for (const [_, macro] of this.timeMacros) {
        arr.push(macro.dumpContent());
      }
      return arr;
    }
    readTimeMacros(data) {
      const len = data.length;
      for (let i = 0; i < len; i++) {
        const datum = data[i];
        const macro = new EventMacroTime(datum.macro, datum.id, datum.parametric);
        this.timeMacros.set(datum.id, macro);
      }
    }
    dumpNoteMacros() {
      const arr = [];
      for (const [_, macro] of this.noteMacros) {
        arr.push(macro.dumpContent());
      }
      return arr;
    }
    readNoteMacros(data) {
      const len = data.length;
      for (let i = 0; i < len; i++) {
        const datum = data[i];
        const macro = new NoteMacro(datum.macro, datum.id, datum.parametric);
        this.noteMacros.set(datum.id, macro);
      }
    }
    dumpValueMacros() {
      const arr = [];
      for (const [_, macro] of this.valueMacros) {
        arr.push(macro.dumpContent());
      }
      return arr;
    }
    readValueMacros(data) {
      const len = data.length;
      for (let i = 0; i < len; i++) {
        const datum = data[i];
        const macro = new EventMacroValue(datum.macro, datum.id, datum.parametric);
        this.valueMacros.set(datum.id, macro);
      }
    }
    dumpMacroEvaluators() {
      const arr = [];
      for (const [_, ev] of this.macroEvaluators) {
        arr.push({
          id: ev.id,
          macro: ev.expression
        });
      }
      return arr;
    }
    readMacroEvaluators(data) {
      const len = data.length;
      for (let i = 0; i < len; i++) {
        const datum = data[i];
        this.macroEvaluators.set(datum.id, new MacroEvaluator(datum.macro, datum.id));
      }
    }
  };

  // node_modules/kipphi/evaluator.ts
  var Evaluator = class {
  };
  var clamp = (left, right, val) => left > val ? left : right < val ? right : val;
  var EasedEvaluator = class extends Evaluator {
    constructor(easing) {
      super();
      __publicField(this, "easing");
      this.easing = easing;
    }
    eval(startNode, beatsOrSeconds, timeCalculator) {
      const next = startNode.next;
      const nextValue = startNode.next.value;
      const value = startNode.value;
      if (nextValue === value) {
        return value;
      }
      if (timeCalculator) {
        const startSecs = timeCalculator.toSeconds(TC2.toBeats(startNode.time));
        const endSecs = timeCalculator.toSeconds(TC2.toBeats(next.time));
        const current = beatsOrSeconds - startSecs;
        const timeDelta = endSecs - startSecs;
        return this.convert(value, nextValue, this.easing.getValue(clamp(0, 1, current / timeDelta)));
      } else {
        const timeDelta = TC2.getDelta(next.time, startNode.time);
        const current = beatsOrSeconds - TC2.toBeats(startNode.time);
        return this.convert(value, nextValue, this.easing.getValue(clamp(0, 1, current / timeDelta)));
      }
    }
    static getEvaluatorFromEasing(type, easing, interpretedAs) {
      const easingIsNormal = easing instanceof NormalEasing;
      switch (type) {
        case 0 /* numeric */:
          return easingIsNormal ? NumericEasedEvaluator.evaluatorsOfNormalEasing[easing.rpeId] : new NumericEasedEvaluator(easing);
        case 1 /* color */:
          return easingIsNormal ? ColorEasedEvaluator.evaluatorsOfNormalEasing[easing.rpeId] : new ColorEasedEvaluator(easing);
        case 2 /* text */:
          return easingIsNormal ? TextEasedEvaluator.evaluatorsOfNoEzAndItpAs[easing.rpeId][interpretedAs ?? 0 /* str */] : new TextEasedEvaluator(easing, interpretedAs);
      }
    }
  };
  var _NumericEasedEvaluator = class _NumericEasedEvaluator extends EasedEvaluator {
    constructor(easing) {
      super(easing);
      __publicField(this, "cache");
    }
    dumpFor() {
      return this.cache ?? (this.cache = {
        type: 0 /* eased */,
        easing: this.easing.dump()
      });
    }
    convert(start, end, progress) {
      return start + progress * (end - start);
    }
    deriveWithEasing(easing) {
      if (easing instanceof NormalEasing) {
        return _NumericEasedEvaluator.evaluatorsOfNormalEasing[easing.rpeId];
      } else {
        return new _NumericEasedEvaluator(easing);
      }
    }
  };
  __publicField(_NumericEasedEvaluator, "default", new _NumericEasedEvaluator(linearEasing));
  __publicField(_NumericEasedEvaluator, "evaluatorsOfNormalEasing", rpeEasingArray.map((easing) => new _NumericEasedEvaluator(easing)));
  var NumericEasedEvaluator = _NumericEasedEvaluator;
  var _ColorEasedEvaluator = class _ColorEasedEvaluator extends EasedEvaluator {
    constructor(easing) {
      super(easing);
    }
    dumpFor() {
      return {
        type: 0 /* eased */,
        easing: this.easing.dump()
      };
    }
    convert(start, end, progress) {
      const r = start[0] === end[0] ? start[0] : start[0] + (end[0] - start[0]) * progress;
      const g = start[1] === end[1] ? start[1] : start[1] + (end[1] - start[1]) * progress;
      const b = start[2] === end[2] ? start[2] : start[2] + (end[2] - start[2]) * progress;
      return [r, g, b];
    }
    deriveWithEasing(easing) {
      if (easing instanceof NormalEasing) {
        return _ColorEasedEvaluator.evaluatorsOfNormalEasing[easing.rpeId];
      } else {
        return new _ColorEasedEvaluator(easing);
      }
    }
  };
  __publicField(_ColorEasedEvaluator, "default", new _ColorEasedEvaluator(linearEasing));
  __publicField(_ColorEasedEvaluator, "evaluatorsOfNormalEasing", rpeEasingArray.map((easing) => new _ColorEasedEvaluator(easing)));
  var ColorEasedEvaluator = _ColorEasedEvaluator;
  var _TextEasedEvaluator = class _TextEasedEvaluator extends EasedEvaluator {
    constructor(easing, interpretedAs = 0 /* str */) {
      super(easing);
      this.interpretedAs = interpretedAs;
    }
    dumpFor() {
      return {
        type: 0 /* eased */,
        easing: this.easing.dump(),
        interpretedAs: this.interpretedAs
      };
    }
    convert(value, nextValue, progress) {
      const interpretedAs = this.interpretedAs;
      if (interpretedAs === 2 /* float */) {
        const start = parseFloat(value);
        const delta = parseFloat(nextValue) - start;
        return (start + progress * delta).toFixed(3) + "";
      } else if (interpretedAs === 1 /* int */) {
        const start = parseInt(value);
        const delta = parseInt(nextValue) - start;
        return start + Math.floor(progress * delta) + "";
      } else if (value.startsWith(nextValue)) {
        const startLen = value.length;
        const deltaLen = nextValue.length - startLen;
        const len = startLen + Math.floor(deltaLen * progress);
        return value.substring(0, len);
      } else if (nextValue.startsWith(value)) {
        const startLen = value.length;
        const deltaLen = nextValue.length - startLen;
        const len = startLen + Math.floor(deltaLen * progress);
        return nextValue.substring(0, len);
      } else {
        return value;
      }
    }
    deriveWithEasing(easing) {
      if (easing instanceof NormalEasing) {
        return _TextEasedEvaluator.evaluatorsOfNoEzAndItpAs[easing.rpeId][this.interpretedAs];
      } else {
        return new _TextEasedEvaluator(easing, this.interpretedAs);
      }
    }
  };
  __publicField(_TextEasedEvaluator, "default", new _TextEasedEvaluator(linearEasing, 0 /* str */));
  __publicField(_TextEasedEvaluator, "evaluatorsOfNoEzAndItpAs", rpeEasingArray.map((easing) => [
    new _TextEasedEvaluator(easing, 0 /* str */),
    new _TextEasedEvaluator(easing, 1 /* int */),
    new _TextEasedEvaluator(easing, 2 /* float */)
  ]));
  var TextEasedEvaluator = _TextEasedEvaluator;
  var MacroEvaluator = class extends Evaluator {
    constructor(expression, id) {
      super();
      this.expression = expression;
      this.id = id;
      __publicField(this, "consumers", /* @__PURE__ */ new Map());
    }
    compile(node, chart) {
      const jsExpr = this.expression.replace(/@([a-z\.]+)/, (k) => {
        return JSON.stringify(EVENT_MACROS[k](node, chart)) + " ";
      }).replace(/@\{\{(.+?)\}\}/g, (k) => {
        const replaced = k.replace(new RegExp(Object.keys(EVENT_MACROS).join("|"), "g"), (k2) => {
          return JSON.stringify(EVENT_MACROS[k2](node, chart)) + " ";
        });
        return JSON.stringify(new Function("return " + replaced)()) + " ";
      });
      return new ExpressionEvaluator(jsExpr);
    }
    assignTo(node, chart) {
      node.evaluator = this;
      this.consumers.set(node, this.compile(node, chart));
    }
    eval(event, beats, timeCalculator) {
      return this.consumers.get(event).eval(event, beats, timeCalculator);
    }
    dumpFor(node) {
      return {
        type: 2 /* macro */,
        name: this.id,
        compiled: this.consumers.get(node).jsExpr
      };
    }
    dumpContent() {
      return {
        id: this.id,
        macro: this.expression
      };
    }
  };
  var ExpressionEvaluator = class extends Evaluator {
    constructor(jsExpr) {
      super();
      this.jsExpr = jsExpr;
      __publicField(this, "func");
      this.func = new Function("t", "return " + jsExpr);
    }
    eval(startNode, beatsOrSecs, timeCalculator) {
      if (timeCalculator) {
        const startSecs = timeCalculator.toSeconds(TC2.toBeats(startNode.time));
        const endSecs = timeCalculator.toSeconds(TC2.toBeats(startNode.next.time));
        const current = beatsOrSecs - startSecs;
        const timeDelta = endSecs - startSecs;
        return this.func(current / timeDelta);
      } else {
        const next = startNode.next;
        const timeDelta = TC2.getDelta(next.time, startNode.time);
        const current = beatsOrSecs - TC2.toBeats(startNode.time);
        return this.func(current / timeDelta);
      }
    }
    dumpFor() {
      return {
        type: 1 /* expressionbased */,
        jsExpr: this.jsExpr
      };
    }
  };

  // node_modules/kipphi/jumparray.ts
  var JumpArray = class {
    /**
     * 
     * @param head 链表头
     * @param tail 链表尾
     * @param originalListLength 
     * @param effectiveBeats 有效拍数（等同于音乐拍数）
     * @param endNextFn 接收一个节点，返回该节点分管区段拍数，并给出下个节点。若抵达尾部，返回[null, null]（停止遍历的条件是抵达尾部而不是得到null）
     * @param nextFn 接收一个节点，返回下个节点。如果应当停止，返回false。
     */
    constructor(head, tail, originalListLength, effectiveBeats, endNextFn, nextFn, resolveLastNode = (node) => node) {
      this.endNextFn = endNextFn;
      this.nextFn = nextFn;
      this.resolveLastNode = resolveLastNode;
      __publicField(this, "header");
      __publicField(this, "tailer");
      __publicField(this, "array");
      __publicField(this, "averageBeats");
      __publicField(this, "effectiveBeats");
      __publicField(this, "goPrev");
      __publicField(this, "MINOR_SCALE_COUNT", env_default.JUMPARRAY_MINOR_SCALE_COUNT);
      this.header = head;
      this.tailer = tail;
      const listLength = Math.max(env_default.JUMPARRAY_MIN_LENGTH, Math.min(originalListLength * 4, env_default.JUMPARRAY_MAX_LENGTH));
      const averageBeats = Math.pow(2, Math.ceil(Math.log2(effectiveBeats / listLength)));
      const exactLength = Math.ceil(effectiveBeats / averageBeats);
      const jumpArray = new Array(exactLength);
      this.array = jumpArray;
      this.averageBeats = averageBeats;
      this.effectiveBeats = exactLength * averageBeats;
      this.updateRange(head, tail);
    }
    updateEffectiveBeats(val) {
      this.effectiveBeats = val;
      const averageBeats = this.averageBeats;
      const exactLength = Math.ceil(val / averageBeats);
      const currentLength = this.array.length;
      if (exactLength < currentLength) {
        this.array.splice(exactLength, currentLength - exactLength);
      }
    }
    updateAverageBeats() {
      const length = this.array.length;
      if (length >= 1024) {
        return;
      }
      let crowded = 0;
      for (let i = 0; i < 50; i++) {
        const index = Math.floor(Math.random() * length);
        if (Array.isArray(this.array[index])) {
          crowded++;
        }
      }
      if (crowded > 30) {
        this.averageBeats /= 2;
        this.updateRange(this.header, this.tailer);
      }
    }
    /**
     * 
     * @param firstNode 不含
     * @param lastNode 含
     */
    updateRange(firstNode, lastNode) {
      const { endNextFn, effectiveBeats, resolveLastNode } = this;
      lastNode = resolveLastNode(lastNode);
      const MINOR_PARTS = this.MINOR_SCALE_COUNT;
      const fillMinor = (startTime, endTime) => {
        const minorArray = jumpArray[jumpIndex];
        const currentJumpBeats = jumpIndex * averageBeats;
        const startsFrom = startTime < currentJumpBeats ? 0 : Math.ceil((startTime - currentJumpBeats) / minorBeats);
        const endsBefore = endTime > currentJumpBeats + averageBeats ? MINOR_PARTS : Math.ceil((endTime - currentJumpBeats) / minorBeats);
        for (let minorIndex = startsFrom; minorIndex < endsBefore; minorIndex++) {
          minorArray[minorIndex] = currentNode;
        }
      };
      const jumpArray = this.array;
      const averageBeats = this.averageBeats;
      const minorBeats = averageBeats / MINOR_PARTS;
      let [previousEndTime, currentNode] = endNextFn(firstNode);
      let jumpIndex = Math.floor(previousEndTime / averageBeats);
      for (; ; ) {
        let [endTime, nextNode] = endNextFn(currentNode);
        if (endTime === null) {
          endTime = effectiveBeats;
        }
        if (endTime >= previousEndTime) {
          while (endTime >= (jumpIndex + 1) * averageBeats) {
            if (Array.isArray(jumpArray[jumpIndex])) {
              fillMinor(previousEndTime, endTime);
            } else {
              jumpArray[jumpIndex] = currentNode;
            }
            jumpIndex++;
          }
          const currentJumpBeats = jumpIndex * averageBeats;
          if (endTime > currentJumpBeats) {
            const minor2 = jumpArray[jumpIndex];
            if (!Array.isArray(minor2)) {
              jumpArray[jumpIndex] = new Array(MINOR_PARTS);
            }
            fillMinor(previousEndTime, endTime);
          }
          previousEndTime = endTime;
        }
        if (currentNode === lastNode) {
          currentNode = nextNode;
          break;
        }
        currentNode = nextNode;
      }
      const minor = jumpArray[jumpIndex];
      if (Array.isArray(minor)) {
        if (!minor[MINOR_PARTS - 1]) {
          if (!currentNode) {
            currentNode = this.tailer;
            fillMinor(previousEndTime, effectiveBeats);
            return;
          }
          do {
            let [endTime, nextNode] = endNextFn(currentNode);
            if (endTime === null) {
              endTime = this.effectiveBeats;
            }
            if (endTime > previousEndTime) {
              fillMinor(previousEndTime, endTime);
              previousEndTime = endTime;
            }
            currentNode = nextNode;
          } while (previousEndTime < (jumpIndex + 1) * averageBeats);
        }
      }
    }
    getPreviousOf(node, beats) {
      const jumpAverageBeats = this.averageBeats;
      const jumpPos = Math.floor(beats / jumpAverageBeats);
      const rest = beats - jumpPos * jumpAverageBeats;
      const MINOR_PARTS = this.MINOR_SCALE_COUNT;
      for (let i = jumpPos; i >= 0; i--) {
        const canBeNodeOrArray = this.array[i];
        if (Array.isArray(canBeNodeOrArray)) {
          const minorIndex = Math.floor(rest / (jumpAverageBeats / MINOR_PARTS)) - 1;
          for (let j = minorIndex; j >= 0; j--) {
            const minorNode = canBeNodeOrArray[j];
            if (minorNode !== node) {
              return minorNode;
            }
          }
        }
      }
      return this.header;
    }
    /**
     * 
     * @param beats 拍数
     * @ param usePrev 可选，若设为true，则在取到事件头部时会返回前一个事件（即视为左开右闭）
     * @returns 时间索引链表的节点，一般不是head
     */
    getNodeAt(beats) {
      if (beats < 0) {
        return this.header.next;
      }
      if (beats >= this.effectiveBeats) {
        return this.tailer;
      }
      const MINOR_PARTS = this.MINOR_SCALE_COUNT;
      const jumpAverageBeats = this.averageBeats;
      const jumpPos = Math.floor(beats / jumpAverageBeats);
      const rest = beats - jumpPos * jumpAverageBeats;
      const nextFn = this.nextFn;
      const canBeNodeOrArray = this.array[jumpPos];
      let node = Array.isArray(canBeNodeOrArray) ? canBeNodeOrArray[Math.floor(rest / (jumpAverageBeats / MINOR_PARTS))] : canBeNodeOrArray;
      if (node.type === 1 /* TAIL */) {
        return node;
      }
      if (!node) {
        console.warn("No node:", node, beats);
        throw new Error();
      }
      let next;
      while (next = nextFn(node, beats)) {
        node = next;
        if (node.type === 1 /* TAIL */) {
          break;
        }
      }
      return node;
    }
  };

  // node_modules/kipphi/event.ts
  var EventNodeLike = class {
    constructor(type) {
      __publicField(this, "type");
      /** 后一个事件节点 */
      __publicField(this, "next", null);
      /** 前一个事件节点 */
      __publicField(this, "previous", null);
      __publicField(this, "parentSeq");
      this.type = type;
    }
  };
  var EventNode = class _EventNode extends EventNodeLike {
    constructor(time, value) {
      super(2 /* MIDDLE */);
      __publicField(this, "time");
      __publicField(this, "value");
      __publicField(this, "evaluator");
      __publicField(this, "macro");
      __publicField(this, "linkedMacros", /* @__PURE__ */ new Set());
      this.time = TC2.validateIp([...time]);
      this.value = value ?? 0;
      if (typeof value === "number") {
        this.evaluator = NumericEasedEvaluator.default;
      } else if (typeof value === "string") {
        this.evaluator = TextEasedEvaluator.default;
      } else {
        this.evaluator = ColorEasedEvaluator.default;
      }
    }
    clone(offset) {
      const ret = new this.constructor(offset ? TC2.add(this.time, offset) : this.time, this.value);
      ret.evaluator = this.evaluator;
      return ret;
    }
    //#region 
    /**
     * 
     * @param data 
     * @param templates 
     * @returns 
     * @deprecated
     */
    static getEasing(data, templates, notSegmented = false) {
      if (data.bezier) {
        const bp = data.bezierPoints;
        const easing = new BezierEasing([bp[0], bp[1]], [bp[2], bp[3]]);
        return easing;
      } else if (typeof data.easingType === "string") {
        return templates.get(data.easingType);
      } else if (typeof data.easingType === "number" && data.easingType !== 0) {
        return rpeEasingArray[data.easingType];
      } else if (data.start === data.end) {
        return fixedEasing;
      } else {
        return linearEasing;
      }
    }
    /**
     * 
     * @param data 
     * @param templates 
     * @returns 
     * @deprecated
     */
    static getEvaluator(data, templates, interpreteAs) {
      const left = data.easingLeft;
      const right = data.easingRight;
      const wrap = (easing) => {
        if (typeof data.start === "number") {
          return new NumericEasedEvaluator(easing);
        } else if (typeof data.start === "string") {
          return new TextEasedEvaluator(easing, interpreteAs);
        } else {
          return new ColorEasedEvaluator(easing);
        }
      };
      if (left && right && (left !== 0 || right !== 1)) {
        return wrap(new SegmentedEasing(_EventNode.getEasing(data, templates), left, right));
      }
      if (data.bezier) {
        const bp = data.bezierPoints;
        const easing = new BezierEasing([bp[0], bp[1]], [bp[2], bp[3]]);
        return wrap(easing);
      } else if (data.isParametric) {
        if (typeof data.easingType !== "string") {
          throw new Error("Invalid easing: " + data.easingType);
        }
        return new ExpressionEvaluator(data.easingType);
      } else if (typeof data.easingType === "string") {
        return wrap(templates.get(data.easingType));
      } else if (typeof data.easingType === "number" && data.easingType !== 0) {
        return wrap(rpeEasingArray[data.easingType]);
      } else if (data.start === data.end) {
        return wrap(fixedEasing);
      } else {
        return wrap(linearEasing);
      }
    }
    /**
     * constructs EventStartNode and EventEndNode from EventDataRPE
     * @param data 
     * @param templates 
     * @returns 
     */
    static fromEvent(data, chart) {
      const start = new EventStartNode(data.startTime, data.start);
      const end = new EventEndNode(data.endTime, data.end);
      start.evaluator = _EventNode.getEvaluator(data, chart.templateEasingLib);
      _EventNode.connect(start, end);
      return [start, end];
    }
    static fromTextEvent(data, templates) {
      let startValue = data.start;
      let endValue = data.end;
      let interpreteAs = 0 /* str */;
      if (/%P%/.test(startValue) && /%P%/.test(endValue)) {
        startValue = startValue.replace(/%P%/g, "");
        endValue = endValue.replace(/%P%/g, "");
        if (startValue.includes(".") || startValue.includes("e") || startValue.includes("E") || endValue.includes(".") || endValue.includes("e") || endValue.includes("E")) {
          startValue = parseFloat(startValue) + "";
          endValue = parseFloat(endValue) + "";
          interpreteAs = 2 /* float */;
        } else {
          startValue = parseInt(startValue) + "";
          endValue = parseInt(endValue) + "";
          interpreteAs = 1 /* int */;
        }
      }
      const start = new EventStartNode(data.startTime, startValue);
      const end = new EventEndNode(data.endTime, endValue);
      start.evaluator = _EventNode.getEvaluator(data, templates, data.interpreteAs ?? interpreteAs);
      _EventNode.connect(start, end);
      return [start, end];
    }
    static connect(node1, node2) {
      node1.next = node2;
      node2.previous = node1;
      if (node1 && node2) {
        node2.parentSeq = node1.parentSeq;
      }
    }
    /**
     * 
     * @param endNode 
     * @param startNode 
     * @returns 应该在何范围内更新跳数组
     */
    static removeNodePair(endNode, startNode) {
      const prev = endNode.previous;
      const next = startNode.next;
      prev.next = next;
      next.previous = prev;
      endNode.previous = null;
      startNode.next = null;
      endNode.parentSeq = null;
      startNode.parentSeq = null;
      return [this.previousStartOfStart(prev), this.nextStartOfEnd(next)];
    }
    static insert(node, tarPrev) {
      const tarNext = tarPrev.next;
      if (node.previous.type === 0 /* HEAD */) {
        throw err.CANNOT_INSERT_BEFORE_HEAD();
      }
      this.connect(tarPrev, node.previous);
      node.parentSeq = node.previous.parentSeq;
      this.connect(node, tarNext);
      return [this.previousStartOfStart(tarPrev), this.nextStartOfEnd(tarNext)];
    }
    /**
     * 
     * @param node 
     * @returns the next node if it is a tailer, otherwise the next start node
     */
    static nextStartOfStart(node) {
      return node.next.type === 1 /* TAIL */ ? node.next : node.next.next;
    }
    /**
     * 
     * @param node 
     * @returns itself if node is a tailer, otherwise the next start node
     */
    static nextStartOfEnd(node) {
      return node.type === 1 /* TAIL */ ? node : node.next;
    }
    static previousStartOfStart(node) {
      return node.previous.type === 0 /* HEAD */ ? node.previous : node.previous.previous;
    }
    /**
     * It does not return the start node which form an event with it.
     * @param node 
     * @returns 
     */
    static secondPreviousStartOfEnd(node) {
      return this.previousStartOfStart(node.previous);
    }
    static nextStartInJumpArray(node) {
      if (node.next.next.isLastStart()) {
        return node.next.next.next;
      } else {
        return node.next.next;
      }
    }
    /**
     * 获得一对背靠背的节点。不适用于第一个StartNode
     * @param node 
     * @returns 
     */
    static getEndStart(node) {
      if (node instanceof EventStartNode) {
        if (node.isFirstStart()) {
          throw new Error("Cannot get previous start node of the first start node");
        }
        return [node.previous, node];
      } else if (node instanceof EventEndNode) {
        return [node, node.next];
      } else {
        throw new Error("unreachable");
      }
    }
    static getStartEnd(node) {
      if (node instanceof EventStartNode) {
        return [node, node.next];
      } else if (node instanceof EventEndNode) {
        return [node.previous, node];
      } else {
        throw new Error("unreachable");
      }
    }
    static setToNewOrderedArray(dest, set2) {
      const nodes = [...set2];
      nodes.sort((a, b) => TC2.gt(a.time, b.time) ? 1 : -1);
      const offset = TC2.sub(dest, nodes[0].time);
      return [nodes, nodes.map((node) => node.clonePair(offset))];
    }
    static belongToSequence(nodes, sequence) {
      for (const each of nodes) {
        if (each.parentSeq !== sequence) {
          return false;
        }
      }
      return true;
    }
    /**
     * 检验这些节点对是不是连续的
     * 如果不是不能封装为模板缓动
     * @param nodes 有序开始节点数组，必须都是带结束节点的（背靠背）（第一个除外）
     * @returns 
     */
    static isContinuous(nodes) {
      const l = nodes.length;
      let nextNode = nodes[0];
      for (let i = 0; i < l - 1; i++) {
        const node = nextNode;
        nextNode = nodes[i + 1];
        if (node.next !== nextNode.previous) {
          return false;
        }
      }
      return true;
    }
    // #endregion
  };
  var EventStartNode = class extends EventNode {
    constructor(time, value) {
      super(time, value);
      __publicField(this, "next");
      __publicField(this, "previous");
      __publicField(this, "macroTime", null);
      /** 
       * 对于速度事件，从0时刻到此节点的总积分
       */
      __publicField(this, "floorPosition", 0);
      __publicField(this, "parentSeq");
    }
    /**
     * 因为是RPE和KPA共用的方法所以easingType可以为字符串
     * @returns 
     */
    dump() {
      const endNode = this.next;
      return {
        start: this.value,
        end: endNode.value,
        startTime: this.time,
        endTime: endNode.time,
        evaluator: this.evaluator.dumpFor(this),
        macroStart: this.macro?.dumpForNode(this),
        macroEnd: this.macro?.dumpForNode(endNode),
        macroStartTime: this.macroTime?.dumpForNode(this),
        // 没有macroEndTime
        startLinkedMacro: [...this.linkedMacros].map((macro) => macro.dumpLinkForNode(this)),
        endLinkedMacro: [...endNode.linkedMacros].map((macro) => macro.dumpLinkForNode(endNode))
      };
    }
    dumpAsFinal() {
      return {
        start: this.value,
        startTime: this.time,
        evaluator: this.evaluator.dumpFor(this),
        macro: this.macro?.dumpForNode(this),
        macroTime: this.macroTime?.dumpForNode(this),
        linkedMacro: [...this.linkedMacros].map((macro) => macro.dumpLinkForNode(this))
      };
    }
    getValueAt(beatsOrSecs, timeCalculator) {
      if (this.next.type === 1 /* TAIL */) {
        return this.value;
      }
      return this.evaluator.eval(this, beatsOrSecs, timeCalculator);
    }
    getSpeedValueAt(beats) {
      if (this.next.type === 1 /* TAIL */) {
        return this.value;
      }
      const timeDelta = TC2.getDelta(this.next.time, this.time);
      const valueDelta = this.next.value - this.value;
      const current = beats - TC2.toBeats(this.time);
      return this.value + linearEasing.getValue(current / timeDelta) * valueDelta;
    }
    /**
     * 积分获取位移
     */
    getLocalFloorPos(beats, timeCalculator) {
      return timeCalculator.segmentToSeconds(TC2.toBeats(this.time), beats) * (this.value + this.getSpeedValueAt(beats)) / 2 * 120;
    }
    getFullLocalFloorPos(timeCalculator) {
      if (this.next.type === 1 /* TAIL */) {
        console.log(this);
        throw err.CANNOT_GET_FULL_INTEGRAL_OF_FINAL_START_NODE();
      }
      const end = this.next;
      const endBeats = TC2.toBeats(end.time);
      const startBeats = TC2.toBeats(this.time);
      return timeCalculator.segmentToSeconds(startBeats, endBeats) * (this.value + end.value) / 2 * 120;
    }
    isFirstStart() {
      return this.previous && this.previous.type === 0 /* HEAD */;
    }
    isLastStart() {
      return this.next && this.next.type === 1 /* TAIL */;
    }
    isSpeed() {
      return this.parentSeq.type === 4 /* speed */;
    }
    clone(offset) {
      return super.clone(offset);
    }
    clonePair(offset) {
      const previous = this.previous;
      const isFirst = previous.type === 0 /* HEAD */;
      const endNode = isFirst ? null : this.previous.clone(offset);
      const startNode = this.clone(offset);
      if (!isFirst)
        EventNode.connect(endNode, startNode);
      return startNode;
    }
  };
  var EventEndNode = class extends EventNode {
    constructor(time, value) {
      super(time, value);
      __publicField(this, "next");
      __publicField(this, "previous");
    }
    // @ts-expect-error 这里没有类型安全问题
    get parentSeq() {
      return this.previous?.parentSeq || null;
    }
    set parentSeq(_parent) {
    }
    getValueAt(beats) {
      return this.previous.getValueAt(beats);
    }
    clone(offset) {
      return super.clone(offset);
    }
  };
  var EventNodeSequence = class _EventNodeSequence {
    constructor(type, effectiveBeats) {
      this.type = type;
      this.effectiveBeats = effectiveBeats;
      // 泛型的传染性这一块
      /**
       * @deprecated 谱面属性未实装，以后有必要的时候会添加为其赋值的逻辑
       */
      __publicField(this, "chart");
      /** 标识名默认遵循`#${lineid}.${layerid}.${typename}`格式
       * id follows the format `#${lineid}.${layerid}.${typename}` by default
       */
      __publicField(this, "id");
      __publicField(this, "head");
      __publicField(this, "tail");
      __publicField(this, "jump");
      __publicField(this, "listLength");
      /** 一定是二的幂，避免浮点误差 */
      __publicField(this, "jumpAverageBeats");
      /**
       * 用于速度事件优化
       */
      __publicField(this, "monotonicity", 2 /* swinging */);
      /**
       * 使用了该序列的判定线，当前仅用于速度事件对fp的更新
       */
      __publicField(this, "consumerLines", /* @__PURE__ */ new Set());
      this.head = new EventNodeLike(0 /* HEAD */);
      this.tail = new EventNodeLike(1 /* TAIL */);
      this.head.parentSeq = this.tail.parentSeq = this;
      this.listLength = 1;
    }
    /**
     * 获取指定事件类型的事件默认值。
     * Get the default value of the specified event type.
     * 
     * 对于文字事件，默认值为空字符串。
     * 
     * 对于缩放事件，默认值为1.0。
     * 
     * 对于颜色事件，默认值为黑色（[0, 0, 0]）。
     * 
     * 对于速度事件，默认值为10（1200像素/秒）。
     * 
     * 对于一般数值事件，默认值为0。
     */
    static getDefaultValueFromEventType(type) {
      return type === 4 /* speed */ ? 10 : type === 7 /* scaleX */ || type === 8 /* scaleY */ ? 1 : type === 9 /* text */ ? "" : type === 10 /* color */ ? [255, 255, 255] : 0;
    }
    /**
     * 从RPEJSON数据创建一个事件序列。
     * 
     * KPAJSON 1.x也会使用此接口
     * @param type 事件类型（不是数值类型，也不是数值ECMAScript类型）
     * @param data 事件数据的数组
     * @param chart 
     * @param pos 当前事件序列应当具有什么ID（用于报错和警告，外部调用可以写空字符串）
     * @param endValue 结束值（RPEJSON没有）
     * @returns 
     */
    static fromRPEJSON(type, data, chart, pos, endValue) {
      const { templateEasingLib: templates } = chart;
      data.sort((a, b) => TC2.cmp(a.startTime, b.startTime));
      const length = data.length;
      const seq2 = new _EventNodeSequence(type, type === 5 /* easing */ ? TC2.toBeats(data[length - 1].endTime) : chart.effectiveBeats);
      let listLength = length;
      let lastEnd = seq2.head;
      if (data[0] && TC2.ne(data[0].startTime, [0, 0, 1])) {
        const value = data[0].start;
        const start = new EventStartNode([0, 0, 1], value);
        const end = new EventEndNode(data[0].startTime, value);
        EventNode.connect(lastEnd, start);
        EventNode.connect(start, end);
        lastEnd = end;
      }
      let lastEndTime = [0, 0, 1];
      for (let index = 0; index < length; index++) {
        const event = data[index];
        const [start, end] = type === 9 /* text */ ? EventNode.fromTextEvent(event, templates) : EventNode.fromEvent(event, chart);
        if (TC2.lt(event.startTime, lastEndTime)) {
          err.EVENT_NODE_TIME_NOT_INCREMENTAL(`${pos}.events[${index}] and the previous`).warn(start);
        }
        if (!TC2.lt(event.startTime, event.endTime)) {
          err.EVENT_NODE_TIME_NOT_INCREMENTAL(`${pos}.events[${index}]`).warn(start);
        }
        lastEndTime = event.endTime;
        if (lastEnd.type === 0 /* HEAD */) {
          EventNode.connect(lastEnd, start);
        } else if (lastEnd.value === lastEnd.previous.value && lastEnd.previous.evaluator instanceof EasedEvaluator) {
          lastEnd.time = start.time;
          EventNode.connect(lastEnd, start);
        } else if (TC2.toBeats(lastEnd.time) !== TC2.toBeats(start.time)) {
          const val = lastEnd.value;
          const midStart = new EventStartNode(lastEnd.time, val);
          const midEnd = new EventEndNode(start.time, val);
          midStart.evaluator = lastEnd.previous.evaluator;
          EventNode.connect(lastEnd, midStart);
          EventNode.connect(midStart, midEnd);
          EventNode.connect(midEnd, start);
          listLength++;
        } else {
          EventNode.connect(lastEnd, start);
        }
        lastEnd = end;
      }
      const last = lastEnd;
      const tail = new EventStartNode(
        last.type === 0 /* HEAD */ ? [0, 0, 1] : last.time,
        endValue ?? last.value
      );
      EventNode.connect(last, tail);
      tail.evaluator = last.previous?.evaluator ?? tail.evaluator;
      EventNode.connect(tail, seq2.tail);
      seq2.listLength = listLength;
      seq2.initJump();
      if (type === 4 /* speed */) {
        seq2.updateFloorPositionAfter(seq2.head.next, chart.timeCalculator);
      }
      return seq2;
    }
    /**
     * 从KPAJSON 2.x数据创建一个事件序列。
     * @param type 事件类型（不是数值类型，也不是数值ECMAScript类型）
     * @param data 事件数据的数组
     * @param chart 
     * @param pos 当前事件序列应当具有什么ID（用于报错和警告）
     * @param finalNodeData 最终节点数据
     * @returns 
     */
    static fromKPA2JSON(type, data, chart, pos, finalNodeData) {
      const length = data.length;
      const seq2 = new _EventNodeSequence(
        type,
        type === 5 /* easing */ ? TC2.toBeats(data[length - 1].endTime) : chart.effectiveBeats
      );
      let listLength = length;
      let lastEnd = seq2.head;
      if (data[0] && TC2.ne(data[0].startTime, [0, 0, 1])) {
        const value = data[0].start;
        const start = new EventStartNode([0, 0, 1], value);
        const end = new EventEndNode(data[0].startTime, value);
        EventNode.connect(lastEnd, start);
        EventNode.connect(start, end);
        lastEnd = end;
      }
      const valueType = type === 10 /* color */ ? 1 /* color */ : type === 9 /* text */ ? 2 /* text */ : 0 /* numeric */;
      let lastEndTime = [0, 0, 1];
      for (let index = 0; index < length; index++) {
        const event = data[index];
        const [start, end] = chart.createEventFromData(event, valueType, `${pos}.events[${index}]`);
        const evaluator = start.evaluator;
        if (evaluator instanceof EasedEvaluator && evaluator.easing instanceof SegmentedEasing && evaluator.easing.easing instanceof TemplateEasing) {
          chart.segmentedTemplates.set(evaluator.easing, [pos, start.time]);
        }
        if (TC2.lt(event.startTime, lastEndTime)) {
          err.EVENT_NODE_TIME_NOT_INCREMENTAL(`${pos}.events[${index}] and the previous`).warn(start);
        }
        if (!TC2.lt(event.startTime, event.endTime)) {
          if (TC2.eq(event.startTime, event.endTime)) {
            err.EVENT_NODE_TIME_NOT_INCREMENTAL(`${pos}.events[${index}]`).fix(start);
            continue;
          } else {
            err.EVENT_NODE_TIME_NOT_INCREMENTAL(`${pos}.events[${index}]`).warn(start);
          }
        }
        if (lastEnd.type === 0 /* HEAD */) {
          EventNode.connect(lastEnd, start);
        } else if (TC2.gt(event.startTime, lastEndTime)) {
          err.EVENT_NODE_NOT_DENSE(`${pos}.events[${index}]`).warn(start);
          const mid = new EventStartNode(lastEndTime, start.value);
          const midEnd = new EventEndNode(event.startTime, end.value);
          EventNode.connect(lastEnd, mid);
          EventNode.connect(mid, midEnd);
          EventNode.connect(midEnd, start);
        } else {
          EventNode.connect(lastEnd, start);
        }
        lastEndTime = event.endTime;
        lastEnd = end;
      }
      const last = lastEnd;
      const final = chart.createFinalEventStartNodeFromData(
        finalNodeData || {
          // @ts-expect-error 简化写法
          start: last.value ?? this.getDefaultValueFromEventType(type),
          // @ts-expect-error 极其边缘情况，finalNodeData只有在内测的谱面里面才可能为null，且last一般都有值
          startTime: last.time,
          evaluator: {
            type: 0 /* eased */,
            easing: {
              type: 0 /* normal */,
              identifier: linearEasing.rpeId
            }
          }
        },
        valueType,
        pos + ".finalNode"
      );
      EventNode.connect(last, final);
      EventNode.connect(final, seq2.tail);
      seq2.listLength = listLength;
      seq2.initJump();
      if (type === 4 /* speed */) {
        seq2.updateFloorPositionAfter(seq2.head.next, chart.timeCalculator);
      }
      return seq2;
    }
    /**
     * 生成一个新的事件节点序列，仅拥有一个节点。
     * 需要分配ID！！！！！！
     * @param type 
     * @param effectiveBeats 
     * @returns 
     */
    static newSeq(type, effectiveBeats) {
      const sequence = new _EventNodeSequence(type, effectiveBeats);
      const node = new EventStartNode(
        [0, 0, 1],
        _EventNodeSequence.getDefaultValueFromEventType(type)
      );
      EventNode.connect(sequence.head, node);
      EventNode.connect(node, sequence.tail);
      sequence.initJump();
      return sequence;
    }
    initJump() {
      const originalListLength = this.listLength;
      const effectiveBeats = this.effectiveBeats;
      if (this.head.next === this.tail.previous) {
        return;
      }
      this.jump = new JumpArray(
        this.head,
        this.tail,
        originalListLength,
        effectiveBeats,
        (node) => {
          if (node.type === 1 /* TAIL */) {
            return [null, null];
          }
          if (node.type === 0 /* HEAD */) {
            if (node.next.next.type === 1 /* TAIL */) {
              return [0, node.next.next];
            }
            return [0, node.next];
          }
          const endNode = node.next;
          const time = TC2.toBeats(endNode.time);
          const nextNode = endNode.next;
          if (nextNode.next.type === 1 /* TAIL */) {
            return [time, nextNode.next];
          } else {
            return [time, nextNode];
          }
        },
        (node, beats) => {
          return TC2.toBeats(node.next.time) > beats ? false : EventNode.nextStartInJumpArray(node);
        },
        (node) => {
          return node.next && node.next.type === 1 /* TAIL */ ? node.next : node;
        }
        /*(node: EventStartNode) => {
            const prev = node.previous;
            return prev.type === NodeType.HEAD ? node : prev.previous;
        }*/
      );
    }
    updateJump(from, to) {
      if (!this.jump || this.effectiveBeats !== this.jump.effectiveBeats) {
        this.initJump();
      }
      this.jump.updateRange(from, to);
    }
    getNodeAt(beats, usePrev = false) {
      let node = this.jump?.getNodeAt(beats) || this.head.next;
      if (node.type === 1 /* TAIL */) {
        if (usePrev) {
          return node.previous.previous.previous;
        }
        return node.previous;
      }
      if (usePrev && TC2.toBeats(node.time) === beats) {
        const prev = node.previous;
        if (!(prev.type === 0 /* HEAD */)) {
          node = prev.previous;
        }
      }
      if (TC2.toBeats(node.time) > beats && beats >= 0) {
        console.warn("Got a node after the given beats. This would only happen when the given beats is negative. Beats and Node:", beats, node);
      }
      return node;
    }
    getValueAt(beats, usePrev = false) {
      return this.getNodeAt(beats, usePrev).getValueAt(beats);
    }
    getValueAtBySecs(beats, seconds, timeCalculator, usePrev = false) {
      return this.getNodeAt(beats, usePrev).getValueAt(seconds, timeCalculator);
    }
    getFloorPositionAt(beats, timeCalculator) {
      const node = this.getNodeAt(beats);
      const value = node.getLocalFloorPos(beats, timeCalculator) + node.floorPosition;
      if (isNaN(value)) {
        debugger;
      }
      return value;
    }
    /**
     * 更新某个速度节点之后的FP
     * 
     * 注意，修改节点并不会影响它的FP，而是它后面的所有节点的FP，节点存的是它所在位置的FP，节点在事件头部
     * @param this 
     * @param node 
     * @param tc 
     * 
     * @example
     * node.value += 1;
     * (node.parentSequence as SpeedENS).updateFloorPositionAfter(node, tc);
     */
    updateFloorPositionAfter(node, tc) {
      let currentFP;
      if (node.floorPosition) {
        currentFP = node.floorPosition;
      } else if (node.previous.type !== 0 /* HEAD */) {
        const prevStart = node.previous.previous;
        currentFP = prevStart.floorPosition + prevStart.getFullLocalFloorPos(tc);
      } else {
        node.floorPosition = currentFP = 0;
      }
      while (true) {
        const canBeEnd = node.next;
        if (canBeEnd.type === 1 /* TAIL */) {
          break;
        }
        currentFP += node.getFullLocalFloorPos(tc);
        node = canBeEnd.next;
        node.floorPosition = currentFP;
      }
    }
    dump() {
      const nodes = [];
      let currentNode = this.head.next;
      while (currentNode && !(currentNode.next.type === 1 /* TAIL */)) {
        const eventData = currentNode.dump();
        nodes.push(eventData);
        currentNode = currentNode.next.next;
      }
      return {
        type: this.type,
        events: nodes,
        id: this.id,
        final: currentNode.dumpAsFinal()
      };
    }
    getNodesFromOneAndRangeRight(node, rangeRight) {
      const arr = [];
      for (; !TC2.gt(node.time, rangeRight); ) {
        const next = node.next;
        arr.push(node);
        if (next.type === 1 /* TAIL */) {
          break;
        }
        node = next.next;
      }
      return arr;
    }
    getNodesAfterOne(node) {
      const arr = [];
      while (true) {
        const next = node.next;
        if (next.type === 1 /* TAIL */) {
          break;
        }
        node = next.next;
        arr.push(node);
      }
      return arr;
    }
    //    connectLine(consumer: JudgeLine) {
    //        this.consumerLines.add(consumer);
    //    }
    //    disconnectLine(consumer: JudgeLine) {
    //        this.consumerLines.delete(consumer);
    //    }
    /**
     * 将多个事件层上的数值性事件节点序列合为一个
     * 
     * 目前仅用于速度序列，因为就他是线性的（
     * 
     * 会创建新序列
     * @param sequences 
     * @throws {KPAError<ERROR_IDS.NEEDS_AT_LEAST_ONE_ENS>}
     */
    static mergeSequences(sequences) {
      if (sequences.length < 1) {
        throw err.NEEDS_AT_LEAST_ONE_ENS();
      }
      const dest = _EventNodeSequence.newSeq(4 /* speed */, sequences[0].effectiveBeats);
      dest.head.next.value = 0;
      dest.id = sequences[0].id + "_merged";
      for (const seq2 of sequences) {
        if (seq2.type !== 4 /* speed */) {
          throw err.SEQUENCE_TYPE_NOT_CONSISTENT("speed", EventType[seq2.type]);
        }
        const nodesToChange = [];
        const inserts = [];
        let endNode = seq2.head.next.next;
        while (endNode.type !== 1 /* TAIL */) {
          const startNode = endNode.next;
          const endTime = endNode.time;
          const endBeats = TC2.toBeats(endTime);
          const targetStart = dest.getNodeAt(endBeats);
          if (TC2.eq(targetStart.time, endTime)) {
            const targetEnd = targetStart.previous;
            nodesToChange.push([targetStart, startNode.value]);
            nodesToChange.push([targetEnd, endNode.value]);
          } else {
            const newEnd = new EventEndNode(endTime, endNode.value + targetStart.getValueAt(endBeats));
            const newStart = new EventStartNode(endTime, startNode.value + targetStart.getValueAt(endBeats));
            EventNode.connect(newEnd, newStart);
            inserts.push([newStart, endBeats]);
          }
          endNode = startNode.next;
        }
        dest.head.next.value += seq2.head.next.value;
        const len1 = nodesToChange.length;
        for (let i = 0; i < len1; i++) {
          const tup = nodesToChange[i];
          tup[0].value += tup[1];
        }
        const len2 = inserts.length;
        for (let i = 0; i < len2; i++) {
          const tup = inserts[i];
          dest.updateJump(...EventNode.insert(tup[0], dest.getNodeAt(tup[1])));
        }
      }
      dest.initJump();
      return dest;
    }
    checkErrors() {
      let currentNode = this.head.next;
      if (TC2.ne(currentNode.time, [0, 0, 1])) {
        err.EVENT_NODE_NOT_DENSE(`${this.id}, ${currentNode.time}`).fix(currentNode);
        currentNode.time = [0, 0, 1];
      }
      const endNode = currentNode.next;
      if (endNode.type === 1 /* TAIL */) {
        return;
      }
      let lastEnd = endNode;
      currentNode = endNode.next;
      while (true) {
        const evaluator = currentNode.evaluator;
        if (this.type === 5 /* easing */ && evaluator instanceof EasedEvaluator && evaluator.easing instanceof TemplateEasing) {
          if (TemplateEasing.checkCircularReference(this, evaluator.easing)) {
            err.TEMPLATE_EASING_CIRCULAR_REFERENCE(this.id).warn();
          }
        }
        if (evaluator instanceof EasedEvaluator && evaluator.easing instanceof SegmentedEasing) {
          const easing = evaluator.easing;
          const inner = easing.easing;
          if (inner.getValue(easing.left) === inner.getValue(easing.right)) {
            err.EASING_DELTA_CANNOT_BE_ZERO(this.id, currentNode.time).warn();
          }
        }
        const endNode2 = currentNode.next;
        if (endNode2.type === 1 /* TAIL */) {
          break;
        }
        if (!TC2.gt(endNode2.time, currentNode.time)) {
          err.EVENT_NODE_TIME_NOT_INCREMENTAL(`${this.id}, ${currentNode.time}`).warn(currentNode);
        }
        if (TC2.ne(lastEnd.time, currentNode.time)) {
          err.EVENT_NODE_NOT_DENSE(`${this.id}, ${currentNode.time}`).warn(currentNode);
        }
        currentNode = currentNode.next.next;
        lastEnd = endNode2;
      }
    }
    hasReferenceTo(seq2) {
      let node = this.head.next;
      while (true) {
        const endNode = node.next;
        if (endNode.type === 1 /* TAIL */) {
          break;
        }
        const evaluator = node.evaluator;
        if (evaluator instanceof EasedEvaluator && evaluator.easing instanceof TemplateEasing) {
          if (TemplateEasing.checkCircularReference(seq2, evaluator.easing)) {
            return true;
          }
        }
        node = endNode.next;
      }
    }
  };

  // node_modules/kipphi/note.ts
  var notePropTypes = {
    above: "boolean",
    alpha: "int[0,255]",
    endTime: ["number", "number", "number"],
    isFake: "boolean",
    positionX: "number",
    size: "number(0,+)",
    speed: "number",
    startTime: ["number", "number", "number"],
    type: "int[1,4]",
    visibleTime: "number(0,+)",
    visibleBeats: "number(0,+)",
    yOffset: "number",
    tint: ["int[0,255]", "int[0,255]", "int[0,255]"],
    tintHitEffects: ["int[0,255]", "int[0,255]", "int[0,255]"],
    judgeSize: "number(0,+)"
  };
  var Note = class _Note {
    // readonly chart: Chart;
    // readonly judgeLine: JudgeLine
    // posPrevious?: Note;
    // posNext?: Note;
    // posPreviousSibling?: Note;
    // posNextSibling: Note;
    constructor(data) {
      __publicField(this, "above");
      __publicField(this, "alpha");
      __publicField(this, "endTime");
      __publicField(this, "isFake");
      /** x coordinate in the judge line */
      __publicField(this, "positionX");
      __publicField(this, "size");
      __publicField(this, "speed");
      __publicField(this, "startTime");
      __publicField(this, "type");
      /** @deprecated */
      __publicField(this, "visibleTime");
      __publicField(this, "visibleBeats");
      __publicField(this, "yOffset");
      /*
       * 和打击位置的距离，与yOffset和上下无关，为负不可见
      positionY: number;
      endPositionY?: number;
       */
      /*
      next: NNOrTail;
      previousSibling?: Note;
      nextSibling: Note;
      */
      __publicField(this, "parentNode");
      __publicField(this, "tint");
      __publicField(this, "tintHitEffects");
      __publicField(this, "judgeSize");
      __publicField(this, "linkedMacros");
      __publicField(this, "macro");
      this.above = data.above === 1;
      this.alpha = data.alpha ?? 255;
      this.endTime = data.type === 2 /* hold */ ? TC2.validateIp(data.endTime) : TC2.validateIp([...data.startTime]);
      this.isFake = Boolean(data.isFake);
      this.positionX = data.positionX;
      this.size = data.size ?? 1;
      this.speed = data.speed ?? 1;
      this.startTime = TC2.validateIp(data.startTime);
      this.type = data.type;
      this.visibleTime = data.visibleTime;
      this.yOffset = data.absoluteYOffset ?? data.yOffset * this.speed;
      this.visibleBeats = data.visibleBeats;
      const color = data.tint ?? data.color;
      this.tint = color ? rgb2hex(color) : void 0;
      this.tintHitEffects = data.tintHitEffects ? rgb2hex(data.tintHitEffects) : void 0;
      this.judgeSize = data.judgeSize ?? data.judgeArea ?? this.size;
    }
    static fromKPAJSON(data, chart, pos) {
      const note = new _Note(data);
      const timeCalculator = chart.timeCalculator;
      if (!note.visibleBeats) {
        note.computeVisibleBeats(timeCalculator);
      }
      if (data.macro) {
        chart.bindNoteMacro(note, data.macro, pos);
      }
      return note;
    }
    computeVisibleBeats(timeCalculator) {
      if (this.visibleTime === void 0 || this.visibleTime === null || this.visibleTime >= 9e4) {
        this.visibleBeats = Infinity;
        return;
      }
      const hitBeats = TC2.toBeats(this.startTime);
      const hitSeconds = timeCalculator.toSeconds(hitBeats);
      const visabilityChangeSeconds = hitSeconds - this.visibleTime;
      const visabilityChangeBeats = timeCalculator.secondsToBeats(visabilityChangeSeconds);
      this.visibleBeats = hitBeats - visabilityChangeBeats;
    }
    /**
     * 
     * @param offset 
     * @returns 
     */
    clone(offset) {
      const data = this.dumpKPA();
      data.startTime = TC2.add(data.startTime, offset);
      data.endTime = TC2.add(data.endTime, offset);
      return new _Note(data);
    }
    /*
    static connectPosSibling(note1: Note, note2: Note) {
        note1.posNextSibling = note2;
        note2.posPreviousSibling = note1;
    }
    static connectPos(note1: Note, note2: Note) {
        note1.posNext = note2;
        note2.posPrevious = note1;
    }
    */
    dumpRPE(timeCalculator) {
      let visibleTime;
      if (this.visibleBeats !== Infinity) {
        const beats = TC2.toBeats(this.startTime);
        visibleTime = timeCalculator.segmentToSeconds(beats - this.visibleBeats, beats);
      } else {
        visibleTime = 99999;
      }
      return {
        above: this.above ? 1 : 0,
        alpha: this.alpha,
        endTime: this.endTime,
        isFake: this.isFake ? 1 : 0,
        positionX: this.positionX,
        size: this.size,
        startTime: this.startTime,
        type: this.type,
        visibleTime,
        yOffset: this.speed === 0 ? 0 : this.yOffset / this.speed,
        speed: this.speed,
        tint: this.tint !== void 0 && this.tint !== 16777215 ? hex2rgb(this.tint) : void 0,
        tintHitEffects: this.tintHitEffects !== void 0 && this.tintHitEffects !== 16777215 ? hex2rgb(this.tintHitEffects) : void 0,
        judgeArea: this.judgeSize
      };
    }
    dumpKPA() {
      return {
        above: this.above ? 1 : 0,
        alpha: this.alpha,
        endTime: this.endTime,
        isFake: this.isFake ? 1 : 0,
        positionX: this.positionX,
        size: this.size,
        startTime: this.startTime,
        type: this.type,
        visibleBeats: this.visibleBeats === Infinity ? void 0 : this.visibleBeats,
        // 无穷不要保存，节约空间
        yOffset: this.speed === 0 ? 0 : this.yOffset / this.speed,
        /** 新KPAJSON认为YOffset就应该是个绝对的值，不受速度影响 */
        /** 但是有历史包袱，所以加字段 */
        absoluteYOffset: this.yOffset,
        speed: this.speed,
        tint: this.tint !== void 0 && this.tint !== 16777215 ? hex2rgb(this.tint) : void 0,
        tintHitEffects: this.tintHitEffects !== void 0 && this.tintHitEffects !== 16777215 ? hex2rgb(this.tintHitEffects) : void 0,
        judgeSize: this.judgeSize && this.judgeSize !== 1 ? this.judgeSize : void 0,
        macro: this.macro?.dumpForNote(this)
      };
    }
  };
  var NoteNodeLike = class {
    constructor(type) {
      __publicField(this, "type");
      __publicField(this, "next");
      __publicField(this, "_previous", null);
      __publicField(this, "parentSeq");
      this.type = type;
    }
    get previous() {
      if (!this._previous) return null;
      return this._previous.deref();
    }
    set previous(val) {
      if (!val) {
        this._previous = null;
        return;
      }
      this._previous = new WeakRef(val);
    }
  };
  var _NoteNode = class _NoteNode extends NoteNodeLike {
    constructor(time) {
      super(2 /* MIDDLE */);
      __publicField(this, "totalNode");
      __publicField(this, "startTime");
      /**
       * The notes it contains.
       * If they are holds, they are ordered by their endTime, from late to early.
       */
      __publicField(this, "notes");
      __publicField(this, "parentSeq");
      __publicField(this, "chart");
      __publicField(this, "id");
      this.startTime = TC2.validateIp([...time]);
      this.notes = [];
      this.id = _NoteNode.count++;
    }
    static fromKPAJSON(data, chart, pos) {
      const node = new _NoteNode(data.startTime);
      for (const noteData of data.notes) {
        const note = Note.fromKPAJSON(noteData, chart, pos);
        node.add(note);
      }
      return node;
    }
    get isHold() {
      return this.parentSeq instanceof HNList;
    }
    get endTime() {
      if (this.notes.length === 0) {
        return this.startTime;
      }
      return this.notes.length === 0 || this.notes[0].type !== 2 /* hold */ ? this.startTime : this.notes[0].endTime;
    }
    add(note) {
      if (!TC2.eq(note.startTime, this.startTime)) {
        console.warn("Wrong addition!");
      }
      this.notes.push(note);
      note.parentNode = this;
      this.sort(this.notes.length - 1);
    }
    sort(index) {
      if (typeof index !== "number") {
        index = this.notes.indexOf(index);
        if (index === -1) {
          return;
        }
      }
      if (!this.isHold) {
        return;
      }
      const { notes } = this;
      const note = notes[index];
      for (let i = index; i > 0; i--) {
        const prev = notes[i - 1];
        if (TC2.lt(prev.endTime, note.endTime)) {
          notes[i] = prev;
          notes[i - 1] = note;
        } else {
          break;
        }
      }
      for (let i = index; i < notes.length - 1; i++) {
        const next = notes[i + 1];
        if (TC2.gt(next.endTime, note.endTime)) {
          notes[i] = next;
          notes[i + 1] = note;
        } else {
          break;
        }
      }
    }
    remove(note) {
      const index = this.notes.indexOf(note);
      if (index === -1) {
        console.warn("Note not found in this node!");
        return;
      }
      this.notes.splice(index, 1);
      note.parentNode = null;
    }
    accepts(note) {
      if (this.isHold !== (note.type === 2 /* hold */)) {
        return false;
      }
      if (!TC2.eq(note.startTime, this.startTime)) {
        return false;
      }
      const parentSeq = this.parentSeq;
      if (parentSeq) {
        return Math.abs(parentSeq.medianYOffset - note.yOffset) <= env_default.NNLIST_Y_OFFSET_HALF_SPAN && parentSeq.speed === note.speed;
      } else {
        return true;
      }
    }
    static disconnect(note1, note2) {
      if (note1) {
        note1.next = null;
      }
      if (note2) {
        note2.previous = null;
      }
    }
    static connect(note1, note2) {
      if (note1) {
        note1.next = note2;
      }
      if (note2) {
        note2.previous = note1;
      }
      if (note1 && note2) {
        note2.parentSeq = note1.parentSeq;
      }
    }
    static insert(note1, inserted, note2) {
      this.connect(note1, inserted);
      this.connect(inserted, note2);
    }
    dump() {
      return {
        notes: this.notes.map((note) => note.dumpKPA()),
        startTime: this.startTime
      };
    }
  };
  __publicField(_NoteNode, "count", 0);
  var NoteNode = _NoteNode;
  var NNList = class _NNList {
    constructor(speed, medianYOffset = 0, effectiveBeats) {
      this.speed = speed;
      this.medianYOffset = medianYOffset;
      /** 格式为#xxoxx或$xxoxx，亦可自命名 */
      __publicField(this, "id");
      __publicField(this, "head");
      __publicField(this, "tail");
      __publicField(this, "currentPoint");
      /** 定位上个Note头已过，本身未到的Note */
      __publicField(this, "jump");
      __publicField(this, "timesWithNotes");
      __publicField(this, "timeRanges");
      __publicField(this, "effectiveBeats");
      __publicField(this, "parentLine");
      this.head = new NoteNodeLike(0 /* HEAD */);
      this.head.parentSeq = this;
      this.currentPoint = this.head;
      this.tail = new NoteNodeLike(1 /* TAIL */);
      this.tail.parentSeq = this;
      this.timesWithNotes = 0;
      this.effectiveBeats = effectiveBeats;
    }
    /** 此方法永远用于最新KPAJSON */
    static fromKPAJSON(isHold, effectiveBeats, data, nnnList, chart, pos) {
      const list = isHold ? new HNList(data.speed, data.medianYOffset, effectiveBeats) : new _NNList(data.speed, data.medianYOffset, effectiveBeats);
      const nnlength = data.noteNodes.length;
      let cur = list.head;
      for (let i = 0; i < nnlength; i++) {
        const nnData = data.noteNodes[i];
        const nn = NoteNode.fromKPAJSON(nnData, chart, `${pos}[${i}]`);
        NoteNode.connect(cur, nn);
        cur = nn;
        nnnList.addNoteNode(nn);
      }
      NoteNode.connect(cur, list.tail);
      list.initJump();
      return list;
    }
    initJump() {
      const originalListLength = this.timesWithNotes;
      if (!this.effectiveBeats) {
        const prev = this.tail.previous;
        if (prev.type === 0 /* HEAD */) {
          return;
        }
        this.effectiveBeats = TC2.toBeats(prev.endTime);
      }
      const effectiveBeats = this.effectiveBeats;
      this.jump = new JumpArray(
        this.head,
        this.tail,
        originalListLength,
        effectiveBeats,
        (node) => {
          if (node.type === 1 /* TAIL */) {
            return [null, null];
          }
          const nextNode = node.next;
          const startTime = node.type === 0 /* HEAD */ ? 0 : TC2.toBeats(node.startTime);
          return [startTime, nextNode];
        },
        (note, beats) => {
          return TC2.toBeats(note.startTime) >= beats ? false : note.next;
        }
      );
    }
    /**
     * 
     * @param beats 目标位置
     * @param beforeEnd 指定选取该时刻之前还是之后第一个Node，对于非Hold无影响
     * @param pointer 指针，实现查询位置缓存
     * @returns 
     */
    getNodeAt(beats, beforeEnd = false) {
      return this.jump.getNodeAt(beats);
    }
    /**
     * Get or create a node of given time
     * @param time 
     * @returns 
     */
    getNodeOf(time) {
      let node = this.getNodeAt(TC2.toBeats(time), false).previous;
      let isEqual = node.type !== 0 /* HEAD */ && TC2.eq(node.startTime, time);
      if (node.next.type !== 1 /* TAIL */ && TC2.eq(node.next.startTime, time)) {
        isEqual = true;
        node = node.next;
      }
      if (!isEqual) {
        const newNode = new NoteNode(time);
        const next = node.next;
        NoteNode.insert(node, newNode, next);
        this.jump.updateRange(node, next);
        if (this.parentLine?.chart) {
          this.parentLine.chart.nnnList.getNode(time).add(newNode);
        }
        return newNode;
      } else {
        return node;
      }
    }
    dumpKPA() {
      const nodes = [];
      let node = this.head.next;
      while (node.type !== 1 /* TAIL */) {
        nodes.push(node.dump());
        node = node.next;
      }
      return {
        speed: this.speed,
        medianYOffset: this.medianYOffset,
        noteNodes: nodes
      };
    }
    getNodesFromOneAndRangeRight(node, rangeRight) {
      const arr = [];
      for (; !TC2.gt(node.startTime, rangeRight); ) {
        arr.push(node);
        const next = node.next;
        if (next.type === 1 /* TAIL */) {
          break;
        }
        node = next;
      }
      return arr;
    }
    getNodesAfterOne(node) {
      const arr = [];
      while (true) {
        const next = node.next;
        if (next.type === 1 /* TAIL */) {
          break;
        }
        node = next;
        arr.push(node);
      }
      return arr;
    }
    clearEmptyNodes(updatesJump = true) {
      let node = this.head.next;
      let lastNonEmptyNode = null;
      while (node.type !== 1 /* TAIL */) {
        if (node.notes.length === 0) {
          const next = node.next;
          NoteNode.disconnect(node.previous, node);
          node = next;
        } else {
          if (lastNonEmptyNode !== node.previous) {
            NoteNode.disconnect(node.previous, node);
            NoteNode.connect(lastNonEmptyNode, node);
          }
          lastNonEmptyNode = node;
          node = node.next;
        }
      }
      if (updatesJump) {
        this.jump.updateRange(this.head, this.tail);
        if (this instanceof HNList) {
          this.holdTailJump.updateRange(this.head, this.tail);
        }
      }
    }
  };
  var HNList = class extends NNList {
    constructor(speed, medianYOffset, effectiveBeats) {
      super(speed, medianYOffset, effectiveBeats);
      /**
       * 最早的还未结束Hold
       */
      __publicField(this, "holdTailJump");
    }
    initJump() {
      super.initJump();
      const originalListLength = this.timesWithNotes;
      const effectiveBeats = this.effectiveBeats;
      this.holdTailJump = new JumpArray(
        this.head,
        this.tail,
        originalListLength,
        effectiveBeats,
        (node) => {
          if (node.type === 1 /* TAIL */) {
            return [null, null];
          }
          const nextNode = node.next;
          const endTime = node.type === 0 /* HEAD */ ? 0 : TC2.toBeats(node.endTime);
          return [endTime, nextNode];
        },
        (node, beats) => {
          return TC2.toBeats(node.endTime) >= beats ? false : node.next;
        }
      );
    }
    getNodeAt(beats, beforeEnd = false) {
      return beforeEnd ? this.holdTailJump.getNodeAt(beats) : this.jump.getNodeAt(beats);
    }
    // unused
    insertNoteJumpUpdater(note) {
      const { previous, next } = note;
      return () => {
        this.jump.updateRange(previous, next);
        this.holdTailJump.updateRange(previous, next);
      };
    }
  };
  var NNNodeLike = class {
    constructor(type) {
      this.type = type;
      __publicField(this, "previous");
      __publicField(this, "next");
      __publicField(this, "startTime");
      if (type === 0 /* HEAD */) {
        this.startTime = [0, 0, 1];
      } else if (type === 1 /* TAIL */) {
        this.startTime = [Infinity, 0, 1];
      }
    }
  };
  var NNNode = class extends NNNodeLike {
    constructor(time) {
      super(2 /* MIDDLE */);
      __publicField(this, "noteNodes");
      __publicField(this, "holdNodes");
      __publicField(this, "startTime");
      __publicField(this, "noteOfType");
      this.noteNodes = [];
      this.holdNodes = [];
      this.startTime = TC2.validateIp([...time]);
    }
    get endTime() {
      let latest = this.startTime;
      for (let index = 0; index < this.holdNodes.length; index++) {
        const element = this.holdNodes[index];
        if (TC2.gt(element.endTime, latest)) {
          latest = element.endTime;
        }
      }
      return latest;
    }
    add(node) {
      if (node.isHold) {
        this.holdNodes.push(node);
      } else {
        this.noteNodes.push(node);
      }
      node.totalNode = this;
    }
    static connect(note1, note2) {
      if (note1) {
        note1.next = note2;
      }
      if (note2) {
        note2.previous = note1;
      }
    }
    static insert(note1, inserted, note2) {
      this.connect(note1, inserted);
      this.connect(inserted, note2);
    }
  };
  var NNNList = class {
    constructor(effectiveBeats) {
      __publicField(this, "jump");
      __publicField(this, "parentChart");
      __publicField(this, "head");
      __publicField(this, "tail");
      __publicField(this, "effectiveBeats");
      __publicField(this, "timesWithNotes");
      this.effectiveBeats = effectiveBeats;
      this.head = new NNNodeLike(0 /* HEAD */);
      this.tail = new NNNodeLike(1 /* TAIL */);
      NNNode.connect(this.head, this.tail);
      this.initJump();
    }
    initJump() {
      const originalListLength = this.timesWithNotes || 512;
      const effectiveBeats = this.effectiveBeats;
      this.jump = new JumpArray(
        this.head,
        this.tail,
        originalListLength,
        effectiveBeats,
        (node) => {
          if (node.type === 1 /* TAIL */) {
            return [null, null];
          }
          const nextNode = node.next;
          const startTime = node.type === 0 /* HEAD */ ? 0 : TC2.toBeats(node.startTime);
          return [startTime, nextNode];
        },
        (note, beats) => {
          return TC2.toBeats(note.startTime) >= beats ? false : note.next;
        }
      );
    }
    getNodeAt(beats, beforeEnd = false) {
      return this.jump.getNodeAt(beats);
    }
    getNode(time) {
      const node = this.getNodeAt(TC2.toBeats(time), false).previous;
      if (node.type === 0 /* HEAD */ || TC2.ne(node.startTime, time)) {
        const newNode = new NNNode(time);
        const next = node.next;
        NNNode.insert(node, newNode, next);
        this.jump.updateRange(node, next);
        return newNode;
      } else {
        return node;
      }
    }
    addNoteNode(noteNode) {
      this.getNode(noteNode.startTime).add(noteNode);
    }
  };

  // node_modules/kipphi/judgeline.ts
  var getRangeMedian = (yOffset) => {
    const NNLIST_Y_OFFSET_HALF_SPAN = env_default.NNLIST_Y_OFFSET_HALF_SPAN;
    return (Math.floor((Math.abs(yOffset) - NNLIST_Y_OFFSET_HALF_SPAN) / NNLIST_Y_OFFSET_HALF_SPAN / 2) * (NNLIST_Y_OFFSET_HALF_SPAN * 2) + NNLIST_Y_OFFSET_HALF_SPAN * 2) * Math.sign(yOffset);
  };
  var JudgeLine = class _JudgeLine {
    constructor(chart) {
      __publicField(this, "texture");
      __publicField(this, "group");
      __publicField(this, "cover");
      __publicField(this, "hnLists", /* @__PURE__ */ new Map());
      __publicField(this, "nnLists", /* @__PURE__ */ new Map());
      __publicField(this, "eventLayers", []);
      __publicField(this, "speedSequence");
      __publicField(this, "extendedLayer", {});
      // notePosition: Float64Array;
      // noteSpeeds: NoteSpeeds;
      __publicField(this, "father");
      __publicField(this, "children", /* @__PURE__ */ new Set());
      __publicField(this, "zOrder", 0);
      __publicField(this, "anchor", [0.5, 0.5]);
      __publicField(this, "hasAttachUI", false);
      /**
       * 每帧渲染时所用的变换矩阵，缓存下来用于之后的UI绑定渲染
       * 
       * 已移除，谱面NPM包不需要这个，播放器侧如要使用，可以用同名接口扩展此类
       * @removed since 2.0.1
       */
      // renderMatrix: Matrix;
      /**
       * 是否随父线旋转
       */
      __publicField(this, "rotatesWithFather", false);
      __publicField(this, "id");
      __publicField(this, "name", "Untitled");
      __publicField(this, "chart");
      /*
      应该是古老代码，现在不用了，暂时不移除
      updateSpeedIntegralFrom(beats: number, timeCalculator: TimeCalculator) {
          for (const eventLayer of this.eventLayers) {
              eventLayer?.speed?.updateNodesIntegralFrom(beats, timeCalculator);
          }
      }
      //*/
      /**
       * 判定线当前所在的FloorPosition
       * 
       * 可以理解为：有一个假想的充满音符的瀑布流，判定线在其中或前进或后退
       */
      __publicField(this, "currentFloorPosition");
      __publicField(this, "cachedFloorPositions");
      this.chart = chart;
      this.texture = "line.png";
      this.cover = true;
    }
    static fromRPEJSON(chart, id, data, templates, timeCalculator) {
      const line = new _JudgeLine(chart);
      line.id = id;
      line.name = data.Name;
      chart.judgeLineGroups[data.Group].add(line);
      line.cover = Boolean(data.isCover);
      line.rotatesWithFather = data.rotateWithFather ?? false;
      line.anchor = data.anchor ?? [0.5, 0.5];
      line.texture = data.Texture || "line.png";
      line.zOrder = data.zOrder ?? 0;
      if (data.attachUI) {
        chart[`${data.attachUI}Attach`] = line;
        line.hasAttachUI = true;
      }
      const noteNodeTree = chart.nnnList;
      if (data.notes) {
        const holdLists = line.hnLists;
        const noteLists = line.nnLists;
        const notes = data.notes;
        notes.sort((n1, n2) => {
          if (TC2.ne(n1.startTime, n2.startTime)) {
            return TC2.gt(n1.startTime, n2.startTime) ? 1 : -1;
          }
          return TC2.gt(n1.endTime, n2.endTime) ? -1 : 1;
        });
        const len = notes.length;
        for (let i = 0; i < len; i++) {
          const note = new Note(notes[i]);
          note.computeVisibleBeats(timeCalculator);
          const tree = line.getNNList(note.speed, note.yOffset, note.type === 2 /* hold */, false);
          const cur = tree.currentPoint;
          const lastHoldTime = cur.type === 0 /* HEAD */ ? [-1, 0, 1] : cur.startTime;
          if (TC2.eq(lastHoldTime, note.startTime)) {
            tree.currentPoint.add(note);
          } else {
            const node = new NoteNode(note.startTime);
            node.add(note);
            NoteNode.connect(tree.currentPoint, node);
            tree.currentPoint = node;
            noteNodeTree.addNoteNode(node);
          }
          tree.timesWithNotes++;
        }
        for (const lists of [holdLists, noteLists]) {
          for (const [_, list] of lists) {
            NoteNode.connect(list.currentPoint, list.tail);
            list.initJump();
          }
        }
      }
      const eventLayers = data.eventLayers;
      const length = eventLayers.length;
      const createSequence = (type, events, index) => {
        if (events) {
          const seqId = `#${id}.${index}.${EventType[type]}`;
          const sequence = EventNodeSequence.fromRPEJSON(type, events, chart, seqId);
          sequence.id = seqId;
          chart.sequenceMap.set(sequence.id, sequence);
          return sequence;
        }
      };
      const createExtendedSequence = (type, events) => {
        if (events) {
          const seqId = `#${id}.ex.${EventType[type]}`;
          const sequence = EventNodeSequence.fromRPEJSON(type, events, chart, seqId);
          sequence.id = seqId;
          chart.sequenceMap.set(sequence.id, sequence);
          return sequence;
        }
      };
      const speedSequences = [];
      for (let index = 0; index < length; index++) {
        const layerData = eventLayers[index];
        if (!layerData) {
          continue;
        }
        const layer = {
          moveX: createSequence(0 /* moveX */, layerData.moveXEvents, index),
          moveY: createSequence(1 /* moveY */, layerData.moveYEvents, index),
          rotate: createSequence(2 /* rotate */, layerData.rotateEvents, index),
          alpha: createSequence(3 /* alpha */, layerData.alphaEvents, index)
        };
        if (layerData.speedEvents) {
          const seq2 = createSequence(4 /* speed */, layerData.speedEvents, index);
          speedSequences.push(seq2);
        }
        line.eventLayers[index] = layer;
      }
      if (speedSequences.length > 1) {
        line.speedSequence = EventNodeSequence.mergeSequences(speedSequences);
        line.speedSequence.updateFloorPositionAfter(line.speedSequence.head.next, timeCalculator);
      } else if (speedSequences.length === 1) {
        line.speedSequence = speedSequences[0];
        chart.registerEventNodeSequence(4 /* speed */, `#${id}.speed`, speedSequences[0]);
      } else {
        const sequence = EventNodeSequence.newSeq(4 /* speed */, chart.effectiveBeats);
        line.speedSequence = sequence;
        chart.registerEventNodeSequence(4 /* speed */, `#${id}.speed`, sequence);
      }
      if (data.extended?.scaleXEvents) {
        line.extendedLayer.scaleX = createExtendedSequence(7 /* scaleX */, data.extended.scaleXEvents);
      } else {
        line.extendedLayer.scaleX = chart.createEventNodeSequence(7 /* scaleX */, `#${id}.ex.scaleX`);
      }
      if (data.extended?.scaleYEvents) {
        line.extendedLayer.scaleY = createExtendedSequence(8 /* scaleY */, data.extended.scaleYEvents);
      } else {
        line.extendedLayer.scaleY = chart.createEventNodeSequence(8 /* scaleY */, `#${id}.ex.scaleY`);
      }
      if (data.extended) {
        if (data.extended.textEvents) {
          line.extendedLayer.text = createExtendedSequence(9 /* text */, data.extended.textEvents);
        }
        if (data.extended.colorEvents) {
          line.extendedLayer.color = createExtendedSequence(10 /* color */, data.extended.colorEvents);
        }
      }
      return line;
    }
    static fromKPAJSON(version, chart, id, data, templates, timeCalculator) {
      const withNewEventStructure = version >= 150;
      const independentSpeedENS = version >= 201;
      const lowerCaseNameAndTexture = version >= 201;
      const line = new _JudgeLine(chart);
      line.id = id;
      line.name = lowerCaseNameAndTexture ? data.name : data.Name;
      line.rotatesWithFather = data.rotatesWithFather ?? false;
      line.anchor = data.anchor ?? [0.5, 0.5];
      line.texture = (lowerCaseNameAndTexture ? data.texture : data.Texture) ?? "line.png";
      line.cover = data.cover ?? true;
      line.zOrder = data.zOrder ?? 0;
      chart.judgeLineGroups[data.group].add(line);
      const nnnList = chart.nnnList;
      for (const isHold of [false, true]) {
        const key = `${isHold ? "hn" : "nn"}Lists`;
        const listsData = data[key];
        for (const name2 in listsData) {
          const listData = listsData[name2];
          if (withNewEventStructure) {
            const list = NNList.fromKPAJSON(isHold, chart.effectiveBeats, listData, nnnList, chart, `#${line.id}.${name2}`);
            list.parentLine = line;
            list.id = name2;
            line[key].set(name2, list);
          } else {
            line.getNNListFromOldKPAJSON(line[key], name2, isHold, chart.effectiveBeats, listData, nnnList, timeCalculator);
          }
        }
      }
      for (const child of data.children) {
        const childLine = _JudgeLine.fromKPAJSON(version, chart, child.id, child, templates, timeCalculator);
        childLine.father = line;
        line.children.add(childLine);
      }
      const unwrap = (sequence, predicate, typeStr) => {
        const value = sequence.head.next.value;
        if (!predicate(value)) {
          throw err.EXPECTED_TYPED_ENS(typeStr, sequence.id, value);
        }
        return sequence;
      };
      for (const eventLayerData of data.eventLayers) {
        const eventLayer = {};
        for (const key in eventLayerData) {
          eventLayer[key] = unwrap(chart.sequenceMap.get(eventLayerData[key]), (v) => typeof v === "number", "numeric");
        }
        line.eventLayers.push(eventLayer);
      }
      if (independentSpeedENS) {
        const seq2 = unwrap(
          chart.sequenceMap.get(data.speedEventNodeSeq),
          (v) => typeof v === "number",
          "numeric"
        );
        line.speedSequence = seq2;
      } else {
        const oldSequences = [];
        for (const layer of line.eventLayers) {
          const ly = layer;
          if (ly.speed) {
            oldSequences.push(ly.speed);
            ly.speed = null;
          }
        }
        let seq2;
        if (oldSequences.length > 1) {
          seq2 = EventNodeSequence.mergeSequences(
            oldSequences
          );
          seq2.updateFloorPositionAfter(seq2.head.next, timeCalculator);
        } else if (oldSequences.length === 1) {
          chart.registerEventNodeSequence(4 /* speed */, `#${line.id}.speed`, oldSequences[0]);
          seq2 = oldSequences[0];
          seq2.updateFloorPositionAfter(seq2.head.next, timeCalculator);
        } else {
          seq2 = chart.createEventNodeSequence(4 /* speed */, `#${line.id}.speed`);
        }
        line.speedSequence = seq2;
      }
      line.extendedLayer.scaleX = data.extended?.scaleXEvents ? unwrap(
        chart.sequenceMap.get(
          data.extended.scaleXEvents
        ),
        (v) => typeof v === "number",
        "numeric"
      ) : chart.createEventNodeSequence(7 /* scaleX */, `#${line.id}.ex.scaleX`);
      line.extendedLayer.scaleY = data.extended?.scaleYEvents ? unwrap(
        chart.sequenceMap.get(
          data.extended.scaleYEvents
        ),
        (v) => typeof v === "number",
        "numeric"
      ) : chart.createEventNodeSequence(8 /* scaleY */, `#${line.id}.ex.scaleY`);
      if (data.extended) {
        if (data.extended.textEvents) {
          line.extendedLayer.text = unwrap(chart.sequenceMap.get(data.extended.textEvents), (v) => typeof v === "string", "text");
        }
        if (data.extended.colorEvents) {
          line.extendedLayer.color = unwrap(chart.sequenceMap.get(data.extended.colorEvents), (v) => Array.isArray(v), "color");
        }
      }
      chart.judgeLines.push(line);
      return line;
    }
    getNNListFromOldKPAJSON(lists, namePrefix, isHold, effectiveBeats, listData, nnnList, timeCalculator) {
      const speed = listData.speed;
      const constructor = isHold ? HNList : NNList;
      const createdLists = /* @__PURE__ */ new Set();
      const getOrCreateNNList = (median, name2) => {
        if (lists.has(name2)) {
          return lists.get(name2);
        }
        const list = new constructor(speed, median, effectiveBeats);
        list.id = name2;
        list.parentLine = this;
        lists.set(name2, list);
        createdLists.add(list);
        return list;
      };
      const nns = listData.noteNodes;
      const len = nns.length;
      for (let i = 0; i < len; i++) {
        const nodeData = nns[i];
        const l = nodeData.notes.length;
        for (let j = 0; j < l; j++) {
          const noteData = nodeData.notes[j];
          const note = new Note(noteData);
          const median = getRangeMedian(note.yOffset);
          const list = getOrCreateNNList(median, namePrefix + "o" + median);
          const cur = list.currentPoint;
          if (!note.visibleBeats) {
            note.computeVisibleBeats(timeCalculator);
          }
          if (!(cur.type === 0 /* HEAD */) && TC2.eq(noteData.startTime, cur.startTime)) {
            cur.add(note);
          } else {
            const node = new NoteNode(noteData.startTime);
            node.add(note);
            NoteNode.connect(cur, node);
            nnnList.addNoteNode(node);
            list.currentPoint = node;
          }
        }
      }
      for (const list of createdLists) {
        NoteNode.connect(list.currentPoint, list.tail);
        list.initJump();
      }
    }
    getLayer(index) {
      if (index === "ex") {
        return this.extendedLayer;
      } else {
        return this.eventLayers[index];
      }
    }
    computeCurrentFloorPosition(beats, timeCalculator) {
      this.currentFloorPosition = this.speedSequence.getFloorPositionAt(beats, timeCalculator);
    }
    getRelativeFloorPositionAt(beats, timeCalculator) {
      return this.speedSequence.getFloorPositionAt(beats, timeCalculator) - this.currentFloorPosition;
    }
    /**
      * 通过速度序列的FloorPosition反解出一个时间范围。
      * 
      * KPA内核代码中最大的一坨史山，没有之一。
      * 
      * 谜面渲染时最耗时的函数
      * 
      * 调用此方法前需要先更新判定线当前的FP。
      * 
      * startY and endY must not be negative
      * @param beats 
      * @param timeCalculator 
      * @param startY 
      * @param endY 
      * @returns 
      */
    computeTimeRange(beats, timeCalculator, startY, endY) {
      const result = [];
      if (!this.speedSequence) {
        return result;
      }
      const speedSequence = this.speedSequence;
      const lineMonotonicity = speedSequence.monotonicity ?? 2 /* swinging */;
      const currentJudgeLineFloorPos = this.currentFloorPosition;
      let startNode = this.speedSequence.getNodeAt(beats);
      let range = [void 0, void 0];
      if (lineMonotonicity === 0 /* increasing */ && startY >= 0 && endY > 0) {
        return result;
      }
      const computeTime = (speed, currentPos, fore) => speed * currentPos <= 0 ? fore : timeCalculator.secondsToBeats(currentPos / (speed * 120) + timeCalculator.toSeconds(fore));
      while (true) {
        const thisTime = TC2.toBeats(startNode.time);
        const endNode = startNode.next;
        const nextStart = endNode.next;
        if (endNode.type === 1 /* TAIL */) {
          const thisPosY2 = startNode.floorPosition - currentJudgeLineFloorPos;
          const thisSpeed2 = startNode.value;
          if (range[0] === void 0) {
            if (thisSpeed2 > 0 && endY > thisPosY2) {
              range[0] = computeTime(
                thisSpeed2,
                startY - thisPosY2,
                thisTime
              );
            } else if (thisSpeed2 < 0 && startY < thisPosY2) {
              range[0] = computeTime(
                thisSpeed2,
                endY - thisPosY2,
                thisTime
              );
            } else if (thisSpeed2 === 0 && startY <= thisPosY2 && thisPosY2 <= endY) {
              range[0] = thisTime;
            }
          }
          if (range[0] !== void 0) {
            if (thisSpeed2 > 0 && endY > thisPosY2) {
              range[1] = computeTime(
                thisSpeed2,
                endY - thisPosY2,
                thisTime
              );
              result.push(range);
            } else if (thisSpeed2 < 0 && startY < thisPosY2) {
              range[1] = computeTime(
                thisSpeed2,
                startY - thisPosY2,
                thisTime
              );
              result.push(range);
            } else if (thisSpeed2 === 0) {
              range[1] = Infinity;
              result.push(range);
            }
          }
          break;
        }
        const nextTime = TC2.toBeats(nextStart.time);
        const thisPosY = startNode.floorPosition - currentJudgeLineFloorPos;
        const nextPosY = nextStart.floorPosition - currentJudgeLineFloorPos;
        let thisSpeed = startNode.value;
        let nextSpeed = endNode.value;
        if (Math.abs(thisSpeed) < 1e-8) {
          thisSpeed = 0;
        }
        if (Math.abs(nextSpeed) < 1e-8) {
          nextSpeed = 0;
        }
        if (thisSpeed * nextSpeed < 0) {
          const zeroTime = (nextTime - thisTime) * (0 - thisSpeed) / (nextSpeed - thisSpeed) + thisTime;
          const zeroPosY = speedSequence.getFloorPositionAt(zeroTime, timeCalculator) - currentJudgeLineFloorPos;
          const zeroSpeed = 0;
          if (range[0] === void 0) {
            if (thisSpeed > 0 && endY >= thisPosY || thisSpeed < 0 && startY <= thisPosY) {
              range[0] = thisTime;
            }
          }
          if (range[0] !== void 0) {
            if (thisSpeed > 0 && endY <= zeroPosY || thisSpeed < 0 && startY >= zeroPosY) {
              range[1] = zeroTime;
              result.push(range);
              if (lineMonotonicity !== 2 /* swinging */) {
                return result;
              }
              range = [void 0, void 0];
            }
          }
          if (range[0] === void 0) {
            if (nextSpeed > 0 && endY >= zeroPosY || nextSpeed < 0 && startY <= zeroPosY) {
              range[0] = zeroTime;
            }
          }
          if (range[0] !== void 0) {
            if (nextSpeed > 0 && endY <= nextPosY || nextSpeed < 0 && startY >= nextPosY) {
              range[1] = nextTime;
              result.push(range);
              if (lineMonotonicity !== 2 /* swinging */) {
                return result;
              }
              range = [void 0, void 0];
            }
          }
        } else {
          if (range[0] === void 0) {
            if ((thisSpeed > 0 || nextSpeed > 0) && endY >= thisPosY && startY < nextPosY) {
              range[0] = thisSpeed !== nextSpeed ? thisTime : computeTime(
                thisSpeed,
                startY - thisPosY,
                thisTime
              );
            } else if ((thisSpeed < 0 || nextSpeed < 0) && startY <= thisPosY && endY > nextPosY) {
              range[0] = thisSpeed !== nextSpeed ? thisTime : computeTime(
                thisSpeed,
                endY - thisPosY,
                thisTime
              );
            } else if (startY <= thisPosY && thisPosY <= endY) {
              range[0] = thisTime;
            }
          }
          if (range[0] !== void 0) {
            if ((thisSpeed > 0 || nextSpeed > 0) && endY <= nextPosY) {
              range[1] = thisSpeed !== nextSpeed ? nextTime : computeTime(
                thisSpeed,
                endY - thisPosY,
                thisTime
              );
              result.push(range);
              if (lineMonotonicity !== 2 /* swinging */) {
                return result;
              }
              range = [void 0, void 0];
            } else if ((thisSpeed < 0 || nextSpeed < 0) && startY >= thisPosY) {
              range[1] = thisSpeed !== nextSpeed ? nextTime : computeTime(
                thisSpeed,
                startY - thisPosY,
                thisTime
              );
              result.push(range);
              if (lineMonotonicity !== 2 /* swinging */) {
                return result;
              }
              range = [void 0, void 0];
            }
          }
        }
        startNode = nextStart;
      }
      return result;
    }
    /**
     * 
     * @deprecated 1.7.0
     * @param beats 
     * @param usePrev 如果取到节点，将使用EndNode的值。默认为FALSE
     * @returns 
     */
    getValues(beats, usePrev = false) {
      return [
        this.getStackedValue("moveX", beats, usePrev),
        this.getStackedValue("moveY", beats, usePrev),
        this.getStackedValue("rotate", beats, usePrev) / 180 * Math.PI,
        // 转换为弧度制
        this.getStackedValue("alpha", beats, usePrev)
      ];
    }
    getStackedValue(type, beats, usePrev = false) {
      const length = this.eventLayers.length;
      let current = 0;
      for (let index = 0; index < length; index++) {
        const layer = this.eventLayers[index];
        if (!layer || !layer[type]) {
          break;
        }
        current += layer[type].getValueAt(beats, usePrev);
      }
      return current;
    }
    getStackedValueBySeconds(type, beats, seconds, timeCalculator, usePrev = false) {
      const length = this.eventLayers.length;
      let current = 0;
      for (let index = 0; index < length; index++) {
        const layer = this.eventLayers[index];
        if (!layer || !layer[type]) {
          break;
        }
        current += layer[type].getValueAtBySecs(beats, seconds, timeCalculator, usePrev);
      }
      return current;
    }
    /**
     * 获取指定时间点的FloorPosition。
     * 
     * <del>为了向后兼容，保留了多层速度事件的机制。</del>
     * 
     * 已经删除了多层速度事件
     * @param beats 
     * @param timeCalculator 
     * @returns 
     * /
    getStackedFloorPosition(beats: number, timeCalculator: TimeCalculator) {
        
        const length = this.eventLayers.length;
        let current = 0;
        for (let index = 0; index < length; index++) {
            const layer = this.eventLayers[index];
            if (!layer || !layer.speed) {
                break;
            }
            current += layer.speed.getFloorPositionAt(beats, timeCalculator);
        }
        // console.log("integral", current)
        return current;
    }//*/
    /**
     * 获取对应速度和类型的Note树,没有则创建
     */
    getNNList(speed, yOffset, isHold, initsJump) {
      const lists = isHold ? this.hnLists : this.nnLists;
      const medianYOffset = getRangeMedian(yOffset);
      for (const [_, list2] of lists) {
        if (list2.speed === speed && list2.medianYOffset === medianYOffset) {
          return list2;
        }
      }
      const list = isHold ? new HNList(speed, medianYOffset, this.chart.effectiveBeats) : new NNList(speed, medianYOffset, this.chart.effectiveBeats);
      list.parentLine = this;
      NoteNode.connect(list.head, list.tail);
      if (initsJump) list.initJump();
      const id = (isHold ? "$" : "#") + speed + "o" + medianYOffset;
      lists.set(id, list);
      list.id = id;
      return list;
    }
    getNode(note, initsJump) {
      const speed = note.speed;
      const yOffset = note.yOffset;
      const isHold = note.type === 2 /* hold */;
      const tree = this.getNNList(speed, yOffset, isHold, initsJump);
      return tree.getNodeOf(note.startTime);
    }
    /**
     * 
     * @param eventNodeSequences To Collect the sequences used in this line
     * @returns 
     */
    dumpKPA(eventNodeSequences, judgeLineGroups) {
      const children = [];
      for (const line of this.children) {
        children.push(line.dumpKPA(eventNodeSequences, judgeLineGroups));
      }
      const eventLayers = [];
      for (let i = 0; i < this.eventLayers.length; i++) {
        const layer = this.eventLayers[i];
        if (!layer) continue;
        const layerData = {};
        for (const type in layer) {
          const sequence = layer[type];
          if (!sequence) continue;
          eventNodeSequences.add(sequence);
          layerData[type] = sequence.id;
        }
        eventLayers.push(layerData);
      }
      const hnListsData = {};
      const nnListsData = {};
      for (const [id, list] of this.hnLists) {
        hnListsData[id] = list.dumpKPA();
      }
      for (const [id, list] of this.nnLists) {
        nnListsData[id] = list.dumpKPA();
      }
      const extended = {
        scaleXEvents: this.extendedLayer.scaleX?.id,
        scaleYEvents: this.extendedLayer.scaleY?.id,
        textEvents: this.extendedLayer.text?.id,
        colorEvents: this.extendedLayer.color?.id
      };
      eventNodeSequences.add(this.extendedLayer.scaleX);
      eventNodeSequences.add(this.extendedLayer.scaleY);
      if (this.extendedLayer.color) {
        eventNodeSequences.add(this.extendedLayer.color);
      }
      if (this.extendedLayer.text) {
        eventNodeSequences.add(this.extendedLayer.text);
      }
      eventNodeSequences.add(this.speedSequence);
      return {
        group: judgeLineGroups.indexOf(this.group),
        id: this.id,
        name: this.name,
        texture: this.texture,
        anchor: this.anchor,
        rotatesWithFather: this.rotatesWithFather,
        children,
        eventLayers,
        speedEventNodeSeq: this.speedSequence?.id,
        hnLists: hnListsData,
        nnLists: nnListsData,
        cover: this.cover,
        extended,
        zOrder: this.zOrder === 0 ? void 0 : this.zOrder
      };
    }
    /*
        暂时不用此方法
        updateNNListFloorPositions() {
            for (const lists of [this.nnLists, this.hnLists]) {
                for (const list of lists) {
    
                }
            }
        }
            */
    updateEffectiveBeats(EB) {
      for (let i = 0; i < this.eventLayers.length; i++) {
        const layer = this.eventLayers[i];
        for (const type in layer) {
          const sequence = layer[type];
          sequence.effectiveBeats = EB;
        }
      }
      for (const lists of [this.nnLists, this.hnLists]) {
        for (const [_, list] of lists) {
          list.effectiveBeats = EB;
        }
      }
    }
    static checkinterdependency(judgeLine, toBeFather) {
      const descendantsAndSelf = /* @__PURE__ */ new Set();
      const add = (line) => {
        descendantsAndSelf.add(line);
        for (const child of line.children) {
          add(child);
        }
      };
      add(judgeLine);
      return descendantsAndSelf.has(toBeFather);
    }
  };

  // node_modules/kipphi/bpm.ts
  var BPMStartNode = class extends EventStartNode {
    /**
     * 创建一个新的BPM起始节点
     * @param startTime 节点开始时间
     * @param bpm BPM值
     */
    constructor(startTime, bpm) {
      super(startTime, bpm);
      /** 缓存的起始积分值，用于时间计算 */
      __publicField(this, "cachedStartIntegral");
      /** 缓存的积分值，用于时间计算 */
      __publicField(this, "cachedIntegral");
      /** 下一个BPM结束节点或尾部节点 */
      __publicField(this, "next");
      /** 上一个BPM结束节点或头部节点 */
      __publicField(this, "previous");
    }
    /**
     * 计算指定拍数对应的秒数
     * @param beats 拍数
     * @returns 对应的秒数
     */
    getSeconds(beats) {
      return (beats - TC2.toBeats(this.time)) * 60 / this.value;
    }
    /**
     * 获取当前BPM段的完整持续时间（秒）
     * @this NonLastBPMStartNode 非最后一个BPM节点
     * @returns 当前BPM段的持续时间（秒）
     */
    getFullSeconds() {
      return (TC2.toBeats(this.next.time) - TC2.toBeats(this.time)) * 60 / this.value;
    }
  };
  var BPMEndNode = class extends EventEndNode {
    /**
     * 创建一个新的BPM结束节点
     * @param endTime 节点结束时间
     */
    constructor(endTime) {
      super(endTime, null);
      /** 每拍的秒数(Seconds Per Beat) */
      __publicField(this, "spb");
      /** 前一个BPM起始节点 */
      __publicField(this, "previous");
      /** 下一个BPM起始节点 */
      __publicField(this, "next");
    }
    // @ts-expect-error 强加一个getter
    get value() {
      return this.previous.value;
    }
    set value(value) {
      if (!this.previous) {
        return;
      }
      this.previous.value = value;
    }
  };
  var BPMSequence = class extends EventNodeSequence {
    /**
     * 创建BPM序列
     * @param bpmList BPM片段数据列表
     * @param duration 总持续时间
     */
    constructor(bpmList, duration) {
      super(6 /* bpm */, null);
      this.duration = duration;
      /** 以秒计时的跳转数组，处理从秒访问节点 */
      __publicField(this, "secondJump");
      let curPos = this.head;
      let next = bpmList[0];
      this.listLength = bpmList.length;
      for (let i = 1; i < bpmList.length; i++) {
        const each = next;
        next = bpmList[i];
        const startNode = new BPMStartNode(each.startTime, each.bpm);
        const endNode = new BPMEndNode(next.startTime);
        BPMStartNode.connect(startNode, endNode);
        BPMStartNode.connect(curPos, startNode);
        curPos = endNode;
      }
      const last = new BPMStartNode(next.startTime, next.bpm);
      BPMStartNode.connect(curPos, last);
      BPMStartNode.connect(last, this.tail);
      this.initJump();
    }
    /**
     * 初始化跳转数组
     */
    initJump() {
      this.effectiveBeats = TC2.toBeats(this.tail.previous.time);
      if (this.effectiveBeats !== 0) {
        super.initJump();
      }
      this.updateSecondJump();
    }
    /**
     * 更新秒跳转数组。
     * 
     * 缓存每个节点的秒数发生在这里。
     */
    updateSecondJump() {
      console.log(111);
      let integral = 0;
      let node = this.head.next;
      while (true) {
        node.cachedStartIntegral = integral;
        if (node.next.type === 1 /* TAIL */) {
          break;
        }
        integral += node.getFullSeconds();
        const endNode = node.next;
        node.cachedIntegral = integral;
        node = endNode.next;
      }
      node.cachedStartIntegral = integral;
      if (this.effectiveBeats === 0) {
        return;
      }
      const originalListLength = this.listLength;
      this.secondJump = new JumpArray(
        this.head,
        this.tail,
        originalListLength,
        this.duration,
        (node2) => {
          if (node2.type === 1 /* TAIL */) {
            return [null, null];
          }
          if (node2.type === 0 /* HEAD */) {
            return [0, node2.next];
          }
          const endNode = node2.next;
          const time = node2.cachedIntegral;
          const nextNode = endNode.next;
          if (nextNode.next.type === 1 /* TAIL */) {
            return [time, nextNode.next];
          } else {
            return [time, nextNode];
          }
        },
        (node2, seconds) => {
          return node2.cachedIntegral > seconds ? false : node2.next.next;
        }
      );
    }
    /**
     * 更新跳转数组
     * @param from 起始节点
     * @param to 结束节点
     */
    updateJump(from, to) {
      super.updateJump(from, to);
      this.updateSecondJump();
    }
    /**
     * 根据秒数获取BPM起始节点
     * @param seconds 秒数
     * @returns 对应的BPM起始节点
     */
    getNodeBySeconds(seconds) {
      if (this.effectiveBeats === 0) {
        return this.tail.previous;
      }
      const node = this.secondJump.getNodeAt(seconds);
      if (node.type === 1 /* TAIL */) {
        return node.previous;
      }
      return node;
    }
    /**
     * 导出BPM数据
     * @returns BPM片段数据数组
     */
    dumpBPM() {
      let cur = this.head.next;
      const ret = [];
      while (true) {
        ret.push({
          bpm: cur.value,
          startTime: cur.time
        });
        const end = cur.next;
        if (end.type === 1 /* TAIL */) {
          break;
        }
        cur = end.next;
      }
      return ret;
    }
    /**
     * 根据拍数获取节点
     * 
     * @param beats 拍数
     * @param usePrev 是否使用前一个节点。假设有两个BPM片段，0-2拍，2-无穷，`getNodeAt(2, true)` 会返回第一个片段的开始节点
     * @returns 对应的BPM起始节点
     */
    getNodeAt(beats, usePrev) {
      return super.getNodeAt(beats, usePrev);
    }
  };
  var TimeCalculator = class {
    /**
     * 创建时间计算器
     */
    constructor() {
      /** BPM片段数据列表 */
      __publicField(this, "bpmList");
      /** BPM序列 */
      __publicField(this, "bpmSequence");
      /** 总持续时间 */
      __publicField(this, "duration");
    }
    /**
     * 初始化BPM序列
     */
    initSequence() {
      if (!this.bpmList || !this.duration) {
        throw new Error("TimeCalculator: bpmList and duration must be set before initSequence");
      }
      const bpmList = this.bpmList;
      this.bpmSequence = new BPMSequence(bpmList, this.duration);
    }
    /**
     * 将拍数转换为秒数
     * @param beats 拍数
     * @returns 对应的秒数
     */
    toSeconds(beats) {
      const node = this.bpmSequence.getNodeAt(beats);
      return node.cachedStartIntegral + node.getSeconds(beats);
    }
    /**
     * 获取从beats1到beats2的秒数
     * @param beats1 起始拍数
     * @param beats2 结束拍数
     * @returns 两拍数之间的秒数差
     */
    segmentToSeconds(beats1, beats2) {
      const ret = this.toSeconds(beats2) - this.toSeconds(beats1);
      return ret;
    }
    /**
     * 将秒数转换为拍数
     * @param seconds 秒数
     * @returns 对应的拍数
     */
    secondsToBeats(seconds) {
      const node = this.bpmSequence.getNodeBySeconds(seconds);
      const beats = (seconds - node.cachedStartIntegral) * node.value / 60;
      return TC2.toBeats(node.time) + beats;
    }
    /**
     * 导出BPM数据
     * @returns BPM片段数据数组
     */
    dump() {
      return this.bpmSequence.dumpBPM();
    }
  };

  // node_modules/kipphi/version.ts
  var VERSION = 220;
  var SCHEMA = "https://cdn.jsdelivr.net/npm/kipphi@2.1.0/chartType2.schema.json";

  // node_modules/kipphi/chart.ts
  var Chart = class _Chart {
    constructor() {
      /** 谱面中所有的判定线列表 */
      __publicField(this, "judgeLines", []);
      /** 时间计算器，用于处理BPM变化和时间转换 */
      __publicField(this, "timeCalculator", new TimeCalculator());
      /** 无父级的根判定线列表 */
      __publicField(this, "orphanLines", []);
      /** 谱面名称 */
      __publicField(this, "name", "unknown");
      /** 谱面难度等级 */
      __publicField(this, "level", "unknown");
      /** 曲师信息 */
      __publicField(this, "composer", "unknown");
      /** 谱师信息 */
      __publicField(this, "charter", "unknown");
      /** 插画师信息 */
      __publicField(this, "illustrator", "unknown");
      /** 谱面偏移时间（秒） */
      __publicField(this, "offset", 0);
      /** 模板缓动库，用于管理和复用缓动函数 */
      __publicField(this, "templateEasingLib", new TemplateEasingLib(EventNodeSequence.newSeq, ExpressionEvaluator));
      __publicField(this, "macroLib", new MacroLib());
      /** 事件序列映射表，通过ID索引事件序列 */
      __publicField(this, "sequenceMap", /* @__PURE__ */ new Map());
      /** 有效节拍数（基于谱面持续时间计算得出） */
      __publicField(this, "effectiveBeats");
      /** 音符节点列表，用于管理谱面上的所有音符 */
      __publicField(this, "nnnList");
      /** 判定线组列表，用于组织和分类判定线 */
      __publicField(this, "judgeLineGroups", []);
      /** 谱面持续时间（秒） */
      __publicField(this, "duration");
      /** 谱面制作所用时间（以秒计） */
      __publicField(this, "chartingSeconds");
      /** RPE格式的谱面制作时间（以秒计） */
      __publicField(this, "rpeChartingSeconds");
      /** 标记谱面是否已被修改 */
      __publicField(this, "modified", false);
      /** 谱面最大连击数 */
      __publicField(this, "maxCombo", 0);
      /** 暂停按钮绑定的判定线 */
      __publicField(this, "pauseAttach", null);
      /** 连击数字绑定的判定线 */
      __publicField(this, "combonumberAttach", null);
      /** 连击标识绑定的判定线 */
      __publicField(this, "comboAttach", null);
      /** 进度条绑定的判定线 */
      __publicField(this, "barAttach", null);
      /** 分数显示绑定的判定线 */
      __publicField(this, "scoreAttach", null);
      /** 歌曲名称显示绑定的判定线 */
      __publicField(this, "nameAttach", null);
      /** 难度等级显示绑定的判定线 */
      __publicField(this, "levelAttach", null);
      /** 仅用于构造时检查 
       * @internal
       */
      __publicField(this, "segmentedTemplates", /* @__PURE__ */ new Map());
    }
    /**
     * 获取有效节拍数
     * @returns 基于谱面持续时间计算的有效节拍数
     */
    getEffectiveBeats() {
      const effectiveBeats = this.timeCalculator.secondsToBeats(this.duration);
      this.effectiveBeats = effectiveBeats;
      return this.effectiveBeats;
    }
    /**
     * 从RPE格式的JSON数据创建谱面对象
     * @param data RPE格式的谱面数据
     * @param duration 谱面持续时间（秒）
     * @returns 创建的Chart对象
     */
    static fromRPEJSON(data, duration) {
      const chart = new _Chart();
      chart.judgeLineGroups = (data.judgeLineGroup || ["Default"]).map((group) => new JudgeLineGroup(group));
      chart.name = data.META.name;
      chart.level = data.META.level;
      chart.offset = data.META.offset;
      chart.composer = data.META.composer ?? "unknown";
      chart.charter = data.META.charter ?? "unknown";
      chart.illustrator = data.META.illustration ?? "unknown";
      chart.duration = duration;
      chart.chartingSeconds = data.kpaChartTime ?? 0;
      chart.rpeChartingSeconds = data.chartTime ?? 0;
      chart.chartingSeconds = 0;
      chart.initCalculator(data.BPMList);
      chart.nnnList = new NNNList(chart.getEffectiveBeats());
      const judgeLineDataList = data.judgeLineList;
      const judgeLineList = judgeLineDataList.map(
        (lineData, id) => JudgeLine.fromRPEJSON(chart, id, lineData, chart.templateEasingLib, chart.timeCalculator)
      );
      const length = judgeLineList.length;
      chart.judgeLines = judgeLineList;
      for (let i = 0; i < length; i++) {
        const data2 = judgeLineDataList[i];
        const line = judgeLineList[i];
        const father = data2.father === -1 ? null : judgeLineList[data2.father];
        if (father) {
          father.children.add(line);
          line.father = father;
        } else {
          chart.orphanLines.push(line);
        }
      }
      chart.countMaxCombo();
      return chart;
    }
    /**
     * 从KPA格式的JSON数据创建谱面对象
     * @param data KPA格式的谱面数据
     * @returns 创建的Chart对象
     */
    static fromKPAJSON(data) {
      const chart = new _Chart();
      chart.duration = data.duration;
      chart.name = data.info.name;
      chart.level = data.info.level;
      chart.illustrator = data.info.illustrator ?? "unknown";
      chart.composer = data.info.composer ?? "unknown";
      chart.charter = data.info.charter ?? "unknown";
      chart.offset = data.offset;
      chart.judgeLineGroups = data.judgeLineGroups.map((group) => new JudgeLineGroup(group));
      const interpreteAsSecs = data.version && data.version >= 203;
      if (interpreteAsSecs) {
        chart.chartingSeconds = data.chartTime ?? 0;
        chart.rpeChartingSeconds = data.rpeChartTime ?? 0;
      } else {
        chart.chartingSeconds = data.chartTime ? data.chartTime * 60 : 0;
        chart.rpeChartingSeconds = data.rpeChartTime ? data.rpeChartTime * 60 : 0;
      }
      chart.initCalculator(data.bpmList);
      chart.nnnList = new NNNList(chart.getEffectiveBeats());
      const isKPA2 = data.version >= 200;
      const templateEasings = isKPA2 ? data.templateEasings : data.envEasings;
      const len = templateEasings.length;
      for (let i = 0; i < len; i++) {
        const easingData = templateEasings[i];
        chart.templateEasingLib.require(easingData.name);
      }
      if (isKPA2) {
        chart.templateEasingLib.readWrapperEasings(data.wrapperEasings);
        const sequences = data.eventNodeSequences;
        const length = sequences.length;
        for (let i = 0; i < length; i++) {
          const seqData = sequences[i];
          const sequence = EventNodeSequence.fromKPA2JSON(
            seqData.type,
            seqData.events,
            chart,
            seqData.id,
            seqData.final
          );
          sequence.id = seqData.id;
          chart.sequenceMap.set(sequence.id, sequence);
        }
        chart.macroLib.readTimeMacros(data.timeMacros ?? []);
        chart.macroLib.readValueMacros(data.valueMacros ?? []);
      } else {
        const sequences = data.eventNodeSequences;
        const length = sequences.length;
        for (let i = 0; i < length; i++) {
          const seqData = sequences[i];
          const sequence = EventNodeSequence.fromRPEJSON(
            seqData.type,
            seqData.events,
            chart,
            seqData.id,
            seqData.endValue
          );
          sequence.id = seqData.id;
          chart.sequenceMap.set(sequence.id, sequence);
        }
      }
      for (let i = 0; i < len; i++) {
        const easingData = templateEasings[i];
        const sequence = chart.sequenceMap.get(easingData.content);
        if (!sequence) {
          continue;
        }
        if (sequence.type !== 5 /* easing */) {
          throw err.CANNOT_IMPLEMENT_TEMEAS_WITH_NON_EASING_ENS(easingData.name);
        }
        if (typeof sequence.head.next.value !== "number") {
          throw err.CANNOT_IMPLEMENT_TEMEAS_WITH_NON_NUMERIC_ENS(easingData.name);
        }
        chart.templateEasingLib.implement(easingData.name, sequence);
      }
      for (let i = 0; i < len; i++) {
        const easingData = templateEasings[i];
        const sequence = chart.sequenceMap.get(easingData.content);
        if (sequence.hasReferenceTo(sequence)) {
          throw err.TEMPLATE_EASING_CIRCULAR_REFERENCE(easingData.name);
        }
      }
      chart.templateEasingLib.check();
      chart.checkSegmentedTemplates();
      for (const lineData of data.orphanLines) {
        const line = JudgeLine.fromKPAJSON(data.version, chart, lineData.id, lineData, chart.templateEasingLib, chart.timeCalculator);
        chart.orphanLines.push(line);
      }
      chart.judgeLines.sort((a, b) => a.id - b.id);
      chart.countMaxCombo();
      const ui = data.ui;
      if (ui) for (const uiname of ["combo", "combonumber", "score", "pause", "bar", "name", "level"]) {
        if (typeof ui[uiname] === "number") {
          const line = chart.judgeLines[ui[uiname]];
          if (!line) {
            continue;
          }
          chart.attachUIToLine(uiname, line);
        }
      }
      return chart;
    }
    /**
     * 初始化时间计算器
     * @param bpmList BPM变化列表
     */
    initCalculator(bpmList) {
      this.timeCalculator.bpmList = bpmList;
      this.timeCalculator.duration = this.duration;
      this.timeCalculator.initSequence();
    }
    /**
     * 更新有效节拍数
     * @param duration 新的持续时间
     */
    updateEffectiveBeats(duration) {
      const EB = this.timeCalculator.secondsToBeats(duration);
      for (let i = 0; i < this.judgeLines.length; i++) {
        const judgeLine = this.judgeLines[i];
        judgeLine.updateEffectiveBeats(EB);
      }
    }
    /**
     * 导出为KPA格式数据
     * @returns KPA格式的谱面数据对象
     */
    dumpKPA() {
      const eventNodeSequenceCollector = /* @__PURE__ */ new Set();
      const orphanLines = [];
      for (const line of this.orphanLines) {
        orphanLines.push(line.dumpKPA(eventNodeSequenceCollector, this.judgeLineGroups));
      }
      const envEasings = this.templateEasingLib.dump(eventNodeSequenceCollector);
      const eventNodeSequenceData = [];
      for (const sequence of eventNodeSequenceCollector) {
        eventNodeSequenceData.push(sequence.dump());
      }
      return {
        version: VERSION,
        $schema: SCHEMA,
        duration: this.duration,
        bpmList: this.timeCalculator.dump(),
        templateEasings: envEasings,
        wrapperEasings: this.templateEasingLib.dumpWrapperEasings(),
        macroEvaluators: this.macroLib.dumpMacroEvaluators(),
        timeMacros: this.macroLib.dumpTimeMacros(),
        valueMacros: this.macroLib.dumpValueMacros(),
        eventNodeSequences: eventNodeSequenceData,
        info: {
          level: this.level,
          name: this.name,
          charter: this.charter,
          illustrator: this.illustrator,
          composer: this.composer
        },
        ui: {
          combo: this.comboAttach?.id,
          combonumber: this.combonumberAttach?.id,
          score: this.scoreAttach?.id,
          pause: this.pauseAttach?.id,
          bar: this.barAttach?.id,
          name: this.nameAttach?.id,
          level: this.levelAttach?.id
        },
        offset: this.offset,
        orphanLines,
        judgeLineGroups: this.judgeLineGroups.map((g) => g.name),
        chartTime: this.chartingSeconds,
        rpeChartTime: this.rpeChartingSeconds
      };
    }
    /**
     * 创建一个新的二级音符节点
     * @param time 节点时间
     * @returns 新创建的NNNode对象
     */
    createNNNode(time) {
      return new NNNode(time);
    }
    /**
     * 创建一个新的事件节点序列
     * @param type 事件类型
     * @param name 序列名称（ID）
     * @returns 新创建的事件节点序列
     * @throws {KPAError<ERROR_IDS.SEQUENCE_NAME_OCCUPIED>}
     */
    createEventNodeSequence(type, name2) {
      if (this.sequenceMap.has(name2)) {
        throw err.SEQUENCE_NAME_OCCUPIED(name2);
      }
      const seq2 = EventNodeSequence.newSeq(type, this.getEffectiveBeats());
      seq2.id = name2;
      this.sequenceMap.set(name2, seq2);
      return seq2;
    }
    registerEventNodeSequence(type, name2, seq2) {
      if (this.sequenceMap.has(name2)) {
        throw err.SEQUENCE_NAME_OCCUPIED(name2);
      }
      seq2.id = name2;
      this.sequenceMap.set(name2, seq2);
    }
    /**
     * 对谱面物量进行重新计数。
     * 
     * 不会返回值，谱面物量存储在 `this.maxCombo` 中。
     */
    countMaxCombo() {
      let combo = 0;
      const nnnlist = this.nnnList;
      for (let node = nnnlist.head.next; node.type !== 1 /* TAIL */; node = node.next) {
        const nns = node.noteNodes;
        const nnsLength = nns.length;
        for (let i = 0; i < nnsLength; i++) {
          const nn = nns[i];
          combo += nn.notes.reduce((prev, note) => prev + (note.isFake ? 0 : 1), 0);
        }
        const hns = node.holdNodes;
        const hnsLength = hns.length;
        for (let i = 0; i < hnsLength; i++) {
          const hn = hns[i];
          combo += hn.notes.reduce((prev, hold) => prev + (hold.isFake ? 0 : 1), 0);
        }
      }
      this.maxCombo = combo;
    }
    /**
     * 将UI绑定到某判定线
     * @param ui UI名称，与RPEJSON中的代号相同
     * @param judgeLine 所要绑定的目标判定线
     * @throws {KPAError<ERROR_IDS.UI_OCCUPIED>}
     */
    attachUIToLine(ui, judgeLine) {
      const key = `${ui}Attach`;
      if (this[key]) {
        throw err.UI_OCCUPIED(ui);
      }
      this[key] = judgeLine;
      judgeLine.hasAttachUI = true;
    }
    /**
     * 移除谱面中某个UI的绑定，使UI进入未绑定状态
     * @param ui UI名称，与RPEJSON中的相同
     * @returns 
     */
    detachUI(ui) {
      const key = `${ui}Attach`;
      const judgeLine = this[key];
      if (!judgeLine) {
        return;
      }
      this[key] = null;
      if (![
        // 看着好丑
        this.barAttach,
        this.nameAttach,
        this.comboAttach,
        this.scoreAttach,
        this.combonumberAttach,
        this.levelAttach,
        this.pauseAttach
      ].includes(judgeLine)) {
        judgeLine.hasAttachUI = false;
      }
    }
    /**
     * 查询指定判定线上绑定的UI组件
     * @param judgeLine 目标判定线
     * @returns 绑定到该判定线上的UI组件名称数组
     */
    queryJudgeLineUI(judgeLine) {
      const arr = [];
      for (const ui of ["combo", "combonumber", "score", "pause", "bar", "name", "level"]) {
        if (this[`${ui}Attach`] === judgeLine) {
          arr.push(ui);
        }
      }
      return arr;
    }
    /**
     * 扫描所有用到的判定线贴图（纹理）并返回
     * 
     * 给谱面播放器的接口，谱面播放器需要在初加载时提供贴图
     * @returns 所有使用的纹理名称集合
     */
    scanAllTextures() {
      const textures = /* @__PURE__ */ new Set();
      for (const line of this.judgeLines) {
        textures.add(line.texture);
      }
      return textures;
    }
    /**
     * 使用KPA2数据创建一个缓动对象。
     * 
     * 只有对贝塞尔缓动和截段缓动才会创建新对象，其他几种缓动从缓动库等中的对象池获取
     * @param data 缓动数据
     * @returns 创建的缓动对象
     */
    createEasingFromData(data) {
      switch (data.type) {
        case 2 /* bezier */:
          return new BezierEasing([data.bezier[0], data.bezier[1]], [data.bezier[2], data.bezier[3]]);
        case 0 /* normal */:
          return rpeEasingArray[data.identifier];
        case 3 /* segmented */:
          return new SegmentedEasing(this.createEasingFromData(data.inner), data.left, data.right);
        case 1 /* template */:
          return this.templateEasingLib.get(data.identifier);
        case 4 /* wrapper */:
          return this.templateEasingLib.getWrapper(data.identifier);
      }
    }
    /**
     * 使用KPA2数据创建一个求值器对象。
     * 
     * 求值器只有缓动型和表达式型两类。
     * @param data 求值器数据
     * @param type 事件值类型
     * @returns 创建的求值器对象
     */
    bindEvaluator(node, data, type, pos) {
      switch (data.type) {
        case 0 /* eased */:
          node.evaluator = this.createEasedEvaluator(data, type);
          break;
        case 1 /* expressionbased */:
          node.evaluator = this.createExpressionEvaluator(data);
          break;
        case 2 /* macro */:
          this.bindMacroEvaluator(node, data, pos);
      }
    }
    /**
     * 使用KPA2数据创建一个缓动求值器。
     * 
     * 对于普通缓动，这些求值器是从对应类构造器的静态对象池属性中获取的。
     * @param data 缓动求值器数据
     * @param type 事件值类型
     * @returns 创建的缓动求值器对象
     */
    createEasedEvaluator(data, type) {
      switch (type) {
        case 0 /* numeric */:
          return data.easing.type === 0 /* normal */ ? NumericEasedEvaluator.evaluatorsOfNormalEasing[data.easing.identifier] : new NumericEasedEvaluator(this.createEasingFromData(data.easing));
        case 1 /* color */:
          return data.easing.type === 0 /* normal */ ? ColorEasedEvaluator.evaluatorsOfNormalEasing[data.easing.identifier] : new ColorEasedEvaluator(this.createEasingFromData(data.easing));
        case 2 /* text */:
          return data.easing.type === 0 /* normal */ ? TextEasedEvaluator.evaluatorsOfNoEzAndItpAs[data.easing.identifier][data.interpretedAs] : new TextEasedEvaluator(this.createEasingFromData(data.easing), data.interpretedAs);
      }
    }
    /**
     * 用一个缓动和事件类型获取一个缓动求值器
     * @param easing 缓动对象
     * @param type 事件值类型
     * @param interpreteAs 文本解释方式
     * @returns 对应类型的缓动求值器
     */
    getEasedEvaluator(easing, type, interpreteAs) {
      const easingIsNormal = easing instanceof NormalEasing;
      switch (type) {
        case 0 /* numeric */:
          return easingIsNormal ? NumericEasedEvaluator.evaluatorsOfNormalEasing[easing.rpeId] : new NumericEasedEvaluator(easing);
        case 1 /* color */:
          return easingIsNormal ? ColorEasedEvaluator.evaluatorsOfNormalEasing[easing.rpeId] : new ColorEasedEvaluator(easing);
        case 2 /* text */:
          return easingIsNormal ? TextEasedEvaluator.evaluatorsOfNoEzAndItpAs[easing.rpeId][interpreteAs] : new TextEasedEvaluator(easing, interpreteAs);
      }
    }
    /**
     * 根据JavaScript表达式创建表达式求值器
     * @param data 表达式求值器数据
     * @returns 创建的表达式求值器对象
     */
    createExpressionEvaluator(data) {
      return new ExpressionEvaluator(data.jsExpr);
    }
    bindMacroEvaluator(node, data, pos) {
      const key = data.name;
      if (!key) {
        throw err.MISSING_MACRO_EVALUATOR_KEY(pos);
      }
      const evaluator = this.macroLib.macroEvaluators.get(key);
      if (!evaluator) {
        throw err.MACRO_EVALUATOR_NOT_FOUND(key, pos);
      }
      node.evaluator = evaluator;
      evaluator.consumers.set(node, new ExpressionEvaluator(data.compiled || "0"));
    }
    /**
     * 使用KPA2JSON创建一对面对面节点
     * @param data 事件数据
     * @param type 事件值类型
     * @returns 包含起始节点和结束节点的元组
     */
    createEventFromData(data, type, pos) {
      const start = new EventStartNode(data.startTime, data.start);
      const end = new EventEndNode(data.endTime, data.end);
      this.bindEvaluator(start, data.evaluator, type, pos);
      if (data.macroStart) {
        this.bindValueMacro(start, data.macroStart, pos);
      }
      if (data.macroEnd) {
        this.bindValueMacro(end, data.macroEnd, pos);
      }
      if (data.macroStartTime) {
        this.bindTimeMacro(start, data.macroStartTime, pos);
      }
      if (data.startLinkedMacro) {
        for (const macroLink of data.startLinkedMacro) {
          this.linkMacro(start, macroLink, pos);
        }
      }
      if (data.endLinkedMacro) {
        for (const macroLink of data.endLinkedMacro) {
          this.linkMacro(end, macroLink, pos);
        }
      }
      EventNode.connect(start, end);
      return [start, end];
    }
    createFinalEventStartNodeFromData(data, type, pos) {
      const node = new EventStartNode(data.startTime, data.start);
      this.bindEvaluator(node, data.evaluator, type, pos);
      if (typeof data.macro === "string") {
        this.bindValueMacro(node, data.macro, pos);
      }
      if (typeof data.macroTime === "string") {
        this.bindTimeMacro(node, data.macroTime, pos);
      }
      if (data.linkedMacro) {
        for (const macroLink of data.linkedMacro) {
          this.linkMacro(node, macroLink, pos);
        }
      }
      return node;
    }
    bindTimeMacro(node, macroData, pos) {
      const id = Array.isArray(macroData) ? macroData[0] : macroData;
      const macro = this.macroLib.timeMacros.get(id);
      if (typeof macro === "object" && macro instanceof EventMacroTime) {
        node.macroTime = macro;
        macro.bindNode(node, macroData, pos);
      } else {
        err.TIME_MACRO_NOT_FOUND(id, pos).warn();
      }
      return null;
    }
    bindValueMacro(node, macroData, pos) {
      const id = Array.isArray(macroData) ? macroData[0] : macroData;
      const macro = this.macroLib.valueMacros.get(id);
      if (typeof macro === "object" && macro instanceof EventMacroValue) {
        node.macro = macro;
        macro.bindNode(node, macroData, pos);
      } else {
        err.VALUE_MACRO_NOT_FOUND(id, pos).warn();
      }
      return null;
    }
    linkMacro(node, linkData, pos) {
      const prefix = linkData[0].split(":")[0];
      const macroDict = prefix === "time" ? this.macroLib.timeMacros : this.macroLib.valueMacros;
      const realName = linkData[0].substring(prefix.length + 1);
      const macro = macroDict.get(realName);
      if (typeof macro === "object" && macro instanceof EventMacro) {
        macro.linkProtoNode(node, linkData[1]);
      } else {
        err[`${prefix.toUpperCase()}_MACRO_NOT_FOUND`](realName, pos).warn();
      }
      return null;
    }
    bindNoteMacro(note, macroData, pos) {
      const id = Array.isArray(macroData) ? macroData[0] : macroData;
      const macro = this.macroLib.noteMacros.get(id);
      if (typeof macro === "object" && macro instanceof NoteMacro) {
        note.macro = macro;
        macro.bindNote(note, macroData, pos);
      } else {
        err.NOTE_MACRO_NOT_FOUND(id, pos).warn();
      }
      return null;
    }
    linkNoteMacro(note, linkData, pos) {
      const macro = this.macroLib.noteMacros.get(linkData[0]);
      if (typeof macro === "object" && macro instanceof NoteMacro) {
        macro.linkProtoNote(note, linkData[1]);
      } else {
        err.NOTE_MACRO_NOT_FOUND(linkData[0], pos).warn();
      }
      return null;
    }
    /* 暂时不用此方法，因为谱面播放器里面还是用反解法弄的
    updateNNListsFromENS(speedENS: SpeedENS) {
        
    }
    */
    checkErrors() {
      KPAError.flush();
      for (const [_, seq2] of this.sequenceMap) {
        seq2.checkErrors();
      }
    }
    updateAllFloorPositions() {
      for (const [_, seq2] of this.sequenceMap) {
        if (seq2.type === 4 /* speed */) {
          seq2.updateFloorPositionAfter(seq2.head.next, this.timeCalculator);
        }
      }
    }
    /**
     * 用于构造谱面时检查
     */
    checkSegmentedTemplates() {
      for (const [easing, [pos, time]] of this.segmentedTemplates) {
        const inner = easing.easing;
        if (inner.getValue(easing.left) === inner.getValue(easing.right)) {
          err.EASING_DELTA_CANNOT_BE_ZERO(pos, time).warn();
        }
      }
      this.segmentedTemplates.clear();
    }
  };
  var JudgeLineGroup = class {
    /**
     * 创建一个新的判定线组
     * @param name 组名称
     */
    constructor(name2) {
      this.name = name2;
      /**
       * 该只读标记只是为了防止外部修改，内部可以修改
       * 
       * 属于该组的判定线列表，按ID升序排列
       */
      __publicField(this, "judgeLines");
      this.judgeLines = [];
    }
    /**
     * 向判定线组添加一条判定线，并且保证其内部的判定线ID是升序排列的。
     * @param judgeLine 要添加的判定线
     * @returns 
     */
    add(judgeLine) {
      const judgeLines = this.judgeLines;
      if (judgeLine.group) {
        judgeLine.group.remove(judgeLine);
      }
      judgeLine.group = this;
      for (let i = 0; i < judgeLines.length; i++) {
        if (judgeLines[i].id > judgeLine.id) {
          judgeLines.splice(i, 0, judgeLine);
          return;
        }
      }
      judgeLines.push(judgeLine);
    }
    /**
     * 从判定线组移除一条判定线
     * @param judgeLine 要移除的判定线
     */
    remove(judgeLine) {
      const judgeLines = this.judgeLines;
      const index = judgeLines.indexOf(judgeLine);
      if (index !== -1) {
        judgeLines.splice(index, 1);
      }
    }
    /**
     * 检查该判定线组是否为默认组
     * @returns 该判定线组是否为默认判定线组，默认的判断标准是：名称为 "Default"（大小写不敏感）
     */
    isDefault() {
      return this.name.toLowerCase() === "default";
    }
  };

  // node_modules/kipphi/operation/basic.ts
  var Operation = class {
    constructor() {
      __publicField(this, "ineffective");
      __publicField(this, "updatesEditor");
      // 用于判定线编辑区的重排，若操作完成时的布局为这个值就会重排
      __publicField(this, "reflows");
      /** 
       * 此操作对谱面总物量产生了多少影响，正增负减。
       * 
       * 如果操作自身无法评估，应返回NaN，导致全谱重新数清物量
       */
      __publicField(this, "comboDelta");
    }
    rewrite(op, chart) {
      return false;
    }
    toString() {
      return this.constructor.name;
    }
    static lazy(...args) {
      return new LazyOperation(this, ...args);
    }
  };
  var LazyOperation = class extends Operation {
    constructor(operationClass, ...args) {
      super();
      __publicField(this, "operationClass");
      __publicField(this, "args");
      __publicField(this, "operation", null);
      this.operationClass = operationClass;
      this.args = args;
    }
    do(chart) {
      this.operation = new this.operationClass(...this.args);
      this.operation.do(chart);
    }
    undo(chart) {
      this.operation.undo(chart);
    }
  };
  var UnionOperation = class extends Operation {
    constructor(matcher) {
      super();
      __publicField(this, "operation");
      this.operation = matcher();
      if (!this.operation) {
        this.ineffective = true;
      }
    }
    // 这样子写不够严密，如果要继承这个类，并且子操作需要谱面，就要重写这个方法的签名
    do(chart) {
      this.operation?.do(chart);
    }
    undo(chart) {
      this.operation?.undo(chart);
    }
  };
  var ComplexOperation = class extends Operation {
    constructor(...sub) {
      super();
      __publicField(this, "subOperations");
      __publicField(this, "length");
      this.subOperations = sub;
      this.length = sub.length;
      this.reflows = sub.reduce((prev, op) => prev | op.reflows, 0);
      this.updatesEditor = sub.some((op) => op.updatesEditor);
      this.comboDelta = sub.reduce((prev, op) => prev + op.comboDelta, 0);
    }
    // 这样子写不够严密，如果要继承这个类，并且子操作需要谱面，就要重写这个方法的签名
    do(chart) {
      const length = this.length;
      for (let i = 0; i < length; i++) {
        const op = this.subOperations[i];
        if (op.ineffective) {
          continue;
        }
        op.do(chart);
      }
    }
    undo(chart) {
      const length = this.length;
      for (let i = length - 1; i >= 0; i--) {
        const op = this.subOperations[i];
        if (op.ineffective) {
          continue;
        }
        op.undo(chart);
      }
    }
  };

  // node_modules/kipphi/operation/event.ts
  var EventNodePairRemoveOperation = class extends Operation {
    constructor(node, updatesFP = true) {
      super();
      __publicField(this, "updatesEditor", true);
      __publicField(this, "endNode");
      __publicField(this, "startNode");
      __publicField(this, "sequence");
      __publicField(this, "originalPrev");
      __publicField(this, "updatesFP", false);
      if (node.previous === null) {
        this.ineffective = true;
        return;
      }
      if (node.isFirstStart()) {
        this.ineffective = true;
        return;
      }
      if (node.isSpeed()) {
        updatesFP = updatesFP;
      }
      [this.endNode, this.startNode] = EventNode.getEndStart(node);
      this.sequence = this.startNode.parentSeq;
      this.originalPrev = node.previous.previous;
    }
    do(chart) {
      this.sequence.updateJump(...EventNode.removeNodePair(this.endNode, this.startNode));
      if (this.updatesFP) {
        this.sequence.updateFloorPositionAfter(this.originalPrev, chart.timeCalculator);
      }
      if (this.sequence.type === 6 /* bpm */) {
        chart.updateAllFloorPositions();
      }
    }
    undo(chart) {
      this.sequence.updateJump(...EventNode.insert(this.startNode, this.originalPrev));
      if (this.updatesFP) {
        this.sequence.updateFloorPositionAfter(this.originalPrev, chart.timeCalculator);
      }
      if (this.sequence.type === 6 /* bpm */) {
        chart.updateAllFloorPositions();
      }
    }
  };
  var EventNodePairInsertOperation = class extends Operation {
    /**
     * 
     * @param node 要插入的节点 the node to insert 
     * @param targetPrevious 要插在谁后面 The node to insert after, accessed through `EventNodeSequence.getNodeAt(TC.toBeats(node))`
     */
    constructor(node, targetPrevious, updatesFP = true) {
      super();
      __publicField(this, "updatesEditor", true);
      __publicField(this, "node");
      __publicField(this, "tarPrev");
      __publicField(this, "sequence");
      __publicField(this, "originalValue");
      __publicField(this, "value");
      __publicField(this, "updatesFP", false);
      this.node = node;
      this.tarPrev = targetPrevious;
      this.sequence = targetPrevious.parentSeq;
      if (TC2.eq(node.time, targetPrevious.time)) {
        throw err.SEQUENCE_NODE_TIME_OCCUPIED(node.time, this.sequence.id);
      }
      if (!this.sequence) {
        throw err.PARENT_SEQUENCE_NOT_FOUND(targetPrevious?.time);
      }
      this.updatesFP = updatesFP && targetPrevious.isSpeed();
    }
    do(chart) {
      const [endNode, startNode] = EventNode.insert(this.node, this.tarPrev);
      this.node.parentSeq.updateJump(endNode, startNode);
      if (this.updatesFP) {
        this.sequence.updateFloorPositionAfter(this.tarPrev, chart.timeCalculator);
      }
      if (this.node.parentSeq.type === 6 /* bpm */) {
        chart.updateAllFloorPositions();
      }
    }
    undo(chart) {
      this.sequence.updateJump(...EventNode.removeNodePair(...EventNode.getEndStart(this.node)));
      if (this.updatesFP) {
        this.sequence.updateFloorPositionAfter(this.tarPrev, chart.timeCalculator);
      }
      if (this.node.parentSeq.type === 6 /* bpm */) {
        chart.updateAllFloorPositions();
      }
    }
  };
  var EventNodePairAutoInsertOperation = class extends EventNodePairInsertOperation {
    constructor(node, parentSeq, updatesFP = true) {
      super(node, parentSeq.getNodeAt(TC2.toBeats(node.time)), updatesFP);
    }
  };
  var EventNodeValueChangeOperation = class extends Operation {
    constructor(node, val) {
      super();
      __publicField(this, "updatesEditor", true);
      __publicField(this, "node");
      __publicField(this, "value");
      __publicField(this, "originalValue");
      this.node = node;
      this.value = val;
      this.originalValue = node.value;
    }
    do(chart) {
      this.node.value = this.value;
      if (this.node.parentSeq.type === 4 /* speed */) {
        this.updateSpeedENS(chart);
      } else if (this.node.parentSeq.type === 6 /* bpm */) {
        chart.timeCalculator.bpmSequence.updateSecondJump();
        chart.updateAllFloorPositions();
      }
    }
    undo(chart) {
      this.node.value = this.originalValue;
      if (this.node.parentSeq.type === 4 /* speed */) {
        this.updateSpeedENS(chart);
      } else if (this.node.parentSeq.type === 6 /* bpm */) {
        chart.timeCalculator.bpmSequence.updateSecondJump();
        chart.updateAllFloorPositions();
      }
    }
    updateSpeedENS(chart) {
      this.node.parentSeq.updateFloorPositionAfter(
        EventNode.getStartEnd(this.node)[0],
        chart.timeCalculator
      );
    }
    rewrite(operation, chart) {
      if (operation.node === this.node) {
        this.value = operation.value;
        this.node.value = operation.value;
        if (this.node.parentSeq.type === 4 /* speed */) {
          this.updateSpeedENS(chart);
        } else if (this.node.parentSeq.type === 6 /* bpm */) {
          chart.timeCalculator.bpmSequence.updateSecondJump();
          chart.updateAllFloorPositions();
        }
        return true;
      }
      return false;
    }
  };
  var EventNodeTimeChangeOperation = class extends Operation {
    constructor(node, val) {
      super();
      __publicField(this, "updatesEditor", true);
      __publicField(this, "sequence");
      /**
       * 这里两个node不是面对面，而是背靠背
       * i. e. EndNode -> StartNode
       */
      __publicField(this, "startNode");
      __publicField(this, "endNode");
      __publicField(this, "value");
      __publicField(this, "originalValue");
      __publicField(this, "originalPrevious");
      __publicField(this, "newPrevious");
      if (node.previous.type === 0 /* HEAD */) {
        this.ineffective = true;
        return;
      }
      if (!TC2.gt(val, [0, 0, 1])) {
        this.ineffective = true;
        return;
      }
      [this.endNode, this.startNode] = EventNode.getEndStart(node);
      const seq2 = this.sequence = node.parentSeq;
      const mayBeThere = seq2.getNodeAt(TC2.toBeats(val));
      if (mayBeThere && TC2.eq(mayBeThere.time, val)) {
        this.ineffective = true;
        return;
      }
      this.originalPrevious = this.endNode.previous;
      this.newPrevious = mayBeThere === this.startNode ? this.startNode.previous.previous : mayBeThere;
      this.value = val;
      this.originalValue = node.time;
      console.log("\u64CD\u4F5C\uFF1A", this);
    }
    do(chart) {
      this.startNode.time = this.endNode.time = this.value;
      if (this.newPrevious !== this.originalPrevious) {
        this.sequence.updateJump(...EventNode.removeNodePair(this.endNode, this.startNode));
        EventNode.insert(this.startNode, this.newPrevious);
      }
      this.sequence.updateJump(EventNode.previousStartOfStart(this.endNode.previous), EventNode.nextStartOfStart(this.startNode));
      if (this.sequence.type === 6 /* bpm */) {
        chart.updateAllFloorPositions();
      }
    }
    undo(chart) {
      this.endNode.time = this.startNode.time = this.originalValue;
      if (this.newPrevious !== this.originalPrevious) {
        this.sequence.updateJump(...EventNode.removeNodePair(this.endNode, this.startNode));
        EventNode.insert(this.startNode, this.originalPrevious);
      }
      this.sequence.updateJump(this.endNode.previous, EventNode.nextStartOfStart(this.startNode));
      if (this.sequence.type === 6 /* bpm */) {
        chart.updateAllFloorPositions();
      }
    }
  };
  var EventNodeEvaluatorChangeOperation = class extends Operation {
    constructor(node, value) {
      super();
      this.node = node;
      this.value = value;
      __publicField(this, "updatesEditor", true);
      __publicField(this, "originalValue");
      this.originalValue = this.node.evaluator;
      const seq2 = node.parentSeq;
      if (seq2.type === 5 /* easing */ && value instanceof EasedEvaluator && value.easing instanceof TemplateEasing) {
        const circular = TemplateEasing.checkCircularReference(seq2, value.easing);
        if (circular) {
          throw err.TEMPLATE_EASING_CIRCULAR_REFERENCE(value.easing.name);
        }
      }
    }
    do() {
      this.node.evaluator = this.value;
    }
    undo() {
      this.node.evaluator = this.originalValue;
    }
  };
  var EventNodeSequenceRenameOperation = class extends Operation {
    constructor(sequence, newName) {
      super();
      this.sequence = sequence;
      this.newName = newName;
      __publicField(this, "updatesEditor", true);
      __publicField(this, "originalName");
      this.originalName = sequence.id;
      if (this.originalName === newName) {
        this.ineffective = true;
      }
    }
    do(chart) {
      chart.sequenceMap.set(this.newName, this.sequence);
      chart.sequenceMap.delete(this.originalName);
      this.sequence.id = this.newName;
    }
    undo(chart) {
      chart.sequenceMap.set(this.originalName, this.sequence);
      chart.sequenceMap.delete(this.newName);
      this.sequence.id = this.originalName;
    }
  };

  // node_modules/kipphi/operation/note.ts
  var NotePropChangeOperation = class extends Operation {
    constructor(note, field, value) {
      super();
      __publicField(this, "field");
      __publicField(this, "note");
      __publicField(this, "previousValue");
      __publicField(this, "value");
      __publicField(this, "updatesEditor", true);
      this.field = field;
      this.note = note;
      this.value = value;
      if (!checkType(value, notePropTypes[field])) {
        throw err.INVALID_NOTE_PROP_TYPE(field, value, notePropTypes[field]);
      }
      this.previousValue = note[field];
      if (value === note[field]) {
        this.ineffective = true;
      } else if (field === "isFake") {
        this.comboDelta = value ? -1 : 1;
      }
    }
    do() {
      this.note[this.field] = this.value;
    }
    undo() {
      this.note[this.field] = this.previousValue;
    }
    rewrite(operation) {
      if (operation.note === this.note && this.field === operation.field) {
        this.value = operation.value;
        this.note[this.field] = operation.value;
        return true;
      }
      return false;
    }
  };
  var NoteRemoveOperation = class extends Operation {
    constructor(note) {
      super();
      __publicField(this, "noteNode");
      __publicField(this, "note");
      __publicField(this, "isHold");
      this.note = note;
      this.isHold = note.type === 2 /* hold */;
      if (!note.parentNode) {
        this.ineffective = true;
      } else {
        this.noteNode = note.parentNode;
      }
      this.comboDelta = note.isFake ? 0 : -1;
    }
    do() {
      const { note, noteNode } = this;
      noteNode.remove(note);
      const needsUpdate = this.isHold && TC2.lt(noteNode.endTime, note.endTime);
      if (needsUpdate) {
        const endBeats = TC2.toBeats(note.endTime);
        const tailJump = noteNode.parentSeq.holdTailJump;
        const updateFrom = tailJump.header;
        const updateTo = tailJump.tailer;
        tailJump.updateRange(updateFrom, noteNode.next);
      }
    }
    undo() {
      const { note, noteNode } = this;
      const needsUpdate = this.isHold && TC2.lt(noteNode.endTime, note.endTime);
      if (needsUpdate) {
        const endBeats = TC2.toBeats(note.endTime);
        const tailJump = noteNode.parentSeq.holdTailJump;
        const updateFrom = tailJump.getNodeAt(endBeats).previous;
        noteNode.add(note);
        tailJump.updateRange(updateFrom, noteNode.next);
      } else {
        noteNode.add(note);
      }
    }
  };
  var NoteDeleteOperation = class extends NoteRemoveOperation {
    constructor() {
      super(...arguments);
      __publicField(this, "updatesEditor", true);
    }
  };
  var MultiNoteDeleteOperation = class extends ComplexOperation {
    constructor(notes) {
      if (notes instanceof Set) {
        notes = [...notes];
      }
      super(...notes.map((note) => new NoteDeleteOperation(note)));
      __publicField(this, "updatesEditor", true);
      if (notes.length === 0) {
        this.ineffective = true;
      }
    }
  };
  var NoteAddOperation = class extends Operation {
    constructor(note, node) {
      super();
      __publicField(this, "noteNode");
      __publicField(this, "note");
      __publicField(this, "isHold");
      __publicField(this, "updatesEditor", true);
      this.note = note;
      this.isHold = note.type === 2 /* hold */;
      if (this.isHold) {
        if (TC2.lt(note.endTime, note.startTime)) {
          throw err.HOLD_HAS_NO_DURATION();
        }
      }
      this.noteNode = node;
      this.comboDelta = note.isFake ? 0 : 1;
    }
    do() {
      const { note, noteNode } = this;
      const needsUpdate = this.isHold && TC2.lt(noteNode.endTime, note.endTime);
      if (needsUpdate) {
        const endBeats = TC2.toBeats(note.endTime);
        const tailJump = noteNode.parentSeq.holdTailJump;
        const updateFrom = tailJump.header;
        noteNode.add(note);
        tailJump.updateRange(updateFrom, noteNode.next);
      } else {
        noteNode.add(note);
      }
    }
    undo() {
      const { note, noteNode } = this;
      noteNode.remove(note);
      const needsUpdate = this.isHold && TC2.lt(noteNode.endTime, note.endTime);
      if (needsUpdate) {
        const endBeats = TC2.toBeats(note.endTime);
        const tailJump = noteNode.parentSeq.holdTailJump;
        const updateFrom = tailJump.getPreviousOf(noteNode, endBeats);
        tailJump.updateRange(updateFrom, noteNode.next);
      }
    }
  };
  var NoteTimeChangeOperation = class _NoteTimeChangeOperation extends ComplexOperation {
    constructor(note, noteNode) {
      super(
        new NoteRemoveOperation(note),
        new NotePropChangeOperation(note, "startTime", noteNode.startTime),
        new NoteAddOperation(note, noteNode),
        new UnionOperation(() => {
          if (note.type !== 2 /* hold */) {
            return new NotePropChangeOperation(note, "endTime", noteNode.startTime);
          }
        })
      );
      __publicField(this, "note");
      __publicField(this, "comboDelta", 0);
      this.updatesEditor = true;
      if (note.type === 2 /* hold */ && !TC2.gt(note.endTime, noteNode.startTime)) {
        this.ineffective = true;
      }
      this.note = note;
      if (note.parentNode === noteNode) {
        this.ineffective = true;
      }
    }
    // 真的是巨坑啊
    rewrite(operation) {
      if (operation.note === this.note) {
        this.subOperations[0] = new NoteRemoveOperation(this.note);
        if (!this.subOperations[0].ineffective) {
          this.subOperations[0].do();
        }
        this.subOperations[1].value = operation.subOperations[1].value;
        this.subOperations[1].do();
        this.subOperations[2].noteNode = operation.subOperations[2].noteNode;
        this.subOperations[2].do();
        if (this.subOperations[3].operation) {
          this.subOperations[3].operation.value = operation.subOperations[3].operation.value;
          this.subOperations[3].operation.do();
        } else {
          this.subOperations[3] = operation.subOperations[3];
          this.subOperations[3].do();
        }
        return true;
      }
      return false;
    }
    static byTime(note, startTime) {
      if (!note.parentNode) {
        throw new Error();
      }
      const node = note.parentNode.parentSeq.getNodeOf(startTime);
      return new _NoteTimeChangeOperation(note, node);
    }
  };
  var HoldEndTimeChangeOperation = class extends NotePropChangeOperation {
    constructor(note, value) {
      super(note, "endTime", value);
      if (!TC2.gt(value, note.startTime)) {
        this.ineffective = true;
      }
    }
    do() {
      super.do();
      const node = this.note.parentNode;
      node.sort(this.note);
      const tailJump = node.parentSeq.holdTailJump;
      tailJump.updateRange(tailJump.header, tailJump.tailer);
    }
    undo() {
      super.undo();
      const node = this.note.parentNode;
      node.sort(this.note);
      const tailJump = node.parentSeq.holdTailJump;
      tailJump.updateRange(tailJump.header, tailJump.tailer);
    }
    rewrite(operation) {
      if (operation.note === this.note && this.field === operation.field) {
        if (operation.value === this.value) {
          return true;
        }
        this.value = operation.value;
        this.note[this.field] = operation.value;
        const tailJump = this.note.parentNode.parentSeq.holdTailJump;
        tailJump.updateRange(tailJump.header, tailJump.tailer);
        return true;
      }
      return false;
    }
  };
  var NoteTypeChangeOperation = class extends ComplexOperation {
    constructor(note, value) {
      var __super = (...args) => {
        super(...args);
        __publicField(this, "note");
        __publicField(this, "value");
        return this;
      };
      const isHold = note.type === 2 /* hold */;
      const valueChange = new NotePropChangeOperation(note, "type", value);
      if (isHold !== (value === 2 /* hold */)) {
        const tree = note.parentNode.parentSeq.parentLine.getNNList(note.speed, note.yOffset, !isHold, true);
        const node = tree.getNodeOf(note.startTime);
        const removal = new NoteRemoveOperation(note);
        const insert = new NoteAddOperation(note, node);
        __super(valueChange, removal, insert);
      } else {
        __super(valueChange);
      }
      this.note = note;
      this.value = value;
      this.updatesEditor = true;
    }
  };
  var MultiNoteOffsetOperation = class extends Operation {
    constructor(nnList, notes, offset) {
      super();
      this.nnList = nnList;
      this.notes = notes;
      this.offset = offset;
    }
    do() {
      const offset = this.offset;
      const notes = this.notes;
      const len = notes.length;
      const nnList = this.nnList;
      for (let i = 0; i < len; i++) {
        const note = notes[i];
        const startTime = TC2.vadd(note.startTime, offset);
        note.startTime = startTime;
        note.endTime = TC2.vadd(note.endTime, offset);
        note.parentNode.remove(note);
        nnList.getNodeOf(startTime).add(note);
      }
      nnList.jump.updateRange(nnList.head, nnList.tail);
      if (nnList instanceof HNList) {
        nnList.holdTailJump.updateRange(nnList.head, nnList.tail);
      }
    }
    undo() {
      const offset = this.offset;
      const notes = this.notes;
      const len = notes.length;
      const nnList = this.nnList;
      for (let i = 0; i < len; i++) {
        const note = notes[i];
        const startTime = TC2.vsub(note.startTime, offset);
        note.startTime = startTime;
        note.endTime = TC2.vsub(note.endTime, offset);
        note.parentNode.remove(note);
        nnList.getNodeOf(startTime).add(note);
      }
      nnList.jump.updateRange(nnList.head, nnList.tail);
      if (nnList instanceof HNList) {
        nnList.holdTailJump.updateRange(nnList.head, nnList.tail);
      }
    }
    // 禁用，因为无效
    static lazy() {
    }
  };
  var NNListTimeRangeDeleteOperation = class extends ComplexOperation {
    constructor(nnList, timeRange, updatesJump = true) {
      const delNodes = nnList.getNodesFromOneAndRangeRight(nnList.getNodeOf(timeRange[0]), timeRange[1]);
      const delNotes = [];
      const dlen = delNodes.length;
      for (let i = 0; i < dlen; i++) {
        delNotes.push(...delNodes[i].notes);
      }
      const offsetNodes = nnList.getNodesAfterOne(delNodes[dlen - 1]);
      const offsetNotes = [];
      const olen = offsetNodes.length;
      for (let i = 0; i < olen; i++) {
        offsetNotes.push(...offsetNodes[i].notes);
      }
      super(new MultiNoteDeleteOperation(delNotes), new MultiNoteOffsetOperation(nnList, offsetNotes, TC2.vsub(timeRange[0], timeRange[1])));
      this.nnList = nnList;
      this.timeRange = timeRange;
      this.updatesJump = updatesJump;
    }
    do() {
      super.do();
      this.nnList.clearEmptyNodes(this.updatesJump);
    }
    undo() {
      super.undo();
      this.nnList.clearEmptyNodes(this.updatesJump);
    }
  };
  var NNListAddBlankOperation = class extends MultiNoteOffsetOperation {
    constructor(nnList, pos, length) {
      const nns = nnList.getNodesAfterOne(nnList.getNodeOf(pos));
      const notes = [];
      const len = nns.length;
      for (let i = 0; i < len; i++) {
        notes.push(...nns[i].notes);
      }
      super(nnList, notes, length);
      __publicField(this, "updatesEditor", true);
    }
  };

  // node_modules/kipphi/operation/line.ts
  var _JudgeLineInheritanceChangeOperation = class _JudgeLineInheritanceChangeOperation extends Operation {
    constructor(chart, judgeLine, value) {
      super();
      this.chart = chart;
      this.judgeLine = judgeLine;
      this.value = value;
      __publicField(this, "originalValue");
      __publicField(this, "updatesEditor", true);
      __publicField(this, "reflows", _JudgeLineInheritanceChangeOperation.REFLOWS);
      this.originalValue = judgeLine.father;
      if (this.originalValue === this.value) {
        this.ineffective = true;
      }
      if (JudgeLine.checkinterdependency(judgeLine, value)) {
        this.ineffective = true;
      }
    }
    do() {
      const line = this.judgeLine;
      line.father = this.value;
      if (this.originalValue) {
        this.originalValue.children.delete(line);
      } else {
        const index = this.chart.orphanLines.indexOf(line);
        if (index >= 0)
          this.chart.orphanLines.splice(index, 1);
      }
      if (this.value) {
        this.value.children.add(line);
      } else {
        this.chart.orphanLines.push(line);
      }
    }
    undo() {
      const line = this.judgeLine;
      line.father = this.originalValue;
      if (this.originalValue) {
        this.originalValue.children.add(line);
      } else {
        this.chart.orphanLines.push(line);
      }
      if (this.value) {
        this.value.children.delete(line);
      } else {
        const index = this.chart.orphanLines.indexOf(line);
        if (index >= 0)
          this.chart.orphanLines.splice(index, 1);
      }
    }
  };
  __publicField(_JudgeLineInheritanceChangeOperation, "REFLOWS", 2 /* tree */);
  var JudgeLineInheritanceChangeOperation = _JudgeLineInheritanceChangeOperation;
  var JudgeLineRenameOperation = class extends Operation {
    constructor(judgeLine, value) {
      super();
      this.judgeLine = judgeLine;
      this.value = value;
      __publicField(this, "updatesEditor", true);
      __publicField(this, "originalValue");
      this.originalValue = judgeLine.name;
    }
    do() {
      this.judgeLine.name = this.value;
    }
    undo() {
      this.judgeLine.name = this.originalValue;
    }
  };
  var JudgeLinePropChangeOperation = class extends Operation {
    constructor(judgeLine, field, value) {
      super();
      this.judgeLine = judgeLine;
      this.field = field;
      this.value = value;
      __publicField(this, "updatesEditor", true);
      __publicField(this, "originalValue");
      this.originalValue = judgeLine[field];
    }
    do() {
      this.judgeLine[this.field] = this.value;
    }
    undo() {
      this.judgeLine[this.field] = this.originalValue;
    }
  };
  var JudgeLineRegroupOperation = class extends Operation {
    constructor(judgeLine, value) {
      super();
      this.judgeLine = judgeLine;
      this.value = value;
      __publicField(this, "updatesEditor", true);
      __publicField(this, "reflows", 4 /* grouped */);
      __publicField(this, "originalValue");
      this.originalValue = judgeLine.group;
    }
    do() {
      this.judgeLine.group = this.value;
      this.value.add(this.judgeLine);
      this.originalValue.remove(this.judgeLine);
    }
    undo() {
      this.judgeLine.group = this.originalValue;
      this.originalValue.add(this.judgeLine);
      this.value.remove(this.judgeLine);
    }
  };
  var JudgeLineRemoveOperation = class extends Operation {
    constructor(chart, judgeLine) {
      super();
      this.chart = chart;
      this.judgeLine = judgeLine;
      __publicField(this, "originalGroup");
      if (!this.chart.judgeLines.includes(this.judgeLine)) {
        this.ineffective = true;
      }
      this.originalGroup = judgeLine.group;
    }
    do() {
      this.chart.judgeLines.splice(this.chart.judgeLines.indexOf(this.judgeLine), 1);
      if (this.chart.orphanLines.includes(this.judgeLine)) {
        this.chart.orphanLines.splice(this.chart.orphanLines.indexOf(this.judgeLine), 1);
      }
      this.originalGroup.remove(this.judgeLine);
    }
    undo() {
      this.chart.judgeLines.splice(this.judgeLine.id, 0, this.judgeLine);
      this.chart.orphanLines.push(this.judgeLine);
      this.originalGroup.add(this.judgeLine);
    }
  };
  var JudgeLineDeleteOperation = class extends ComplexOperation {
    constructor(chart, judgeLine) {
      super(new JudgeLineRemoveOperation(chart, judgeLine), ...chart.judgeLines.slice(judgeLine.id + 1).map((line) => JudgeLineIdChangeOperation.lazy(line)));
      this.chart = chart;
      this.judgeLine = judgeLine;
    }
  };
  var JudgeLineENSChangeOperation = class extends Operation {
    constructor(judgeLine, layerId, typeStr, value) {
      super();
      this.judgeLine = judgeLine;
      this.layerId = layerId;
      this.typeStr = typeStr;
      this.value = value;
      __publicField(this, "originalValue");
      this.originalValue = judgeLine.eventLayers[layerId][typeStr];
    }
    do() {
      this.judgeLine.eventLayers[this.layerId][this.typeStr] = this.value;
    }
    undo() {
      this.judgeLine.eventLayers[this.layerId][this.typeStr] = this.originalValue;
    }
  };
  var JudgeLineExtendENSChangeOperation = class extends Operation {
    constructor(judgeLine, typeStr, value) {
      super();
      this.judgeLine = judgeLine;
      this.typeStr = typeStr;
      this.value = value;
      __publicField(this, "originalValue");
      this.originalValue = judgeLine.extendedLayer[typeStr];
    }
    do() {
      this.judgeLine.extendedLayer[this.typeStr] = this.value;
    }
    undo() {
      this.judgeLine.extendedLayer[this.typeStr] = this.originalValue;
    }
  };
  var UIAttachOperation = class extends Operation {
    constructor(chart, judgeLine, ui) {
      super();
      this.chart = chart;
      this.judgeLine = judgeLine;
      this.ui = ui;
      __publicField(this, "updatesEditor", true);
    }
    do() {
      this.chart.attachUIToLine(this.ui, this.judgeLine);
    }
    undo() {
      this.chart.detachUI(this.ui);
    }
  };
  var UIDetachOperation = class extends Operation {
    constructor(chart, ui) {
      super();
      this.chart = chart;
      this.ui = ui;
      __publicField(this, "updatesEditor", true);
      __publicField(this, "judgeLine");
      if (chart[`${ui}Attach`]) {
        this.judgeLine = chart[`${ui}Attach`];
      } else {
        this.ineffective = true;
      }
    }
    do() {
      this.chart.detachUI(this.ui);
    }
    undo() {
      this.chart.attachUIToLine(this.ui, this.judgeLine);
    }
  };
  var JudgeLineDetachAllUIOperation = class extends Operation {
    constructor(chart, judgeLine) {
      super();
      this.chart = chart;
      this.judgeLine = judgeLine;
      __publicField(this, "updatesEditor", true);
      __publicField(this, "uinames");
      this.uinames = chart.queryJudgeLineUI(this.judgeLine);
    }
    do() {
      for (const ui of this.uinames) {
        this.chart.detachUI(ui);
      }
    }
    undo() {
      for (const ui of this.uinames) {
        this.chart.attachUIToLine(ui, this.judgeLine);
      }
    }
  };
  var JudgeLineIdChangeOperation = class extends ComplexOperation {
    /**
     * 
     * @param judgeLine 
     * @param renamesENS 是否对事件序列进行重命名
     */
    constructor(judgeLine, renamesENS = true) {
      var __super = (...args) => {
        super(...args);
        __publicField(this, "originalValue");
        __publicField(this, "value");
        __publicField(this, "judgeLine");
        return this;
      };
      const value = judgeLine.chart.judgeLines.indexOf(judgeLine);
      const extendedLayer = judgeLine.extendedLayer;
      const ineffective = value === judgeLine.id;
      if (renamesENS && !ineffective) {
        __super(
          ...judgeLine.eventLayers.flatMap((layer) => [layer.alpha, layer.moveX, layer.moveY, layer.rotate]).filter((seq2) => seq2 && seq2.id.match(/^#\d+\./)).map((seq2) => new EventNodeSequenceRenameOperation(
            seq2,
            `#${value}.${seq2.id.substring(seq2.id.indexOf(".") + 1)}`
          )),
          ...[
            extendedLayer.scaleX,
            extendedLayer.scaleY,
            extendedLayer.text,
            extendedLayer.color,
            judgeLine.speedSequence
          ].filter((seq2) => seq2 && seq2.id.match(/^#\d+\./)).map((seq2) => new EventNodeSequenceRenameOperation(
            seq2,
            `#${value}.${seq2.id.substring(seq2.id.indexOf(".") + 1)}`
          ))
        );
      } else {
        __super();
      }
      this.ineffective = ineffective;
      this.judgeLine = judgeLine;
      this.originalValue = judgeLine.id;
      this.value = value;
    }
    do(chart) {
      this.judgeLine.id = this.value;
      super.do(chart);
    }
    undo(chart) {
      this.judgeLine.id = this.originalValue;
      super.do(chart);
    }
  };

  // node_modules/kipphi/operation/chart.ts
  var ChartPropChangeOperation = class extends Operation {
    constructor(chart, field, value) {
      super();
      this.chart = chart;
      this.field = field;
      this.value = value;
      __publicField(this, "originalValue");
      this.originalValue = chart[field];
      if (field === "level" || field === "name") {
        this.updatesEditor = true;
      }
    }
    do() {
      this.chart[this.field] = this.value;
    }
    undo() {
      this.chart[this.field] = this.originalValue;
    }
  };

  // node_modules/kipphi/operation/easy.ts
  var userTimeToTuple = (time) => {
    if (typeof time === "string") {
      const match = time.match(/^(\d+):(\d+)\/(\d+)$/);
      if (!match) {
        throw new Error(`Invalid time format: ${time}`);
      }
      return userTimeToTuple(match.slice(1, 4).map((s) => parseInt(s)));
    } else if (typeof time === "number") {
      const integer = Math.floor(time);
      return TC2.validateIp([integer, ...numberToRatio(time - integer)]);
    } else {
      time = [...time];
      TC2.validateIp(time);
      return time;
    }
  };
  var config = {
    useRpeEasingId: true
  };
  var uEvaluatorToEvaluator = (uev, valueType, chart, interpreteAs) => {
    if (typeof uev === "number") {
      const easing = config.useRpeEasingId ? rpeEasingArray[uev] : easingArray[uev];
      if (!easing) {
        throw new Error(`Invalid easing id: ${uev}`);
      }
      return EasedEvaluator.getEvaluatorFromEasing(valueType, easing, interpreteAs);
    } else if (typeof uev === "string") {
      const easing = chart.templateEasingLib.get(uev);
      if (!easing) {
        throw new Error(`easing not found: ${uev}`);
      }
      return EasedEvaluator.getEvaluatorFromEasing(valueType, easing, interpreteAs);
    } else if (uev instanceof Easing) {
      return EasedEvaluator.getEvaluatorFromEasing(valueType, uev, interpreteAs);
    } else if (uev instanceof Evaluator) {
      return uev;
    } else {
      throw new Error(`Invalid evaluator: ${uev}`);
    }
  };
  var _Operable = class _Operable {
    constructor(target, buffer, chart, skipCache = false) {
      this.target = target;
      this.buffer = buffer;
      this.chart = chart;
      if (!skipCache) {
        const cached = _Operable.cache.get(target);
        if (cached !== void 0) {
          return cached;
        }
        _Operable.cache.set(target, this);
      }
    }
  };
  __publicField(_Operable, "cache", /* @__PURE__ */ new WeakMap());
  var Operable = _Operable;
  var OperableNote = class extends Operable {
    constructor(target, buffer, chart) {
      const wasCached = Operable.cache.has(target);
      super(target, buffer, chart);
      // @ts-expect-error 后面会赋值
      __publicField(this, "_fields", {});
      if (wasCached) return this;
      if (target.parentNode === null) {
        throw new Error("Note has no parent node");
      }
      this._fields.startTime = target.startTime;
      this._fields.endTime = target.endTime;
      this._fields.type = target.type;
    }
    get startTime() {
      return this._fields.startTime;
    }
    set startTime(userTime) {
      const timeT = userTimeToTuple(userTime);
      const beats = TC2.toBeats(timeT);
      if (beats < 0) {
        throw new Error("");
      }
      const nnList = this.target.parentNode.parentSeq;
      if (beats > nnList.effectiveBeats) {
        throw new Error("");
      }
      this._fields.startTime = timeT;
      const node = nnList.getNodeOf(timeT);
      this.buffer.push(NoteTimeChangeOperation.lazy(this.target, node));
    }
    get endTime() {
      return this._fields.endTime;
    }
    set endTime(userTime) {
      if (this._fields.type !== 2 /* hold */) {
        throw new Error("Note is not a hold note");
      }
      const timeT = userTimeToTuple(userTime);
      if (!TC2.gt(timeT, this._fields.startTime)) {
        throw new Error("");
      }
      this._fields.endTime = timeT;
      this.buffer.push(HoldEndTimeChangeOperation.lazy(this.target, timeT));
    }
    get type() {
      return this._fields.type;
    }
    set type(type) {
      if (this._fields.type === type) {
        return;
      }
      this._fields.type = type;
      this.buffer.push(NoteTypeChangeOperation.lazy(this.target, type));
    }
    del() {
      this.buffer.push(NoteDeleteOperation.lazy(this.target));
    }
  };
  for (const propName of ["above", "alpha", "positionX", "judgeSize", "isFake", "size", "tint", "tintHitEffects", "visibleBeats"]) {
    Object.defineProperty(OperableNote.prototype, propName, {
      get() {
        return this._fields[propName] ?? this.target[propName];
      },
      set(value) {
        if (this._fields[propName] === value) {
          return;
        }
        if (!checkType(value, notePropTypes[propName])) {
          throw new Error(`Invalid value for ${propName}: ${value}. Expecting ${notePropTypes[propName]}`);
        }
        this._fields[propName] = value;
        this.buffer.push(NotePropChangeOperation.lazy(this.target, propName, value));
      }
    });
  }
  var OperableNoteNode = class extends Operable {
    constructor(target, buffer, chart) {
      super(target, buffer, chart);
    }
    get notes() {
      return this.target.notes.map((note) => new OperableNote(note, this.buffer, this.chart));
    }
    get startTime() {
      return this.target.startTime;
    }
    get endTime() {
      return this.target.endTime;
    }
    get isHold() {
      return this.target.isHold;
    }
    get parentSeq() {
      return this.target.parentSeq;
    }
    add(note) {
      if (!this.target.accepts(note)) {
        throw new Error("NoteNode does not accept this note");
      }
      this.buffer.push(NoteAddOperation.lazy(note, this.target));
    }
  };
  var OperableEventNode = class _OperableEventNode extends Operable {
    constructor(target, buffer, chart) {
      super(target, buffer, chart);
      __publicField(this, "_time");
      __publicField(this, "_value");
      __publicField(this, "_evaluator");
    }
    get isStart() {
      return this.target instanceof EventStartNode;
    }
    get isEnd() {
      return this.target instanceof EventEndNode;
    }
    /** 返回同一个事件内的开始节点。如果此事件是开始节点，返回自己，否则返回面对面的开始节点 */
    get start() {
      return this.isStart ? this : this.previous;
    }
    /**
     * 获取同一个事件内的结束节点。如果此事件是结束节点，返回自己，否则返回面对面的结束节点。
     * 
     * 注意如果是final节点，会返回TAIL。
     */
    get end() {
      return this.isEnd ? this : this.next;
    }
    get isFinal() {
      return this.isStart && this.target.next.type === 1 /* TAIL */;
    }
    get time() {
      return this._time ?? this.target.time;
    }
    set time(userTime) {
      const timeT = userTimeToTuple(userTime);
      this._time = timeT;
      this.buffer.push(EventNodeTimeChangeOperation.lazy(this.target, timeT));
    }
    get value() {
      return this._value ?? this.target.value;
    }
    set value(userValue) {
      this._value = userValue;
      this.buffer.push(EventNodeValueChangeOperation.lazy(this.target, userValue));
    }
    get evaluator() {
      return this._evaluator ?? this.target.evaluator;
    }
    set evaluator(evaluator) {
      const parent = this.target.parentSeq;
      const e = uEvaluatorToEvaluator(
        evaluator,
        parent.type === 9 /* text */ ? 2 /* text */ : parent.type === 10 /* color */ ? 1 /* color */ : 0 /* numeric */,
        this.chart,
        0 /* str */
      );
      this._evaluator = e;
      this.buffer.push(EventNodeEvaluatorChangeOperation.lazy(this.target, e));
    }
    get previous() {
      const prev = this.target.previous;
      return prev.type === 0 /* HEAD */ ? prev : new _OperableEventNode(prev, this.buffer, this.chart);
    }
    get next() {
      const next = this.target.next;
      return next.type === 1 /* TAIL */ ? next : new _OperableEventNode(next, this.buffer, this.chart);
    }
    get parentSeq() {
      return new OperableEventNodeSequenceSlice(this.target.parentSeq, this.buffer, this.chart);
    }
    del() {
      this.buffer.push(EventNodePairRemoveOperation.lazy(this.start.target, true));
    }
  };
  var OperableEventNodeSequenceSlice = class _OperableEventNodeSequenceSlice extends Operable {
    constructor(target, buffer, chart, start, end) {
      super(target, buffer, chart, true);
      this.start = start;
      this.end = end;
    }
    *[Symbol.iterator]() {
      let node;
      if (this.start) {
        node = this.target.getNodeAt(this.start);
        if (node.next.type === 1 /* TAIL */) {
          return;
        }
        node = node.next.next;
      } else {
        node = this.target.head.next;
      }
      while (true) {
        const end = node.next;
        yield new OperableEventNode(node, this.buffer, this.chart);
        if (end.type === 1 /* TAIL */ || this.end && TC2.toBeats(end.time) >= this.end) {
          break;
        }
        node = end.next;
      }
    }
    get type() {
      return this.target.type;
    }
    getNodeAtBeats(time) {
      const timeT = userTimeToTuple(time);
      return new OperableEventNode(this.target.getNodeAt(TC2.toBeats(timeT)), this.buffer, this.chart);
    }
    slice(start, end) {
      return new _OperableEventNodeSequenceSlice(this.target, this.buffer, this.chart, start, end);
    }
    /**
     * 该方法不返回添加的节点对。
     * 
     * This method does not return the added node pair.
     * @param param0 
     * @returns 
     */
    newPair({ time, end, start, evaluator, interpreteAs }) {
      const timeT = userTimeToTuple(time);
      const endNode = new EventEndNode(timeT, end);
      const startNode = new EventStartNode(timeT, start);
      const valueType = this.type === 10 /* color */ ? 1 /* color */ : this.type === 9 /* text */ ? 2 /* text */ : 0 /* numeric */;
      startNode.evaluator = uEvaluatorToEvaluator(evaluator, valueType, this.chart, interpreteAs ?? 0 /* str */);
      EventNode.connect(startNode, endNode);
      this.buffer.push(EventNodePairAutoInsertOperation.lazy(startNode, this.target));
      return this;
    }
  };
  var OperableJudgeLine = class _OperableJudgeLine extends Operable {
    constructor(target, buffer, chart) {
      super(target, buffer, chart);
    }
    get name() {
      return this.target.name;
    }
    set name(value) {
      if (this.target.name === value) return;
      if (typeof name !== "string") {
        throw new Error("name must be a string.");
      }
      this.buffer.push(JudgeLineRenameOperation.lazy(this.target, value));
    }
    get id() {
      return this.target.id;
    }
    get father() {
      return this.target.father ? new _OperableJudgeLine(this.target.father, this.buffer, this.chart) : null;
    }
    set father(value) {
      const line = value instanceof _OperableJudgeLine ? value.target : value;
      this.buffer.push(JudgeLineInheritanceChangeOperation.lazy(this.chart, this.target, line));
    }
    get children() {
      return new Set([...this.target.children].map((child) => new _OperableJudgeLine(child, this.buffer, this.chart)));
    }
    get group() {
      return this.target.group;
    }
    set group(value) {
      if (this.target.group === value) return;
      this.buffer.push(JudgeLineRegroupOperation.lazy(this.target, value));
    }
    get nnLists() {
      return new Map([...this.target.nnLists].map(([k, v]) => [k, new OperableNNListSlice(v, this.buffer, this.chart)]));
    }
    get hnLists() {
      return new Map([...this.target.hnLists].map(([k, v]) => [k, new OperableNNListSlice(v, this.buffer, this.chart)]));
    }
    *notes(start, end) {
      for (const note of this.target.notes(start, end)) {
        yield new OperableNote(note, this.buffer, this.chart);
      }
    }
    getNNList(speed, yOffset, isHold) {
      const list = this.target.getNNList(speed, yOffset, isHold, true);
      return new OperableNNListSlice(list, this.buffer, this.chart);
    }
    get eventLayers() {
      return this.target.eventLayers.map((layer) => {
        const result = {};
        for (const key in layer) {
          const seq2 = layer[key];
          if (seq2) {
            result[key] = new OperableEventNodeSequenceSlice(seq2, this.buffer, this.chart);
          }
        }
        return result;
      });
    }
    get extendedLayer() {
      const result = {};
      const ext = this.target.extendedLayer;
      for (const key in ext) {
        const seq2 = ext[key];
        if (seq2) {
          result[key] = new OperableEventNodeSequenceSlice(seq2, this.buffer, this.chart);
        }
      }
      return result;
    }
    get speedSequence() {
      return this.target.speedSequence ? new OperableEventNodeSequenceSlice(this.target.speedSequence, this.buffer, this.chart) : void 0;
    }
    setENS(layerId, typeStr, value) {
      this.buffer.push(JudgeLineENSChangeOperation.lazy(this.target, layerId, typeStr, value));
    }
    setExtendedENS(typeStr, value) {
      this.buffer.push(JudgeLineExtendENSChangeOperation.lazy(this.target, typeStr, value));
    }
    attachUI(ui) {
      if (!UI_NAMES.includes(ui)) {
        throw new Error(`Invalid UI name: ${ui}. Must be one of: ${UI_NAMES.join(", ")}`);
      }
      this.buffer.push(UIAttachOperation.lazy(this.chart, this.target, ui));
    }
    detachUI(ui) {
      if (!UI_NAMES.includes(ui)) {
        throw new Error(`Invalid UI name: ${ui}. Must be one of: ${UI_NAMES.join(", ")}`);
      }
      this.buffer.push(UIDetachOperation.lazy(this.chart, ui));
    }
    detachAllUI() {
      this.buffer.push(JudgeLineDetachAllUIOperation.lazy(this.chart, this.target));
    }
    del() {
      this.buffer.push(JudgeLineDeleteOperation.lazy(this.chart, this.target));
    }
    /** 新增一个音符。 */
    newNote(params) {
      const startTime = userTimeToTuple(params.startTime);
      const endTime = params.endTime && userTimeToTuple(params.endTime);
      if (params.type === 2 /* hold */ && !params.endTime) {
        throw new Error("Hold notes must have an endTime");
      } else if (params.type !== 2 /* hold */ && endTime && TC2.ne(endTime, startTime)) {
        throw new Error("Non-hold notes must have the same startTime and endTime");
      }
      const data = {
        type: params.type,
        startTime,
        endTime: endTime || startTime,
        positionX: params.positionX,
        size: params.size ?? 1,
        judgeSize: params.judgeSize ?? 1,
        speed: params.speed ?? 1,
        alpha: params.alpha ?? 1,
        isFake: params.isFake ?? 0,
        above: params.above ?? 1,
        visibleTime: params.visibleTime ?? 99999,
        absoluteYOffset: params.absoluteYOffset ?? 0,
        yOffset: params.yOffset,
        tintHitEffects: params.tintHitEffects ?? null,
        tint: params.tint ?? null,
        // zIndex: params.zIndex ?? null,
        // zIndexHitEffects: params.zIndexHitEffects ?? null,
        visibleBeats: params.visibleBeats ?? 0
      };
      const note = new Note(data);
      note.computeVisibleBeats(this.chart.timeCalculator);
      this.buffer.push(
        NoteAddOperation.lazy(
          note,
          this.target.getNNList(
            note.speed,
            note.yOffset,
            note.type === 2 /* hold */,
            true
          ).getNodeOf(note.startTime)
        )
      );
      return this;
    }
  };
  var judgeLinePropTypes = {
    texture: "string",
    cover: "boolean",
    zOrder: "number",
    anchor: ["number", "number"],
    rotatesWithFather: "boolean"
  };
  var jlProps = ["texture", "cover", "zOrder", "anchor", "rotatesWithFather"];
  for (const prop of jlProps) {
    Object.defineProperty(OperableJudgeLine.prototype, prop, {
      get() {
        return this.target[prop];
      },
      set(value) {
        if (this.target[prop] === value) return;
        if (!checkType(value, judgeLinePropTypes[prop])) {
          throw new Error(`Invalid value for ${prop}: ${value}. Expecting ${judgeLinePropTypes[prop]}`);
        }
        this.buffer.push(JudgeLinePropChangeOperation.lazy(this.target, prop, value));
      },
      configurable: true,
      enumerable: true
    });
  }
  var OperableNNListSlice = class _OperableNNListSlice extends Operable {
    constructor(target, buffer, chart, start, end) {
      super(target, buffer, chart, true);
      this.start = start;
      this.end = end;
    }
    get speed() {
      return this.target.speed;
    }
    get medianYOffset() {
      return this.target.medianYOffset;
    }
    get id() {
      return this.target.id;
    }
    get effectiveBeats() {
      return this.target.effectiveBeats;
    }
    get parentLine() {
      return new OperableJudgeLine(this.target.parentLine, this.buffer, this.chart);
    }
    /** Iterate over NoteNodes in this slice as OperableNoteNodes */
    *[Symbol.iterator]() {
      let node;
      if (this.start !== void 0) {
        const nnOrTail = this.target.getNodeAt(this.start);
        if (nnOrTail.type === 1 /* TAIL */) return;
        node = nnOrTail;
      } else {
        node = this.target.head.next;
      }
      while (node.type !== 1 /* TAIL */) {
        yield new OperableNoteNode(node, this.buffer, this.chart);
        if (this.end !== void 0 && TC2.toBeats(node.startTime) >= this.end) {
          break;
        }
        node = node.next;
      }
    }
    /** Get the NoteNode at a given time */
    getNodeOf(time) {
      const timeT = userTimeToTuple(time);
      return new OperableNoteNode(this.target.getNodeOf(timeT), this.buffer, this.chart);
    }
    /** Create a sub-slice of this NNList */
    slice(start, end) {
      return new _OperableNNListSlice(this.target, this.buffer, this.chart, start, end);
    }
    /** Delete notes in a time range */
    deleteTimeRange(start, end, updatesJump = true) {
      const startT = userTimeToTuple(start);
      const endT = userTimeToTuple(end);
      this.buffer.push(NNListTimeRangeDeleteOperation.lazy(this.target, [startT, endT], updatesJump));
    }
    /** Insert a blank time range, shifting notes after pos */
    insertBlank(pos, length) {
      const posT = userTimeToTuple(pos);
      const lengthT = userTimeToTuple(length);
      this.buffer.push(new NNListAddBlankOperation(this.target, posT, lengthT));
    }
  };
  var OperableChart = class extends Operable {
    constructor(target, buffer, chart) {
      super(target, buffer, chart);
    }
    get judgeLines() {
      return this.target.judgeLines.map((line) => new OperableJudgeLine(line, this.buffer, this.chart));
    }
    get orphanLines() {
      return this.target.orphanLines.map((line) => new OperableJudgeLine(line, this.buffer, this.chart));
    }
    getJudgeLineById(id) {
      const line = this.target.judgeLines[id];
      return line ? new OperableJudgeLine(line, this.buffer, this.chart) : void 0;
    }
  };
  var chartPropTypes = {
    name: "string",
    level: "string",
    composer: "string",
    illustrator: "string",
    charter: "string",
    offset: "number"
  };
  var UI_NAMES = ["combo", "combonumber", "score", "pause", "bar", "name", "level"];
  var chartProps = ["name", "level", "composer", "illustrator", "charter", "offset"];
  for (const prop of chartProps) {
    Object.defineProperty(OperableChart.prototype, prop, {
      get() {
        return this.target[prop];
      },
      set(value) {
        if (this.target[prop] === value) return;
        if (!checkType(value, chartPropTypes[prop])) {
          throw new Error(`Invalid value for ${prop}: ${value}. Expecting ${chartPropTypes[prop]}`);
        }
        this.buffer.push(ChartPropChangeOperation.lazy(this.target, prop, value));
      },
      configurable: true,
      enumerable: true
    });
  }

  // node_modules/kipphi-player/tinter.ts
  var Tinter = class {
    constructor(id) {
      this.id = id;
      __publicField(this, "svg");
      __publicField(this, "matrix");
      const svg = this.svg = document.createElementNS("http://www.w3.org/2000/svg", "svg");
      svg.innerHTML = `
            <defs>
                <filter id="multiply-filter-${id}">
                    <feColorMatrix type="matrix" values="
                    1 0 0 0 0
                    0 1 0 0 0
                    0 0 1 0 0
                    0 0 0 1 0
                    " id="colorMatrix-${id}"
                    color-interpolation-filters="sRGB">
                    </feColorMatrix>
                </filter>
            </defs>
        `;
      this.matrix = svg.querySelector(`#colorMatrix-${id}`);
      document.body.appendChild(svg);
      svg.style.display = "none";
    }
    setTint(ctx, color) {
      this.matrix.setAttribute("values", `
${color[0] / 255} 0 0 0 0
0 ${color[1] / 255} 0 0 0
0 0 ${color[2] / 255} 0 0
0 0 0 1 0
        `);
      ctx.filter = `url("#multiply-filter-${this.id}")`;
    }
    destroy() {
      this.svg.remove();
    }
  };

  // node_modules/kipphi-player/player.ts
  var HOLD_HE_SPEED = 2;
  var HOLD_HE_INTERVAL = 1 / HOLD_HE_SPEED;
  var ENABLE_PLAYER = true;
  var DRAWS_NOTES = true;
  var LINE_WIDTH = 6.75;
  var RENDER_SCOPE = 1e3;
  var COMBO_TEXT = "COMBO";
  var CURVE_NODE_PATH = new Path2D();
  CURVE_NODE_PATH.moveTo(-5, -5);
  CURVE_NODE_PATH.lineTo(-5, 5);
  CURVE_NODE_PATH.lineTo(5, 5);
  CURVE_NODE_PATH.lineTo(5, -5);
  CURVE_NODE_PATH.lineTo(0, -14);
  CURVE_NODE_PATH.closePath();
  var STANDARD_WIDTH = 1350;
  var STANDARD_HEIGHT = 900;
  var BASE_LINE_LENGTH = 4050;
  var getVector = (theta) => [[Math.cos(theta), Math.sin(theta)], [-Math.sin(theta), Math.cos(theta)]];
  var __IS_BROWSER = true;
  var HOLD_LAYER = 3;
  var DRAG_LAYER = 4;
  var TAP_LAYER = 5;
  var FLICK_LAYER = 6;
  var HIT_EFFECT_LAYER = 7;
  var NOTE_TYPE_LAYER_MAP = [null, TAP_LAYER, HOLD_LAYER, FLICK_LAYER, DRAG_LAYER];
  var Player = class extends EventTarget {
    constructor(canvas, audioProcessor, audio, background, respack) {
      super();
      this.respack = respack;
      __publicField(this, "canvas");
      __publicField(this, "context");
      __publicField(this, "tinter", new Tinter("line"));
      __publicField(this, "chart");
      // #default
      __publicField(this, "audio");
      // #enddefault
      __publicField(this, "audioProcessor");
      __publicField(this, "playing");
      __publicField(this, "background");
      __publicField(this, "blurredBackground");
      __publicField(this, "noteSize");
      __publicField(this, "noteHeight");
      __publicField(this, "hitEffectSize");
      // soundQueue: SoundEntity[];
      __publicField(this, "lastBeats");
      __publicField(this, "lastRenderingBeats");
      __publicField(this, "greenLine", 0);
      __publicField(this, "currentCombo", 0);
      __publicField(this, "lastUncountedNNN", null);
      __publicField(this, "lastUncountedTailNNN", null);
      __publicField(this, "lastCountedBeats", 0);
      // #default
      __publicField(this, "lastRenderingRealTime", 0);
      __publicField(this, "renderedFrames", 0);
      __publicField(this, "lastMeasuredFPSStr", "N/A (N/A, longest N/A)");
      __publicField(this, "collectedFrameTime", 0);
      __publicField(this, "longestFrameTime", 0);
      __publicField(this, "renderedTextures", 0);
      // #enddefault
      __publicField(this, "showsInfo", true);
      __publicField(this, "showsLineID", false);
      __publicField(this, "showsRenderingBaseline", false);
      __publicField(this, "showsLineCurve", false);
      __publicField(this, "curveFPS", 15);
      __publicField(this, "curveMinDuration", 4);
      /** In Seconds */
      __publicField(this, "baseOffset", -0.017);
      /**
       * 为渲染部分采用不同的偏移值（比如蓝牙耳机延迟高，容易音画不同步）
       */
      __publicField(this, "renderingOffset", 0);
      /**
       * 若设为真，则打击特效产生后会留在原地，而不是跟着判定线移动。
       * 
       * 这是本家标准行为，但是如果追求性能，可以设为false。
       * 
       * 在浏览器端，这个值默认就是false。
       */
      __publicField(this, "hitEffectNoFollows", !__IS_BROWSER);
      __publicField(this, "heightRatio");
      __publicField(this, "textureMapping", /* @__PURE__ */ new Map());
      __publicField(this, "rootMatrix");
      __publicField(this, "baseMatrix");
      __publicField(this, "ratio");
      // 不使用无法寻路SVG滤镜的OffscreenCanvas
      __publicField(this, "layers", new Array(8));
      __publicField(this, "height");
      __publicField(this, "_blurringRadius", 50);
      __publicField(this, "_cameraRatio", 1);
      __publicField(this, "map");
      __publicField(this, "lastUnplayedNNNode");
      this.canvas = canvas;
      this.context = canvas.getContext("2d");
      this.audioProcessor = audioProcessor;
      const newLayer = () => {
        const cvs = document.createElement("canvas");
        cvs.width = canvas.width;
        cvs.height = canvas.height;
        return [cvs, cvs.getContext("2d")];
      };
      this.layers[3] = newLayer();
      this.layers[4] = newLayer();
      this.layers[5] = newLayer();
      this.layers[6] = newLayer();
      this.layers[7] = newLayer();
      this.background = background;
      this.blurringRadius = 50;
      this.useNewAspect();
      this.playing = false;
      this.noteSize = NOTE_WIDTH;
      this.noteHeight = NOTE_HEIGHT;
      this.hitEffectSize = this.noteSize * 1.3;
      this.audio = audio;
      this.audio.addEventListener("ended", () => {
        this.playing = false;
      });
    }
    useNewAspect() {
      const canvas = this.canvas;
      const height = this.height = canvas.height / canvas.width * STANDARD_WIDTH;
      this.heightRatio = height === STANDARD_HEIGHT ? 1 : height / STANDARD_HEIGHT;
      const ratio = this.ratio = canvas.width / STANDARD_WIDTH;
      this.rootMatrix = this.baseMatrix = identity.scale(ratio, ratio);
      this.cameraRatio = this._cameraRatio;
      for (const layer of this.layers) {
        if (!layer) continue;
        layer[0].height = canvas.height;
        layer[0].width = canvas.width;
      }
    }
    addEventListener(type, listener, options) {
      super.addEventListener(type, listener, options);
    }
    /* #node {
    
        audioCurrentTime: number = 0;
        playbackRate: number = 1;
    } */
    get time() {
      return (this.audio.currentTime || 0) - this.chart.offset / 1e3 + this.baseOffset;
    }
    get beats() {
      return this.chart.timeCalculator.secondsToBeats(this.time);
    }
    set renderingBeats(value) {
      const renderingTime = this.chart.timeCalculator.toSeconds(value);
      const time = renderingTime - this.renderingOffset * this.audio.playbackRate;
      this.audio.currentTime = time + this.chart.offset / 1e3 - this.baseOffset;
    }
    get renderingBeats() {
      return this.chart.timeCalculator.secondsToBeats(this.renderingTime);
    }
    get renderingTime() {
      return this.time + this.renderingOffset * this.audio.playbackRate;
    }
    get blurringRadius() {
      return this._blurringRadius;
    }
    set blurringRadius(radius) {
      this._blurringRadius = radius;
      const { canvas, background } = this;
      const bgCanvas = new OffscreenCanvas(canvas.width, canvas.height);
      const bgContext = bgCanvas.getContext("2d");
      bgContext.filter = `blur(${radius}px)`;
      bgContext.drawImage(background, 0, 0, canvas.width, canvas.height);
      this.blurredBackground = bgCanvas;
      createImageBitmap(bgCanvas).then((img) => {
        this.blurredBackground = img;
      });
    }
    set cameraRatio(ratio) {
      this._cameraRatio = ratio;
      const hw = STANDARD_WIDTH / 2;
      const hh = this.height / 2;
      this.baseMatrix = identity.scale(this.ratio, this.ratio).translate(hw * (1 - ratio), hh * (1 - ratio)).scale(ratio, ratio);
    }
    get cameraRatio() {
      return this._cameraRatio;
    }
    /**
     * 计算当前combo。
     * 
     * 这是少有的一个非无状态的方法。
     * @param renderingBeats 
     */
    computeCombo(renderingBeats) {
      const { chart } = this;
      const beats = renderingBeats;
      let lastUncountedNNN = this.lastUncountedNNN || chart.nnnList.head.next;
      let lastUncountedTailNNN = this.lastUncountedTailNNN || chart.nnnList.head.next;
      let lastCountedBeats = this.lastCountedBeats || 0;
      let combo = this.currentCombo;
      if (!this.playing || this.time <= 1) {
        combo = 0;
        lastUncountedNNN = chart.nnnList.head.next;
        lastUncountedTailNNN = chart.nnnList.head.next;
        lastCountedBeats = 0;
      }
      const countUntil = chart.nnnList.getNodeAt(beats);
      if (!TC2.lt(countUntil.startTime, lastUncountedNNN.startTime)) {
        for (let node = lastUncountedNNN; node.type !== 1 /* TAIL */ && node !== countUntil; node = node.next) {
          const nns = node.noteNodes;
          const nnsLength = nns.length;
          for (let i = 0; i < nnsLength; i++) {
            const nn = nns[i];
            combo += nn.notes.reduce((num, note) => num + (note.isFake ? 0 : 1), 0);
          }
        }
        this.lastUncountedNNN = countUntil;
      }
      const countHoldTailUntil = chart.nnnList.getNodeAt(beats);
      if (!TC2.lt(countHoldTailUntil.startTime, lastUncountedNNN.startTime)) {
        let uncounted = null;
        for (let node = lastUncountedTailNNN; node.type !== 1 /* TAIL */ && node !== countHoldTailUntil; node = node.next) {
          const hns = node.holdNodes;
          const len = hns.length;
          for (let i = 0; i < len; i++) {
            const hn = hns[i];
            const notes = hn.notes;
            const l = notes.length;
            let j = 0;
            for (; j < l; j++) {
              const note = notes[j];
              if (TC2.toBeats(note.endTime) > beats) {
                if (!uncounted) {
                  uncounted = node;
                }
              } else {
                break;
              }
            }
            for (; j < l; j++) {
              const note = notes[j];
              if (note.isFake || TC2.toBeats(note.endTime) < lastCountedBeats) {
                continue;
              }
              combo++;
            }
          }
        }
        this.lastUncountedTailNNN = uncounted || countHoldTailUntil;
        this.lastCountedBeats = beats;
      }
      this.currentCombo = combo;
    }
    render() {
      if (!ENABLE_PLAYER) {
        return;
      }
      this.map = /* @__PURE__ */ new Map();
      const start = performance.now();
      this.renderedTextures = 0;
      const context = this.context;
      const height = this.height;
      const hh = height / 2;
      context.setTransform(this.baseMatrix);
      context.transform(1, 0, 0, 1, STANDARD_WIDTH / 2, hh);
      context.save();
      for (const layer of this.layers) {
        if (!layer) continue;
        const ctx = layer[1];
        ctx.setTransform(this.rootMatrix);
        ctx.clearRect(0, 0, STANDARD_WIDTH, height);
      }
      context.clearRect(-STANDARD_WIDTH, -height, STANDARD_WIDTH * 2, height * 2);
      context.drawImage(this.blurredBackground, -STANDARD_WIDTH / 2, -hh, STANDARD_WIDTH, height);
      context.fillStyle = "#0008";
      context.fillRect(-27e3, -18e3, 54e3, 36e3);
      context.strokeStyle = "#66ccff";
      context.beginPath();
      context.arc(0, 0, RENDER_SCOPE, 0, 2 * Math.PI);
      context.stroke();
      context.restore();
      this.layers[HIT_EFFECT_LAYER][1].setTransform(this.baseMatrix);
      context.save();
      context.strokeStyle = "#FFFFFF";
      context.restore();
      const renderingBeats = this.renderingBeats;
      const renderingTime = this.renderingTime;
      const chart = this.chart;
      const lineQueue = [...chart.judgeLines].sort((a, b) => (a.zOrder ?? 0) - (b.zOrder ?? 0));
      for (let line of this.chart.orphanLines) {
        this.precalculate(identity.translate(STANDARD_WIDTH / 2, hh).scale(1, -this.heightRatio), line, renderingBeats, renderingTime);
      }
      for (let line of lineQueue) {
        if (line.optimized) {
          continue;
        }
        context.save();
        this.renderLine(line, renderingBeats, renderingTime);
        context.restore();
      }
      context.save();
      context.resetTransform();
      for (const layer of this.layers) {
        if (!layer) continue;
        context.drawImage(layer[0], 0, 0, this.canvas.width, this.canvas.height);
      }
      context.restore();
      if (this.showsLineCurve) {
        this.renderLineCurve(renderingBeats);
      }
      if (this.showsLineID) {
        this.renderLineIDs();
      }
      if (this.showsInfo) {
        context.save();
        const setTransformAlphaScaleColor = (lineOrNull, fill, transform = identity) => {
          if (!lineOrNull) {
            context.setTransform(this.baseMatrix.transform(transform).translate(STANDARD_WIDTH / 2, hh));
          } else {
            context.setTransform(this.baseMatrix.transform(transform).transform(lineOrNull.renderMatrix).scale(lineOrNull.scaleX, lineOrNull.scaleY));
            context.scale(1, -1);
            context.globalAlpha = lineOrNull.alpha / 255;
          }
          setColor(lineOrNull, fill);
        };
        const setColor = (lineOrNull, fill) => {
          if (!lineOrNull) {
            context.fillStyle = rgb(fill[0], fill[1], fill[2]);
          } else {
            const color = lineOrNull.color;
            context.fillStyle = rgb(fill[0] * color[0] / 255, fill[1] * color[1] / 255, fill[2] * color[2] / 255);
          }
        };
        this.computeCombo(renderingBeats);
        const WHITE = [255, 255, 255];
        context.font = "32px phigros";
        context.textAlign = "left";
        const title = chart.name;
        const level = chart.level;
        const combo = this.currentCombo;
        const hw = STANDARD_WIDTH / 2;
        setTransformAlphaScaleColor(chart.nameAttach, WHITE, identity.translate(-hw + 43, hh - 34));
        context.fillText(title, 0, 0);
        context.textAlign = "right";
        setTransformAlphaScaleColor(chart.levelAttach, WHITE, identity.translate(hw - 43, hh - 34));
        context.fillText(level, 0, 0);
        context.font = "40px phigros";
        const score = combo / chart.maxCombo * 1e6;
        const text = score.toFixed(0).padStart(7, "0");
        context.textBaseline = "top";
        setTransformAlphaScaleColor(chart.scoreAttach, WHITE, identity.translate(hw - 39, -hh + 30));
        context.fillText(text, 0, 0);
        setTransformAlphaScaleColor(chart.pauseAttach, WHITE, identity.translate(-hw + 39, -hh + 30));
        context.fillRect(0, 2, 8, 30);
        context.fillRect(16, 2, 8, 30);
        const progress = this.time / chart.duration;
        const barWidth = progress * STANDARD_WIDTH;
        setTransformAlphaScaleColor(chart.barAttach, [170, 170, 170], identity.translate(-hw, -hh));
        context.fillRect(0, 0, barWidth, 8);
        context.fillStyle = "#fff";
        context.fillRect(barWidth, 0, 2, 8);
        if (combo >= 3) {
          context.textAlign = "center";
          context.textBaseline = "alphabetic";
          context.font = "64px phigros";
          setTransformAlphaScaleColor(chart.combonumberAttach, WHITE, identity.translate(0, -hh + 50));
          context.fillText(combo.toString(), 0, 20);
          context.font = "24px phigros";
          setTransformAlphaScaleColor(chart.comboAttach, WHITE, identity.translate(0, -hh + 95));
          context.fillText(COMBO_TEXT, 0, 0);
        }
        context.restore();
      }
      context.setTransform(this.baseMatrix);
      context.font = "20px phigros";
      context.fillStyle = "#ddd";
      const now = performance.now();
      this.renderedFrames++;
      this.collectedFrameTime += now - start;
      this.longestFrameTime = Math.max(this.longestFrameTime, now - start);
      if (now - this.lastRenderingRealTime >= 1e3) {
        const averageFrameTime = this.collectedFrameTime / this.renderedFrames;
        this.lastMeasuredFPSStr = (this.renderedFrames * 1e3 / (now - this.lastRenderingRealTime)).toFixed(1) + ` (avg ${averageFrameTime.toFixed(2)}ms, max ${this.longestFrameTime.toFixed(2)}ms)`;
        this.lastRenderingRealTime = now;
        this.renderedFrames = 0;
        this.collectedFrameTime = 0;
        this.longestFrameTime = 0;
      }
      context.textAlign = "left";
      context.fillText(this.lastMeasuredFPSStr + `(${this.renderedTextures} tex)`, 30, 25);
      context.textAlign = "center";
      context.fillText(this.time.toFixed(2) + "s " + renderingBeats.toFixed(2) + "b", STANDARD_WIDTH / 2, height);
      this.dispatchEvent(new Event("drawn"));
    }
    precalculate(matrix, judgeLine, beats, seconds) {
      const timeCalculator = this.chart.timeCalculator;
      const alpha = judgeLine.getStackedValueBySeconds("alpha", beats, seconds, timeCalculator);
      if (judgeLine.nnLists.size === 0 && judgeLine.hnLists.size === 0 && alpha <= 0 && judgeLine.children.size === 0 && !judgeLine.hasAttachUI) {
        judgeLine.optimized = true;
        return;
      } else {
        judgeLine.optimized = false;
      }
      const x = judgeLine.getStackedValueBySeconds("moveX", beats, seconds, timeCalculator);
      const y = judgeLine.getStackedValueBySeconds("moveY", beats, seconds, timeCalculator);
      const theta = judgeLine.getStackedValueBySeconds("rotate", beats, seconds, timeCalculator) * Math.PI / 180;
      judgeLine.moveX = x;
      judgeLine.moveY = y;
      judgeLine.rotate = theta;
      judgeLine.alpha = alpha;
      const { x: transformedX, y: transformedY } = new Coordinate(x, y).mul(matrix);
      const ratio = this.heightRatio;
      judgeLine.transformedX = transformedX;
      judgeLine.transformedY = transformedY;
      if (this.showsLineID) {
        const map2 = this.map;
        const k = Math.round(transformedX) + "," + Math.round(transformedY);
        if (map2.has(k)) {
          map2.get(k).push(judgeLine);
        } else {
          map2.set(k, [judgeLine]);
        }
      }
      const renderMatrix = judgeLine.rotatesWithFather ? matrix.translate(x, y).rotate(-theta) : identity.translate(transformedX, transformedY).scale(1, -1).rotate(-theta);
      judgeLine.renderMatrix = renderMatrix;
      const forChildren = renderMatrix.scale(1, ratio);
      if (judgeLine.children.size !== 0) {
        for (let line of judgeLine.children) {
          this.precalculate(forChildren, line, beats, seconds);
        }
      }
    }
    /**
     * 计算判定线在某时刻的矩阵。特别适用于过去时。
     * 
     * 在当前代码，这个方法仅用在开启打击特效滞留时。
     * 
     * （KPP尽可能遵守“无状态渲染”，不会缓存打击特效在之前的位置。）
     * @param judgeLine 
     * @param beats 
     */
    calculateLineMatrix(judgeLine, beatsOrSeconds, useSeconds = false) {
      const seconds = useSeconds ? beatsOrSeconds : this.chart.timeCalculator.toSeconds(beatsOrSeconds);
      const beats = useSeconds ? this.chart.timeCalculator.secondsToBeats(seconds) : beatsOrSeconds;
      return this._calculateLineMatrix(judgeLine, beats, seconds).scale(1, 1 / this.heightRatio);
    }
    _calculateLineMatrix(judgeLine, beats, seconds) {
      const hw = STANDARD_WIDTH / 2;
      const hh = this.height / 2;
      const ratio = this.heightRatio;
      const x = judgeLine.getStackedValue("moveX", beats);
      const y = judgeLine.getStackedValue("moveY", beats);
      const theta = judgeLine.getStackedValue("rotate", beats) * Math.PI / 180;
      const father = judgeLine.father;
      const parentMatrix = father ? this._calculateLineMatrix(father, beats, seconds) : identity.translate(hw, hh).scale(1, -ratio);
      if (judgeLine.rotatesWithFather) {
        return parentMatrix.translate(x, y).rotate(-theta).scale(1, ratio);
      } else {
        const { x: tx, y: ty } = new Coordinate(x, y).mul(parentMatrix);
        return identity.translate(tx, ty).scale(1, -1).rotate(-theta).scale(1, ratio);
      }
    }
    renderLineCurve(beats) {
      const context = this.context;
      const timeCalculator = this.chart.timeCalculator;
      const curveFPS = this.curveFPS;
      const line = this.chart.judgeLines[this.greenLine];
      const curveMinDuration = this.curveMinDuration;
      const toStartAt = Math.max(Math.floor(beats) - curveMinDuration / 2, 0);
      const toEndAt = Math.min(Math.ceil(beats) + curveMinDuration / 2, this.chart.effectiveBeats);
      const startSecs = Math.round(timeCalculator.toSeconds(toStartAt) * curveFPS) / curveFPS;
      const endSecs = timeCalculator.toSeconds(toEndAt);
      const duration = endSecs - startSecs;
      const frames = Math.round(duration * curveFPS);
      context.save();
      for (let i = 0; i < frames; i++) {
        const secs = startSecs + i / curveFPS;
        const matrix = this.calculateLineMatrix(line, secs, true);
        context.setTransform(this.baseMatrix.transform(matrix));
        context.fillStyle = `hsl(${i / frames * 360}, 100%, 50%)`;
        context.fill(CURVE_NODE_PATH);
      }
      context.restore();
    }
    renderLineIDs() {
      const context = this.context;
      const map2 = this.map;
      context.save();
      context.setTransform(this.baseMatrix);
      context.font = "30px phigros";
      for (const [_, lines] of map2) {
        const x = lines[0].transformedX;
        const y = lines[0].transformedY;
        const ids = lines.map((line) => line.id);
        ids.sort((a, b) => a - b);
        const len = ids.length;
        const segs = [];
        let prev = ids[0];
        let starting = prev;
        for (let i = 1; i < len; i++) {
          const cur = ids[i];
          if (cur !== prev + 1) {
            segs.push(prev === starting ? starting.toString() : `${starting}~${prev}`);
            starting = cur;
          }
          prev = cur;
        }
        segs.push(prev === starting ? prev.toString() : `${starting}~${prev}`);
        context.fillText(segs.join(", "), x, y + 40);
      }
    }
    renderLine(judgeLine, beats, seconds) {
      const context = this.context;
      const respack = this.respack;
      const timeCalculator = this.chart.timeCalculator;
      const alpha = judgeLine.alpha;
      const theta = judgeLine.rotate;
      const myMatrix = judgeLine.renderMatrix;
      const transformedX = judgeLine.transformedX;
      const transformedY = judgeLine.transformedY;
      const mat = this.baseMatrix.transform(myMatrix).scale(1, -1);
      context.setTransform(mat);
      this.layers[HOLD_LAYER][1].setTransform(mat);
      this.layers[DRAG_LAYER][1].setTransform(mat);
      this.layers[TAP_LAYER][1].setTransform(mat);
      this.layers[FLICK_LAYER][1].setTransform(mat);
      const scaleX = judgeLine.extendedLayer.scaleX.getValueAtBySecs(beats, seconds, timeCalculator);
      const scaleY = judgeLine.extendedLayer.scaleY.getValueAtBySecs(beats, seconds, timeCalculator);
      judgeLine.scaleX = scaleX;
      judgeLine.scaleY = scaleY;
      const anchor = judgeLine.anchor;
      let textureName = judgeLine.texture;
      if (textureName !== "line.png" && !this.textureMapping.get(textureName)) {
        textureName = "line.png";
      }
      const hasText = !!judgeLine.extendedLayer.text;
      const hasUIAttached = judgeLine.hasAttachUI;
      if (hasText && alpha > 0) {
        const textContent = judgeLine.extendedLayer.text.getValueAtBySecs(beats, seconds, timeCalculator);
        context.save();
        context.fillStyle = rgba(...judgeLine.extendedLayer.color?.getValueAtBySecs(beats, seconds, timeCalculator) ?? [255, 255, 255], alpha);
        context.globalAlpha = alpha / 255;
        context.font = "54px phigros";
        context.scale(scaleX, scaleY);
        context.textAlign = "center";
        context.textBaseline = "middle";
        const metrics = context.measureText(textContent);
        const height = metrics.actualBoundingBoxAscent + metrics.actualBoundingBoxDescent;
        const width = metrics.width;
        context.fillText(textContent, width * (-anchor[0] + 0.5), height * (anchor[1] - 0.5));
        context.restore();
      }
      if (!hasText && !hasUIAttached && alpha > 0) {
        if (textureName === "line.png") {
          const lineColor = judgeLine.color = judgeLine.extendedLayer.color?.getValueAtBySecs(beats, seconds, timeCalculator) ?? [238, 238, 238];
          context.fillStyle = rgba(...this.greenLine === judgeLine.id ? [100, 255, 100] : lineColor, alpha / 255);
          const scaledWidth = BASE_LINE_LENGTH * scaleX;
          const scaledHeight = LINE_WIDTH * scaleY;
          context.fillRect(-scaledWidth * anchor[0], -scaledHeight * anchor[1], scaledWidth, scaledHeight);
        } else {
          context.save();
          context.scale(scaleX, scaleY);
          this.renderedTextures++;
          const lineColor = judgeLine.extendedLayer.color?.getValueAtBySecs(beats, seconds, timeCalculator) ?? [255, 255, 255];
          context.globalAlpha = alpha / 255;
          const bitmap = this.textureMapping.get(textureName);
          let texture = bitmap;
          const width = bitmap.width;
          const height = bitmap.height;
          this.tinter.setTint(context, lineColor);
          context.drawImage(
            texture,
            -width * anchor[0],
            -height * anchor[1],
            width,
            height
          );
          context.restore();
        }
      } else if (hasUIAttached) {
        judgeLine.color = judgeLine.extendedLayer.color?.getValueAtBySecs(beats, seconds, timeCalculator) ?? [255, 255, 255];
      }
      context.drawImage(Images.ANCHOR, -10, -10);
      judgeLine.computeCurrentFloorPosition(beats, timeCalculator);
      const nVector = getVector(theta)[1];
      const toCenter = [675 - transformedX, 450 - transformedY];
      const innerProd = innerProduct(toCenter, nVector);
      const judgeLineCover = judgeLine.cover;
      const getYs = judgeLineCover ? (offset) => {
        const distance = Math.abs(innerProd - offset);
        let startY = distance - RENDER_SCOPE;
        const endY = distance + RENDER_SCOPE;
        if (startY < 0) startY = 0;
        return [startY, endY];
      } : (offset) => {
        const distance = Math.abs(innerProd - offset);
        const startY = distance - RENDER_SCOPE;
        const endY = distance + RENDER_SCOPE;
        return [startY, endY];
      };
      const drawScope = (endY, startY) => {
        if (endY <= 1e-6) return;
        context.save();
        context.font = "80px phigros";
        context.textBaseline = "middle";
        context.strokeStyle = "#66ccff";
        context.fillStyle = "#66ccff";
        context.lineWidth = 2;
        drawLine(context, -1350, +endY, 1350, +endY);
        context.fillText(`${endY.toFixed(2)}e`, 0, +endY);
        drawLine(context, -1350, -endY, 1350, -endY);
        context.fillText(`${endY.toFixed(2)}e`, 0, -endY);
        context.strokeStyle = "#ffcc66";
        context.fillStyle = "#ffcc66";
        drawLine(context, -1350, +startY, 1350, +startY);
        context.fillText(`${startY.toFixed(2)}s`, 0, +startY);
        drawLine(context, -1350, -startY, 1350, -startY);
        context.fillText(`${startY.toFixed(2)}s`, 0, -startY);
        context.restore();
      };
      const hitFxDuration = respack.hitFxDuration;
      const hitRenderLimitSecs = this.renderingTime > hitFxDuration ? this.renderingTime - hitFxDuration : 0;
      const hitRenderLimitBeats = timeCalculator.secondsToBeats(hitRenderLimitSecs);
      const holdTrees = judgeLine.hnLists;
      const noteTrees = judgeLine.nnLists;
      const showsRenderingBaseline = this.showsRenderingBaseline;
      for (let trees of [holdTrees, noteTrees]) {
        for (const [_, list] of trees) {
          const speedVal = list.speed;
          if (DRAWS_NOTES && alpha >= 0) {
            const [startY, endY] = getYs(list.medianYOffset);
            if (showsRenderingBaseline) {
              drawScope(endY, startY);
            }
            const timeRanges = speedVal !== 0 ? judgeLine.computeTimeRange(beats, timeCalculator, startY / speedVal, endY / speedVal) : [[0, Infinity]];
            list.timeRanges = timeRanges;
            let lastTime = [-1, 0, 0];
            for (let range of timeRanges) {
              const start = range[0];
              const end = range[1];
              let noteNode = list.getNodeAt(start, true);
              while (noteNode.type !== 1 /* TAIL */ && !TC2.gt(noteNode.startTime, lastTime)) {
                noteNode = noteNode.next;
              }
              let startBeats;
              while (!(noteNode.type === 1 /* TAIL */) && (startBeats = TC2.toBeats(noteNode.startTime)) <= end) {
                const isChord = noteNode.notes.length > 1 || noteNode.totalNode.noteNodes.some((node) => node !== noteNode && node.notes.length) || noteNode.totalNode.holdNodes.some((node) => node !== noteNode && node.notes.length);
                this.renderSameTimeNotes(noteNode, isChord, judgeLine, judgeLineCover, timeCalculator, beats);
                lastTime = noteNode.startTime;
                noteNode = noteNode.next;
              }
            }
          }
          if (beats > 0) {
            if (list instanceof HNList) {
              this.renderHoldHitEffects(myMatrix, list, beats, hitRenderLimitBeats, beats, timeCalculator);
            } else {
              this.renderHitEffects(myMatrix, list, hitRenderLimitBeats, beats, timeCalculator);
            }
          }
        }
      }
      this.playSounds();
    }
    /**
     * 这个不一样，在低帧率情况下，由于帧与帧时间间隔过长，中间有些Note播放不了。
     * 
     * 我们把播放放到每条判定线的渲染里面来减少这种情况。
     * 
     * 因此这里才需要实时获取beats
     * @returns 
     */
    playSounds() {
      if (!this.playing) {
        return;
      }
      const beats = this.beats;
      const timeCalculator = this.chart.timeCalculator;
      const lastNNN = this.lastUnplayedNNNode;
      const startingFrom = lastNNN.type === 1 /* TAIL */ ? Infinity : TC2.toBeats(lastNNN.startTime);
      const needsReset = startingFrom >= beats || timeCalculator.segmentToSeconds(startingFrom, beats) > 0.05;
      if (needsReset) {
        this.lastUnplayedNNNode = this.chart.nnnList.getNodeAt(beats);
        return;
      }
      let node = lastNNN;
      for (; node.type !== 1 /* TAIL */ && TC2.toBeats(node.startTime) < beats; node = node.next) {
        const nns = node.noteNodes;
        const hns = node.holdNodes;
        const nnl = nns.length;
        for (let i = 0; i < nnl; i++) {
          const node2 = nns[i];
          const nl = node2.notes.length;
          for (let j = 0; j < nl; j++) {
            const note = node2.notes[j];
            if (note.isFake) {
              continue;
            }
            this.audioProcessor.playNoteSound(note.type);
          }
        }
        const hnl = hns.length;
        for (let i = 0; i < hnl; i++) {
          const node2 = hns[i];
          const nl = node2.notes.length;
          for (let j = 0; j < nl; j++) {
            const note = node2.notes[j];
            if (note.isFake) {
              continue;
            }
            this.audioProcessor.playNoteSound(2 /* hold */);
          }
        }
      }
      this.lastUnplayedNNNode = node;
    }
    renderHitEffects(matrix, tree, startBeats, endBeats, timeCalculator) {
      let noteNode = tree.getNodeAt(startBeats, true);
      const { respack, renderingTime, hitEffectNoFollows } = this;
      const hitContext = this.layers[HIT_EFFECT_LAYER][1];
      const line = tree.parentLine;
      const end = tree.getNodeAt(endBeats);
      const heSize = this.hitEffectSize;
      if (noteNode.type === 1 /* TAIL */) {
        return;
      }
      while (noteNode !== end) {
        const beats = TC2.toBeats(noteNode.startTime);
        const notes = noteNode.notes, len = notes.length;
        for (let i = 0; i < len; i++) {
          const note = notes[i];
          if (note.isFake) {
            continue;
          }
          const posX = note.positionX;
          const yo = note.yOffset * (note.above ? 1 : -1);
          const { x, y } = new Coordinate(posX, yo).mul(hitEffectNoFollows ? this.calculateLineMatrix(line, beats) : matrix);
          const he = note.tintHitEffects;
          respack.hitDrawer(hitContext, x, y, heSize, renderingTime - timeCalculator.toSeconds(beats), he);
        }
        noteNode = noteNode.next;
      }
    }
    /**
     * 
     * @param judgeLine 
     * @param tree 
     * @param beats 当前拍数
     * @param startBeats 
     * @param endBeats 截止拍数
     * @param timeCalculator 
     * @returns 
     */
    renderHoldHitEffects(matrix, tree, beats, startBeats, endBeats, timeCalculator) {
      const start = tree.getNodeAt(startBeats, true);
      const { respack, renderingTime, hitEffectNoFollows } = this;
      const hitContext = this.layers[HIT_EFFECT_LAYER][1];
      const line = tree.parentLine;
      let noteNode = start;
      const end = tree.getNodeAt(endBeats);
      const hitEffectDuration = respack.hitFxDuration;
      const heSize = this.hitEffectSize;
      if (noteNode.type === 1 /* TAIL */) {
        return;
      }
      while (noteNode !== end) {
        const notes = noteNode.notes, len = notes.length;
        for (let i = 0; i < len; i++) {
          const note = notes[i];
          if (note.isFake) {
            continue;
          }
          if (hitEffectNoFollows) {
            const endTimeSecs = timeCalculator.toSeconds(Math.floor(TC2.toBeats(note.endTime) * 2) / 2);
            if (renderingTime > endTimeSecs + hitEffectDuration) {
              continue;
            }
          } else if (startBeats > TC2.toBeats(note.endTime)) {
            continue;
          }
          const posX = note.positionX;
          const yo = note.yOffset * (note.above ? 1 : -1);
          const noteStartBeats = TC2.toBeats(note.startTime);
          let beatsToRender = Math.floor((Math.min(beats, TC2.toBeats(note.endTime)) - noteStartBeats - 0.01) * HOLD_HE_SPEED) / HOLD_HE_SPEED + noteStartBeats;
          while (beatsToRender >= Math.max(startBeats, TC2.toBeats(note.startTime))) {
            const { x, y } = new Coordinate(posX, yo).mul(hitEffectNoFollows ? this.calculateLineMatrix(line, beatsToRender) : matrix);
            const tintHE = note.tintHitEffects;
            respack.hitDrawer(hitContext, x, y, heSize, renderingTime - timeCalculator.toSeconds(beatsToRender), tintHE);
            beatsToRender -= HOLD_HE_INTERVAL;
          }
        }
        noteNode = noteNode.next;
      }
    }
    /**
     * 
     */
    // 能只在外面拿一遍cover就绝对不在这里面拿10遍cover（
    renderSameTimeNotes(noteNode, chord, judgeLine, cover, timeCalculator, beats) {
      if (noteNode.isHold) {
        const startY = judgeLine.getRelativeFloorPositionAt(TC2.toBeats(noteNode.startTime), timeCalculator) * noteNode.parentSeq.speed;
        const notes = noteNode.notes, len = notes.length;
        for (let i = 0; i < len; i++) {
          const note = notes[i];
          this.renderNote(
            note,
            chord,
            startY,
            beats,
            cover,
            judgeLine.getRelativeFloorPositionAt(TC2.toBeats(note.endTime), timeCalculator) * note.speed
          );
        }
      } else {
        const notes = noteNode.notes, len = notes.length;
        for (let i = 0; i < len; i++) {
          const note = notes[i];
          this.renderNote(
            note,
            chord,
            judgeLine.getRelativeFloorPositionAt(TC2.toBeats(note.startTime), timeCalculator) * note.speed,
            beats,
            cover
          );
        }
      }
    }
    renderNote(note, chord, positionY, beats, cover, endpositionY) {
      if (TC2.toBeats(note.endTime) < beats) {
        return;
      }
      if (TC2.toBeats(note.startTime) - note.visibleBeats > beats) {
        return;
      }
      const isJudging = TC2.toBeats(note.startTime) <= beats;
      if (positionY < 0 && (!endpositionY || endpositionY < 0) && cover && !isJudging) {
        return;
      }
      if (cover && note.type === 2 /* hold */ && positionY < 0) {
        positionY = 0;
      }
      const ratio = this.heightRatio;
      const context = this.layers[NOTE_TYPE_LAYER_MAP[note.type]][1];
      const respack = this.respack;
      let zero = 0;
      const positionX = note.positionX;
      if (note.yOffset) {
        positionY += note.yOffset;
        endpositionY += note.yOffset;
        zero = note.yOffset;
      }
      positionY = -positionY;
      endpositionY = -endpositionY;
      zero = -zero;
      let length = endpositionY - positionY;
      const size = this.noteSize * note.size;
      const half = size / 2;
      const opac = note.alpha < 255;
      context.save();
      if (!note.above) {
        context.scale(1, -1);
      }
      if (opac) {
        context.globalAlpha = note.alpha / 255;
      }
      if (note.type === 2 /* hold */) {
        positionY = isJudging ? zero : positionY;
        length = isJudging ? endpositionY - zero : length;
        length = -length;
        const HOLD_BODY = chord ? respack.HOLD_BODY_HL : respack.HOLD_BODY;
        const HOLD_HEAD = chord ? respack.HOLD_HEAD_HL : respack.HOLD_HEAD;
        const HOLD_TAIL = chord ? respack.HOLD_TAIL_HL : respack.HOLD_TAIL;
        const holdSize = chord ? respack.holdHlRatio * size : size;
        const holdHalf = holdSize / 2;
        context.drawImage(HOLD_BODY, positionX - holdHalf, (positionY - length) * ratio, holdSize, length * ratio);
        if (!isJudging || respack.holdKeepHead) {
          const h = holdSize * (HOLD_HEAD.height / HOLD_HEAD.width);
          context.drawImage(
            HOLD_HEAD,
            positionX - holdHalf,
            positionY * ratio - (respack.holdCompact ? h / 2 : 0),
            holdSize,
            h
          );
        }
        const tailHeight = holdSize * (HOLD_TAIL.height / HOLD_TAIL.width);
        context.drawImage(
          HOLD_TAIL,
          positionX - holdHalf,
          (positionY - length) * ratio - (respack.holdCompact ? tailHeight / 2 : tailHeight),
          holdSize,
          tailHeight
        );
      } else {
        respack.noteDrawer(context, positionX, positionY * ratio, size, this.noteSize, note.type, chord, note.tint);
      }
      if (!note.above) {
        context.drawImage(Images.BELOW, positionX - half, positionY * ratio - NOTE_HEIGHT / 2, size, NOTE_HEIGHT);
      }
      context.restore();
    }
    tintLineTexture(bitmap, color) {
      const canvas = new OffscreenCanvas(bitmap.width, bitmap.height);
      const context = canvas.getContext("2d");
      context.drawImage(bitmap, 0, 0);
      context.globalCompositeOperation = "source-in";
      context.fillStyle = rgb(...color);
      context.fillRect(0, 0, bitmap.width, bitmap.height);
      context.globalCompositeOperation = "multiply";
      context.drawImage(bitmap, 0, 0);
      return canvas;
    }
    // #default
    // #default
    update() {
      if (!this.playing) {
        return;
      }
      requestAnimationFrame(() => {
        this.render();
        this.update();
      });
      this.lastBeats = this.beats;
    }
    play() {
      this.audio.play();
      this.playing = true;
      this.update();
      this.dispatchEvent(new Event("play"));
    }
    pause() {
      this.audio.pause();
      this.playing = false;
      this.dispatchEvent(new Event("pause"));
    }
    // #enddefault
    receive(chart, textureFetcher) {
      this.chart = chart;
      const textures = chart.scanAllTextures();
      textures.delete("line.png");
      for (const texture of textures) {
        textureFetcher(texture).then((bmp) => {
          this.textureMapping.set(texture, bmp);
        });
      }
      this.lastUnplayedNNNode = chart.nnnList.head.next;
    }
    destroy() {
      this.tinter.destroy();
    }
  };

  // node_modules/yaml/browser/dist/index.js
  var dist_exports = {};
  __export(dist_exports, {
    Alias: () => Alias,
    CST: () => cst_exports,
    Composer: () => Composer,
    Document: () => Document,
    Lexer: () => Lexer,
    LineCounter: () => LineCounter,
    Pair: () => Pair,
    Parser: () => Parser,
    Scalar: () => Scalar,
    Schema: () => Schema,
    YAMLError: () => YAMLError,
    YAMLMap: () => YAMLMap,
    YAMLParseError: () => YAMLParseError,
    YAMLSeq: () => YAMLSeq,
    YAMLWarning: () => YAMLWarning,
    isAlias: () => isAlias,
    isCollection: () => isCollection,
    isDocument: () => isDocument,
    isMap: () => isMap,
    isNode: () => isNode,
    isPair: () => isPair,
    isScalar: () => isScalar,
    isSeq: () => isSeq,
    parse: () => parse,
    parseAllDocuments: () => parseAllDocuments,
    parseDocument: () => parseDocument,
    stringify: () => stringify3,
    visit: () => visit,
    visitAsync: () => visitAsync
  });

  // node_modules/yaml/browser/dist/nodes/identity.js
  var ALIAS = Symbol.for("yaml.alias");
  var DOC = Symbol.for("yaml.document");
  var MAP = Symbol.for("yaml.map");
  var PAIR = Symbol.for("yaml.pair");
  var SCALAR = Symbol.for("yaml.scalar");
  var SEQ = Symbol.for("yaml.seq");
  var NODE_TYPE = Symbol.for("yaml.node.type");
  var isAlias = (node) => !!node && typeof node === "object" && node[NODE_TYPE] === ALIAS;
  var isDocument = (node) => !!node && typeof node === "object" && node[NODE_TYPE] === DOC;
  var isMap = (node) => !!node && typeof node === "object" && node[NODE_TYPE] === MAP;
  var isPair = (node) => !!node && typeof node === "object" && node[NODE_TYPE] === PAIR;
  var isScalar = (node) => !!node && typeof node === "object" && node[NODE_TYPE] === SCALAR;
  var isSeq = (node) => !!node && typeof node === "object" && node[NODE_TYPE] === SEQ;
  function isCollection(node) {
    if (node && typeof node === "object")
      switch (node[NODE_TYPE]) {
        case MAP:
        case SEQ:
          return true;
      }
    return false;
  }
  function isNode(node) {
    if (node && typeof node === "object")
      switch (node[NODE_TYPE]) {
        case ALIAS:
        case MAP:
        case SCALAR:
        case SEQ:
          return true;
      }
    return false;
  }
  var hasAnchor = (node) => (isScalar(node) || isCollection(node)) && !!node.anchor;

  // node_modules/yaml/browser/dist/visit.js
  var BREAK = Symbol("break visit");
  var SKIP = Symbol("skip children");
  var REMOVE = Symbol("remove node");
  function visit(node, visitor) {
    const visitor_ = initVisitor(visitor);
    if (isDocument(node)) {
      const cd = visit_(null, node.contents, visitor_, Object.freeze([node]));
      if (cd === REMOVE)
        node.contents = null;
    } else
      visit_(null, node, visitor_, Object.freeze([]));
  }
  visit.BREAK = BREAK;
  visit.SKIP = SKIP;
  visit.REMOVE = REMOVE;
  function visit_(key, node, visitor, path) {
    const ctrl = callVisitor(key, node, visitor, path);
    if (isNode(ctrl) || isPair(ctrl)) {
      replaceNode(key, path, ctrl);
      return visit_(key, ctrl, visitor, path);
    }
    if (typeof ctrl !== "symbol") {
      if (isCollection(node)) {
        path = Object.freeze(path.concat(node));
        for (let i = 0; i < node.items.length; ++i) {
          const ci = visit_(i, node.items[i], visitor, path);
          if (typeof ci === "number")
            i = ci - 1;
          else if (ci === BREAK)
            return BREAK;
          else if (ci === REMOVE) {
            node.items.splice(i, 1);
            i -= 1;
          }
        }
      } else if (isPair(node)) {
        path = Object.freeze(path.concat(node));
        const ck = visit_("key", node.key, visitor, path);
        if (ck === BREAK)
          return BREAK;
        else if (ck === REMOVE)
          node.key = null;
        const cv = visit_("value", node.value, visitor, path);
        if (cv === BREAK)
          return BREAK;
        else if (cv === REMOVE)
          node.value = null;
      }
    }
    return ctrl;
  }
  async function visitAsync(node, visitor) {
    const visitor_ = initVisitor(visitor);
    if (isDocument(node)) {
      const cd = await visitAsync_(null, node.contents, visitor_, Object.freeze([node]));
      if (cd === REMOVE)
        node.contents = null;
    } else
      await visitAsync_(null, node, visitor_, Object.freeze([]));
  }
  visitAsync.BREAK = BREAK;
  visitAsync.SKIP = SKIP;
  visitAsync.REMOVE = REMOVE;
  async function visitAsync_(key, node, visitor, path) {
    const ctrl = await callVisitor(key, node, visitor, path);
    if (isNode(ctrl) || isPair(ctrl)) {
      replaceNode(key, path, ctrl);
      return visitAsync_(key, ctrl, visitor, path);
    }
    if (typeof ctrl !== "symbol") {
      if (isCollection(node)) {
        path = Object.freeze(path.concat(node));
        for (let i = 0; i < node.items.length; ++i) {
          const ci = await visitAsync_(i, node.items[i], visitor, path);
          if (typeof ci === "number")
            i = ci - 1;
          else if (ci === BREAK)
            return BREAK;
          else if (ci === REMOVE) {
            node.items.splice(i, 1);
            i -= 1;
          }
        }
      } else if (isPair(node)) {
        path = Object.freeze(path.concat(node));
        const ck = await visitAsync_("key", node.key, visitor, path);
        if (ck === BREAK)
          return BREAK;
        else if (ck === REMOVE)
          node.key = null;
        const cv = await visitAsync_("value", node.value, visitor, path);
        if (cv === BREAK)
          return BREAK;
        else if (cv === REMOVE)
          node.value = null;
      }
    }
    return ctrl;
  }
  function initVisitor(visitor) {
    if (typeof visitor === "object" && (visitor.Collection || visitor.Node || visitor.Value)) {
      return Object.assign({
        Alias: visitor.Node,
        Map: visitor.Node,
        Scalar: visitor.Node,
        Seq: visitor.Node
      }, visitor.Value && {
        Map: visitor.Value,
        Scalar: visitor.Value,
        Seq: visitor.Value
      }, visitor.Collection && {
        Map: visitor.Collection,
        Seq: visitor.Collection
      }, visitor);
    }
    return visitor;
  }
  function callVisitor(key, node, visitor, path) {
    if (typeof visitor === "function")
      return visitor(key, node, path);
    if (isMap(node))
      return visitor.Map?.(key, node, path);
    if (isSeq(node))
      return visitor.Seq?.(key, node, path);
    if (isPair(node))
      return visitor.Pair?.(key, node, path);
    if (isScalar(node))
      return visitor.Scalar?.(key, node, path);
    if (isAlias(node))
      return visitor.Alias?.(key, node, path);
    return void 0;
  }
  function replaceNode(key, path, node) {
    const parent = path[path.length - 1];
    if (isCollection(parent)) {
      parent.items[key] = node;
    } else if (isPair(parent)) {
      if (key === "key")
        parent.key = node;
      else
        parent.value = node;
    } else if (isDocument(parent)) {
      parent.contents = node;
    } else {
      const pt = isAlias(parent) ? "alias" : "scalar";
      throw new Error(`Cannot replace node with ${pt} parent`);
    }
  }

  // node_modules/yaml/browser/dist/doc/directives.js
  var escapeChars = {
    "!": "%21",
    ",": "%2C",
    "[": "%5B",
    "]": "%5D",
    "{": "%7B",
    "}": "%7D"
  };
  var escapeTagName = (tn) => tn.replace(/[!,[\]{}]/g, (ch) => escapeChars[ch]);
  var Directives = class _Directives {
    constructor(yaml, tags) {
      this.docStart = null;
      this.docEnd = false;
      this.yaml = Object.assign({}, _Directives.defaultYaml, yaml);
      this.tags = Object.assign({}, _Directives.defaultTags, tags);
    }
    clone() {
      const copy = new _Directives(this.yaml, this.tags);
      copy.docStart = this.docStart;
      return copy;
    }
    /**
     * During parsing, get a Directives instance for the current document and
     * update the stream state according to the current version's spec.
     */
    atDocument() {
      const res = new _Directives(this.yaml, this.tags);
      switch (this.yaml.version) {
        case "1.1":
          this.atNextDocument = true;
          break;
        case "1.2":
          this.atNextDocument = false;
          this.yaml = {
            explicit: _Directives.defaultYaml.explicit,
            version: "1.2"
          };
          this.tags = Object.assign({}, _Directives.defaultTags);
          break;
      }
      return res;
    }
    /**
     * @param onError - May be called even if the action was successful
     * @returns `true` on success
     */
    add(line, onError) {
      if (this.atNextDocument) {
        this.yaml = { explicit: _Directives.defaultYaml.explicit, version: "1.1" };
        this.tags = Object.assign({}, _Directives.defaultTags);
        this.atNextDocument = false;
      }
      const parts = line.trim().split(/[ \t]+/);
      const name2 = parts.shift();
      switch (name2) {
        case "%TAG": {
          if (parts.length !== 2) {
            onError(0, "%TAG directive should contain exactly two parts");
            if (parts.length < 2)
              return false;
          }
          const [handle, prefix] = parts;
          this.tags[handle] = prefix;
          return true;
        }
        case "%YAML": {
          this.yaml.explicit = true;
          if (parts.length !== 1) {
            onError(0, "%YAML directive should contain exactly one part");
            return false;
          }
          const [version] = parts;
          if (version === "1.1" || version === "1.2") {
            this.yaml.version = version;
            return true;
          } else {
            const isValid = /^\d+\.\d+$/.test(version);
            onError(6, `Unsupported YAML version ${version}`, isValid);
            return false;
          }
        }
        default:
          onError(0, `Unknown directive ${name2}`, true);
          return false;
      }
    }
    /**
     * Resolves a tag, matching handles to those defined in %TAG directives.
     *
     * @returns Resolved tag, which may also be the non-specific tag `'!'` or a
     *   `'!local'` tag, or `null` if unresolvable.
     */
    tagName(source, onError) {
      if (source === "!")
        return "!";
      if (source[0] !== "!") {
        onError(`Not a valid tag: ${source}`);
        return null;
      }
      if (source[1] === "<") {
        const verbatim = source.slice(2, -1);
        if (verbatim === "!" || verbatim === "!!") {
          onError(`Verbatim tags aren't resolved, so ${source} is invalid.`);
          return null;
        }
        if (source[source.length - 1] !== ">")
          onError("Verbatim tags must end with a >");
        return verbatim;
      }
      const [, handle, suffix] = source.match(/^(.*!)([^!]*)$/s);
      if (!suffix)
        onError(`The ${source} tag has no suffix`);
      const prefix = this.tags[handle];
      if (prefix) {
        try {
          return prefix + decodeURIComponent(suffix);
        } catch (error) {
          onError(String(error));
          return null;
        }
      }
      if (handle === "!")
        return source;
      onError(`Could not resolve tag: ${source}`);
      return null;
    }
    /**
     * Given a fully resolved tag, returns its printable string form,
     * taking into account current tag prefixes and defaults.
     */
    tagString(tag) {
      for (const [handle, prefix] of Object.entries(this.tags)) {
        if (tag.startsWith(prefix))
          return handle + escapeTagName(tag.substring(prefix.length));
      }
      return tag[0] === "!" ? tag : `!<${tag}>`;
    }
    toString(doc) {
      const lines = this.yaml.explicit ? [`%YAML ${this.yaml.version || "1.2"}`] : [];
      const tagEntries = Object.entries(this.tags);
      let tagNames;
      if (doc && tagEntries.length > 0 && isNode(doc.contents)) {
        const tags = {};
        visit(doc.contents, (_key, node) => {
          if (isNode(node) && node.tag)
            tags[node.tag] = true;
        });
        tagNames = Object.keys(tags);
      } else
        tagNames = [];
      for (const [handle, prefix] of tagEntries) {
        if (handle === "!!" && prefix === "tag:yaml.org,2002:")
          continue;
        if (!doc || tagNames.some((tn) => tn.startsWith(prefix)))
          lines.push(`%TAG ${handle} ${prefix}`);
      }
      return lines.join("\n");
    }
  };
  Directives.defaultYaml = { explicit: false, version: "1.2" };
  Directives.defaultTags = { "!!": "tag:yaml.org,2002:" };

  // node_modules/yaml/browser/dist/doc/anchors.js
  function anchorIsValid(anchor) {
    if (/[\x00-\x19\s,[\]{}]/.test(anchor)) {
      const sa = JSON.stringify(anchor);
      const msg = `Anchor must not contain whitespace or control characters: ${sa}`;
      throw new Error(msg);
    }
    return true;
  }
  function anchorNames(root) {
    const anchors = /* @__PURE__ */ new Set();
    visit(root, {
      Value(_key, node) {
        if (node.anchor)
          anchors.add(node.anchor);
      }
    });
    return anchors;
  }
  function findNewAnchor(prefix, exclude) {
    for (let i = 1; true; ++i) {
      const name2 = `${prefix}${i}`;
      if (!exclude.has(name2))
        return name2;
    }
  }
  function createNodeAnchors(doc, prefix) {
    const aliasObjects = [];
    const sourceObjects = /* @__PURE__ */ new Map();
    let prevAnchors = null;
    return {
      onAnchor: (source) => {
        aliasObjects.push(source);
        prevAnchors ?? (prevAnchors = anchorNames(doc));
        const anchor = findNewAnchor(prefix, prevAnchors);
        prevAnchors.add(anchor);
        return anchor;
      },
      /**
       * With circular references, the source node is only resolved after all
       * of its child nodes are. This is why anchors are set only after all of
       * the nodes have been created.
       */
      setAnchors: () => {
        for (const source of aliasObjects) {
          const ref = sourceObjects.get(source);
          if (typeof ref === "object" && ref.anchor && (isScalar(ref.node) || isCollection(ref.node))) {
            ref.node.anchor = ref.anchor;
          } else {
            const error = new Error("Failed to resolve repeated object (this should not happen)");
            error.source = source;
            throw error;
          }
        }
      },
      sourceObjects
    };
  }

  // node_modules/yaml/browser/dist/doc/applyReviver.js
  function applyReviver(reviver, obj, key, val) {
    if (val && typeof val === "object") {
      if (Array.isArray(val)) {
        for (let i = 0, len = val.length; i < len; ++i) {
          const v0 = val[i];
          const v1 = applyReviver(reviver, val, String(i), v0);
          if (v1 === void 0)
            delete val[i];
          else if (v1 !== v0)
            val[i] = v1;
        }
      } else if (val instanceof Map) {
        for (const k of Array.from(val.keys())) {
          const v0 = val.get(k);
          const v1 = applyReviver(reviver, val, k, v0);
          if (v1 === void 0)
            val.delete(k);
          else if (v1 !== v0)
            val.set(k, v1);
        }
      } else if (val instanceof Set) {
        for (const v0 of Array.from(val)) {
          const v1 = applyReviver(reviver, val, v0, v0);
          if (v1 === void 0)
            val.delete(v0);
          else if (v1 !== v0) {
            val.delete(v0);
            val.add(v1);
          }
        }
      } else {
        for (const [k, v0] of Object.entries(val)) {
          const v1 = applyReviver(reviver, val, k, v0);
          if (v1 === void 0)
            delete val[k];
          else if (v1 !== v0)
            val[k] = v1;
        }
      }
    }
    return reviver.call(obj, key, val);
  }

  // node_modules/yaml/browser/dist/nodes/toJS.js
  function toJS(value, arg, ctx) {
    if (Array.isArray(value))
      return value.map((v, i) => toJS(v, String(i), ctx));
    if (value && typeof value.toJSON === "function") {
      if (!ctx || !hasAnchor(value))
        return value.toJSON(arg, ctx);
      const data = { aliasCount: 0, count: 1, res: void 0 };
      ctx.anchors.set(value, data);
      ctx.onCreate = (res2) => {
        data.res = res2;
        delete ctx.onCreate;
      };
      const res = value.toJSON(arg, ctx);
      if (ctx.onCreate)
        ctx.onCreate(res);
      return res;
    }
    if (typeof value === "bigint" && !ctx?.keep)
      return Number(value);
    return value;
  }

  // node_modules/yaml/browser/dist/nodes/Node.js
  var NodeBase = class {
    constructor(type) {
      Object.defineProperty(this, NODE_TYPE, { value: type });
    }
    /** Create a copy of this node.  */
    clone() {
      const copy = Object.create(Object.getPrototypeOf(this), Object.getOwnPropertyDescriptors(this));
      if (this.range)
        copy.range = this.range.slice();
      return copy;
    }
    /** A plain JavaScript representation of this node. */
    toJS(doc, { mapAsMap, maxAliasCount, onAnchor, reviver } = {}) {
      if (!isDocument(doc))
        throw new TypeError("A document argument is required");
      const ctx = {
        anchors: /* @__PURE__ */ new Map(),
        doc,
        keep: true,
        mapAsMap: mapAsMap === true,
        mapKeyWarned: false,
        maxAliasCount: typeof maxAliasCount === "number" ? maxAliasCount : 100
      };
      const res = toJS(this, "", ctx);
      if (typeof onAnchor === "function")
        for (const { count, res: res2 } of ctx.anchors.values())
          onAnchor(res2, count);
      return typeof reviver === "function" ? applyReviver(reviver, { "": res }, "", res) : res;
    }
  };

  // node_modules/yaml/browser/dist/nodes/Alias.js
  var Alias = class extends NodeBase {
    constructor(source) {
      super(ALIAS);
      this.source = source;
      Object.defineProperty(this, "tag", {
        set() {
          throw new Error("Alias nodes cannot have tags");
        }
      });
    }
    /**
     * Resolve the value of this alias within `doc`, finding the last
     * instance of the `source` anchor before this node.
     */
    resolve(doc, ctx) {
      if (ctx?.maxAliasCount === 0)
        throw new ReferenceError("Alias resolution is disabled");
      let nodes;
      if (ctx?.aliasResolveCache) {
        nodes = ctx.aliasResolveCache;
      } else {
        nodes = [];
        visit(doc, {
          Node: (_key, node) => {
            if (isAlias(node) || hasAnchor(node))
              nodes.push(node);
          }
        });
        if (ctx)
          ctx.aliasResolveCache = nodes;
      }
      let found = void 0;
      for (const node of nodes) {
        if (node === this)
          break;
        if (node.anchor === this.source)
          found = node;
      }
      if (found && ctx) {
        const { anchors, doc: doc2, maxAliasCount } = ctx;
        let data = anchors.get(found);
        if (!data) {
          toJS(found, null, ctx);
          data = anchors.get(found);
        }
        if (data?.res === void 0) {
          const msg = "This should not happen: Alias anchor was not resolved?";
          throw new ReferenceError(msg);
        }
        if (maxAliasCount >= 0) {
          data.count += 1;
          if (data.aliasCount === 0)
            data.aliasCount = getAliasCount(doc2, found, anchors);
          if (data.count * data.aliasCount > maxAliasCount) {
            const msg = "Excessive alias count indicates a resource exhaustion attack";
            throw new ReferenceError(msg);
          }
        }
      }
      return found;
    }
    toJSON(_arg, ctx) {
      if (!ctx)
        return { source: this.source };
      const source = this.resolve(ctx.doc, ctx);
      if (!source) {
        const msg = `Unresolved alias (the anchor must be set before the alias): ${this.source}`;
        throw new ReferenceError(msg);
      }
      return ctx.anchors.get(source).res;
    }
    toString(ctx, _onComment, _onChompKeep) {
      const src = `*${this.source}`;
      if (ctx) {
        anchorIsValid(this.source);
        if (ctx.options.verifyAliasOrder && !ctx.anchors.has(this.source)) {
          const msg = `Unresolved alias (the anchor must be set before the alias): ${this.source}`;
          throw new Error(msg);
        }
        if (ctx.implicitKey)
          return `${src} `;
      }
      return src;
    }
  };
  function getAliasCount(doc, node, anchors) {
    if (isAlias(node)) {
      const source = node.resolve(doc);
      const anchor = anchors && source && anchors.get(source);
      return anchor ? anchor.count * anchor.aliasCount : 0;
    } else if (isCollection(node)) {
      let count = 0;
      for (const item of node.items) {
        const c = getAliasCount(doc, item, anchors);
        if (c > count)
          count = c;
      }
      return count;
    } else if (isPair(node)) {
      const kc = getAliasCount(doc, node.key, anchors);
      const vc = getAliasCount(doc, node.value, anchors);
      return Math.max(kc, vc);
    }
    return 1;
  }

  // node_modules/yaml/browser/dist/nodes/Scalar.js
  var isScalarValue = (value) => !value || typeof value !== "function" && typeof value !== "object";
  var Scalar = class extends NodeBase {
    constructor(value) {
      super(SCALAR);
      this.value = value;
    }
    toJSON(arg, ctx) {
      return ctx?.keep ? this.value : toJS(this.value, arg, ctx);
    }
    toString() {
      return String(this.value);
    }
  };
  Scalar.BLOCK_FOLDED = "BLOCK_FOLDED";
  Scalar.BLOCK_LITERAL = "BLOCK_LITERAL";
  Scalar.PLAIN = "PLAIN";
  Scalar.QUOTE_DOUBLE = "QUOTE_DOUBLE";
  Scalar.QUOTE_SINGLE = "QUOTE_SINGLE";

  // node_modules/yaml/browser/dist/doc/createNode.js
  var defaultTagPrefix = "tag:yaml.org,2002:";
  function findTagObject(value, tagName, tags) {
    if (tagName) {
      const match = tags.filter((t) => t.tag === tagName);
      const tagObj = match.find((t) => !t.format) ?? match[0];
      if (!tagObj)
        throw new Error(`Tag ${tagName} not found`);
      return tagObj;
    }
    return tags.find((t) => t.identify?.(value) && !t.format);
  }
  function createNode(value, tagName, ctx) {
    if (isDocument(value))
      value = value.contents;
    if (isNode(value))
      return value;
    if (isPair(value)) {
      const map2 = ctx.schema[MAP].createNode?.(ctx.schema, null, ctx);
      map2.items.push(value);
      return map2;
    }
    if (value instanceof String || value instanceof Number || value instanceof Boolean || typeof BigInt !== "undefined" && value instanceof BigInt) {
      value = value.valueOf();
    }
    const { aliasDuplicateObjects, onAnchor, onTagObj, schema: schema4, sourceObjects } = ctx;
    let ref = void 0;
    if (aliasDuplicateObjects && value && typeof value === "object") {
      ref = sourceObjects.get(value);
      if (ref) {
        ref.anchor ?? (ref.anchor = onAnchor(value));
        return new Alias(ref.anchor);
      } else {
        ref = { anchor: null, node: null };
        sourceObjects.set(value, ref);
      }
    }
    if (tagName?.startsWith("!!"))
      tagName = defaultTagPrefix + tagName.slice(2);
    let tagObj = findTagObject(value, tagName, schema4.tags);
    if (!tagObj) {
      if (value && typeof value.toJSON === "function") {
        value = value.toJSON();
      }
      if (!value || typeof value !== "object") {
        const node2 = new Scalar(value);
        if (ref)
          ref.node = node2;
        return node2;
      }
      tagObj = value instanceof Map ? schema4[MAP] : Symbol.iterator in Object(value) ? schema4[SEQ] : schema4[MAP];
    }
    if (onTagObj) {
      onTagObj(tagObj);
      delete ctx.onTagObj;
    }
    const node = tagObj?.createNode ? tagObj.createNode(ctx.schema, value, ctx) : typeof tagObj?.nodeClass?.from === "function" ? tagObj.nodeClass.from(ctx.schema, value, ctx) : new Scalar(value);
    if (tagName)
      node.tag = tagName;
    else if (!tagObj.default)
      node.tag = tagObj.tag;
    if (ref)
      ref.node = node;
    return node;
  }

  // node_modules/yaml/browser/dist/nodes/Collection.js
  function collectionFromPath(schema4, path, value) {
    let v = value;
    for (let i = path.length - 1; i >= 0; --i) {
      const k = path[i];
      if (typeof k === "number" && Number.isInteger(k) && k >= 0) {
        const a = [];
        a[k] = v;
        v = a;
      } else {
        v = /* @__PURE__ */ new Map([[k, v]]);
      }
    }
    return createNode(v, void 0, {
      aliasDuplicateObjects: false,
      keepUndefined: false,
      onAnchor: () => {
        throw new Error("This should not happen, please report a bug.");
      },
      schema: schema4,
      sourceObjects: /* @__PURE__ */ new Map()
    });
  }
  var isEmptyPath = (path) => path == null || typeof path === "object" && !!path[Symbol.iterator]().next().done;
  var Collection = class extends NodeBase {
    constructor(type, schema4) {
      super(type);
      Object.defineProperty(this, "schema", {
        value: schema4,
        configurable: true,
        enumerable: false,
        writable: true
      });
    }
    /**
     * Create a copy of this collection.
     *
     * @param schema - If defined, overwrites the original's schema
     */
    clone(schema4) {
      const copy = Object.create(Object.getPrototypeOf(this), Object.getOwnPropertyDescriptors(this));
      if (schema4)
        copy.schema = schema4;
      copy.items = copy.items.map((it) => isNode(it) || isPair(it) ? it.clone(schema4) : it);
      if (this.range)
        copy.range = this.range.slice();
      return copy;
    }
    /**
     * Adds a value to the collection. For `!!map` and `!!omap` the value must
     * be a Pair instance or a `{ key, value }` object, which may not have a key
     * that already exists in the map.
     */
    addIn(path, value) {
      if (isEmptyPath(path))
        this.add(value);
      else {
        const [key, ...rest] = path;
        const node = this.get(key, true);
        if (isCollection(node))
          node.addIn(rest, value);
        else if (node === void 0 && this.schema)
          this.set(key, collectionFromPath(this.schema, rest, value));
        else
          throw new Error(`Expected YAML collection at ${key}. Remaining path: ${rest}`);
      }
    }
    /**
     * Removes a value from the collection.
     * @returns `true` if the item was found and removed.
     */
    deleteIn(path) {
      const [key, ...rest] = path;
      if (rest.length === 0)
        return this.delete(key);
      const node = this.get(key, true);
      if (isCollection(node))
        return node.deleteIn(rest);
      else
        throw new Error(`Expected YAML collection at ${key}. Remaining path: ${rest}`);
    }
    /**
     * Returns item at `key`, or `undefined` if not found. By default unwraps
     * scalar values from their surrounding node; to disable set `keepScalar` to
     * `true` (collections are always returned intact).
     */
    getIn(path, keepScalar) {
      const [key, ...rest] = path;
      const node = this.get(key, true);
      if (rest.length === 0)
        return !keepScalar && isScalar(node) ? node.value : node;
      else
        return isCollection(node) ? node.getIn(rest, keepScalar) : void 0;
    }
    hasAllNullValues(allowScalar) {
      return this.items.every((node) => {
        if (!isPair(node))
          return false;
        const n = node.value;
        return n == null || allowScalar && isScalar(n) && n.value == null && !n.commentBefore && !n.comment && !n.tag;
      });
    }
    /**
     * Checks if the collection includes a value with the key `key`.
     */
    hasIn(path) {
      const [key, ...rest] = path;
      if (rest.length === 0)
        return this.has(key);
      const node = this.get(key, true);
      return isCollection(node) ? node.hasIn(rest) : false;
    }
    /**
     * Sets a value in this collection. For `!!set`, `value` needs to be a
     * boolean to add/remove the item from the set.
     */
    setIn(path, value) {
      const [key, ...rest] = path;
      if (rest.length === 0) {
        this.set(key, value);
      } else {
        const node = this.get(key, true);
        if (isCollection(node))
          node.setIn(rest, value);
        else if (node === void 0 && this.schema)
          this.set(key, collectionFromPath(this.schema, rest, value));
        else
          throw new Error(`Expected YAML collection at ${key}. Remaining path: ${rest}`);
      }
    }
  };

  // node_modules/yaml/browser/dist/stringify/stringifyComment.js
  var stringifyComment = (str) => str.replace(/^(?!$)(?: $)?/gm, "#");
  function indentComment(comment, indent) {
    if (/^\n+$/.test(comment))
      return comment.substring(1);
    return indent ? comment.replace(/^(?! *$)/gm, indent) : comment;
  }
  var lineComment = (str, indent, comment) => str.endsWith("\n") ? indentComment(comment, indent) : comment.includes("\n") ? "\n" + indentComment(comment, indent) : (str.endsWith(" ") ? "" : " ") + comment;

  // node_modules/yaml/browser/dist/stringify/foldFlowLines.js
  var FOLD_FLOW = "flow";
  var FOLD_BLOCK = "block";
  var FOLD_QUOTED = "quoted";
  function foldFlowLines(text, indent, mode = "flow", { indentAtStart, lineWidth = 80, minContentWidth = 20, onFold, onOverflow } = {}) {
    if (!lineWidth || lineWidth < 0)
      return text;
    if (lineWidth < minContentWidth)
      minContentWidth = 0;
    const endStep = Math.max(1 + minContentWidth, 1 + lineWidth - indent.length);
    if (text.length <= endStep)
      return text;
    const folds = [];
    const escapedFolds = {};
    let end = lineWidth - indent.length;
    if (typeof indentAtStart === "number") {
      if (indentAtStart > lineWidth - Math.max(2, minContentWidth))
        folds.push(0);
      else
        end = lineWidth - indentAtStart;
    }
    let split = void 0;
    let prev = void 0;
    let overflow = false;
    let i = -1;
    let escStart = -1;
    let escEnd = -1;
    if (mode === FOLD_BLOCK) {
      i = consumeMoreIndentedLines(text, i, indent.length);
      if (i !== -1)
        end = i + endStep;
    }
    for (let ch; ch = text[i += 1]; ) {
      if (mode === FOLD_QUOTED && ch === "\\") {
        escStart = i;
        switch (text[i + 1]) {
          case "x":
            i += 3;
            break;
          case "u":
            i += 5;
            break;
          case "U":
            i += 9;
            break;
          default:
            i += 1;
        }
        escEnd = i;
      }
      if (ch === "\n") {
        if (mode === FOLD_BLOCK)
          i = consumeMoreIndentedLines(text, i, indent.length);
        end = i + indent.length + endStep;
        split = void 0;
      } else {
        if (ch === " " && prev && prev !== " " && prev !== "\n" && prev !== "	") {
          const next = text[i + 1];
          if (next && next !== " " && next !== "\n" && next !== "	")
            split = i;
        }
        if (i >= end) {
          if (split) {
            folds.push(split);
            end = split + endStep;
            split = void 0;
          } else if (mode === FOLD_QUOTED) {
            while (prev === " " || prev === "	") {
              prev = ch;
              ch = text[i += 1];
              overflow = true;
            }
            const j = i > escEnd + 1 ? i - 2 : escStart - 1;
            if (escapedFolds[j])
              return text;
            folds.push(j);
            escapedFolds[j] = true;
            end = j + endStep;
            split = void 0;
          } else {
            overflow = true;
          }
        }
      }
      prev = ch;
    }
    if (overflow && onOverflow)
      onOverflow();
    if (folds.length === 0)
      return text;
    if (onFold)
      onFold();
    let res = text.slice(0, folds[0]);
    for (let i2 = 0; i2 < folds.length; ++i2) {
      const fold = folds[i2];
      const end2 = folds[i2 + 1] || text.length;
      if (fold === 0)
        res = `
${indent}${text.slice(0, end2)}`;
      else {
        if (mode === FOLD_QUOTED && escapedFolds[fold])
          res += `${text[fold]}\\`;
        res += `
${indent}${text.slice(fold + 1, end2)}`;
      }
    }
    return res;
  }
  function consumeMoreIndentedLines(text, i, indent) {
    let end = i;
    let start = i + 1;
    let ch = text[start];
    while (ch === " " || ch === "	") {
      if (i < start + indent) {
        ch = text[++i];
      } else {
        do {
          ch = text[++i];
        } while (ch && ch !== "\n");
        end = i;
        start = i + 1;
        ch = text[start];
      }
    }
    return end;
  }

  // node_modules/yaml/browser/dist/stringify/stringifyString.js
  var getFoldOptions = (ctx, isBlock2) => ({
    indentAtStart: isBlock2 ? ctx.indent.length : ctx.indentAtStart,
    lineWidth: ctx.options.lineWidth,
    minContentWidth: ctx.options.minContentWidth
  });
  var containsDocumentMarker = (str) => /^(%|---|\.\.\.)/m.test(str);
  function lineLengthOverLimit(str, lineWidth, indentLength) {
    if (!lineWidth || lineWidth < 0)
      return false;
    const limit = lineWidth - indentLength;
    const strLen = str.length;
    if (strLen <= limit)
      return false;
    for (let i = 0, start = 0; i < strLen; ++i) {
      if (str[i] === "\n") {
        if (i - start > limit)
          return true;
        start = i + 1;
        if (strLen - start <= limit)
          return false;
      }
    }
    return true;
  }
  function doubleQuotedString(value, ctx) {
    const json = JSON.stringify(value);
    if (ctx.options.doubleQuotedAsJSON)
      return json;
    const { implicitKey } = ctx;
    const minMultiLineLength = ctx.options.doubleQuotedMinMultiLineLength;
    const indent = ctx.indent || (containsDocumentMarker(value) ? "  " : "");
    let str = "";
    let start = 0;
    for (let i = 0, ch = json[i]; ch; ch = json[++i]) {
      if (ch === " " && json[i + 1] === "\\" && json[i + 2] === "n") {
        str += json.slice(start, i) + "\\ ";
        i += 1;
        start = i;
        ch = "\\";
      }
      if (ch === "\\")
        switch (json[i + 1]) {
          case "u":
            {
              str += json.slice(start, i);
              const code = json.substr(i + 2, 4);
              switch (code) {
                case "0000":
                  str += "\\0";
                  break;
                case "0007":
                  str += "\\a";
                  break;
                case "000b":
                  str += "\\v";
                  break;
                case "001b":
                  str += "\\e";
                  break;
                case "0085":
                  str += "\\N";
                  break;
                case "00a0":
                  str += "\\_";
                  break;
                case "2028":
                  str += "\\L";
                  break;
                case "2029":
                  str += "\\P";
                  break;
                default:
                  if (code.substr(0, 2) === "00")
                    str += "\\x" + code.substr(2);
                  else
                    str += json.substr(i, 6);
              }
              i += 5;
              start = i + 1;
            }
            break;
          case "n":
            if (implicitKey || json[i + 2] === '"' || json.length < minMultiLineLength) {
              i += 1;
            } else {
              str += json.slice(start, i) + "\n\n";
              while (json[i + 2] === "\\" && json[i + 3] === "n" && json[i + 4] !== '"') {
                str += "\n";
                i += 2;
              }
              str += indent;
              if (json[i + 2] === " ")
                str += "\\";
              i += 1;
              start = i + 1;
            }
            break;
          default:
            i += 1;
        }
    }
    str = start ? str + json.slice(start) : json;
    return implicitKey ? str : foldFlowLines(str, indent, FOLD_QUOTED, getFoldOptions(ctx, false));
  }
  function singleQuotedString(value, ctx) {
    if (ctx.options.singleQuote === false || ctx.implicitKey && value.includes("\n") || /[ \t]\n|\n[ \t]/.test(value))
      return doubleQuotedString(value, ctx);
    const indent = ctx.indent || (containsDocumentMarker(value) ? "  " : "");
    const res = "'" + value.replace(/'/g, "''").replace(/\n+/g, `$&
${indent}`) + "'";
    return ctx.implicitKey ? res : foldFlowLines(res, indent, FOLD_FLOW, getFoldOptions(ctx, false));
  }
  function quotedString(value, ctx) {
    const { singleQuote } = ctx.options;
    let qs;
    if (singleQuote === false)
      qs = doubleQuotedString;
    else {
      const hasDouble = value.includes('"');
      const hasSingle = value.includes("'");
      if (hasDouble && !hasSingle)
        qs = singleQuotedString;
      else if (hasSingle && !hasDouble)
        qs = doubleQuotedString;
      else
        qs = singleQuote ? singleQuotedString : doubleQuotedString;
    }
    return qs(value, ctx);
  }
  var blockEndNewlines;
  try {
    blockEndNewlines = new RegExp("(^|(?<!\n))\n+(?!\n|$)", "g");
  } catch {
    blockEndNewlines = /\n+(?!\n|$)/g;
  }
  function blockString({ comment, type, value }, ctx, onComment, onChompKeep) {
    const { blockQuote, commentString, lineWidth } = ctx.options;
    if (!blockQuote || /\n[\t ]+$/.test(value)) {
      return quotedString(value, ctx);
    }
    const indent = ctx.indent || (ctx.forceBlockIndent || containsDocumentMarker(value) ? "  " : "");
    const literal = blockQuote === "literal" ? true : blockQuote === "folded" || type === Scalar.BLOCK_FOLDED ? false : type === Scalar.BLOCK_LITERAL ? true : !lineLengthOverLimit(value, lineWidth, indent.length);
    if (!value)
      return literal ? "|\n" : ">\n";
    let chomp;
    let endStart;
    for (endStart = value.length; endStart > 0; --endStart) {
      const ch = value[endStart - 1];
      if (ch !== "\n" && ch !== "	" && ch !== " ")
        break;
    }
    let end = value.substring(endStart);
    const endNlPos = end.indexOf("\n");
    if (endNlPos === -1) {
      chomp = "-";
    } else if (value === end || endNlPos !== end.length - 1) {
      chomp = "+";
      if (onChompKeep)
        onChompKeep();
    } else {
      chomp = "";
    }
    if (end) {
      value = value.slice(0, -end.length);
      if (end[end.length - 1] === "\n")
        end = end.slice(0, -1);
      end = end.replace(blockEndNewlines, `$&${indent}`);
    }
    let startWithSpace = false;
    let startEnd;
    let startNlPos = -1;
    for (startEnd = 0; startEnd < value.length; ++startEnd) {
      const ch = value[startEnd];
      if (ch === " ")
        startWithSpace = true;
      else if (ch === "\n")
        startNlPos = startEnd;
      else
        break;
    }
    let start = value.substring(0, startNlPos < startEnd ? startNlPos + 1 : startEnd);
    if (start) {
      value = value.substring(start.length);
      start = start.replace(/\n+/g, `$&${indent}`);
    }
    const indentSize = indent ? "2" : "1";
    let header = (startWithSpace ? indentSize : "") + chomp;
    if (comment) {
      header += " " + commentString(comment.replace(/ ?[\r\n]+/g, " "));
      if (onComment)
        onComment();
    }
    if (!literal) {
      const foldedValue = value.replace(/\n+/g, "\n$&").replace(/(?:^|\n)([\t ].*)(?:([\n\t ]*)\n(?![\n\t ]))?/g, "$1$2").replace(/\n+/g, `$&${indent}`);
      let literalFallback = false;
      const foldOptions = getFoldOptions(ctx, true);
      if (blockQuote !== "folded" && type !== Scalar.BLOCK_FOLDED) {
        foldOptions.onOverflow = () => {
          literalFallback = true;
        };
      }
      const body = foldFlowLines(`${start}${foldedValue}${end}`, indent, FOLD_BLOCK, foldOptions);
      if (!literalFallback)
        return `>${header}
${indent}${body}`;
    }
    value = value.replace(/\n+/g, `$&${indent}`);
    return `|${header}
${indent}${start}${value}${end}`;
  }
  function plainString(item, ctx, onComment, onChompKeep) {
    const { type, value } = item;
    const { actualString, implicitKey, indent, indentStep, inFlow } = ctx;
    if (implicitKey && value.includes("\n") || inFlow && /[[\]{},]/.test(value)) {
      return quotedString(value, ctx);
    }
    if (/^[\n\t ,[\]{}#&*!|>'"%@`]|^[?-]$|^[?-][ \t]|[\n:][ \t]|[ \t]\n|[\n\t ]#|[\n\t :]$/.test(value)) {
      return implicitKey || inFlow || !value.includes("\n") ? quotedString(value, ctx) : blockString(item, ctx, onComment, onChompKeep);
    }
    if (!implicitKey && !inFlow && type !== Scalar.PLAIN && value.includes("\n")) {
      return blockString(item, ctx, onComment, onChompKeep);
    }
    if (containsDocumentMarker(value)) {
      if (indent === "") {
        ctx.forceBlockIndent = true;
        return blockString(item, ctx, onComment, onChompKeep);
      } else if (implicitKey && indent === indentStep) {
        return quotedString(value, ctx);
      }
    }
    const str = value.replace(/\n+/g, `$&
${indent}`);
    if (actualString) {
      const test = (tag) => tag.default && tag.tag !== "tag:yaml.org,2002:str" && tag.test?.test(str);
      const { compat, tags } = ctx.doc.schema;
      if (tags.some(test) || compat?.some(test))
        return quotedString(value, ctx);
    }
    return implicitKey ? str : foldFlowLines(str, indent, FOLD_FLOW, getFoldOptions(ctx, false));
  }
  function stringifyString(item, ctx, onComment, onChompKeep) {
    const { implicitKey, inFlow } = ctx;
    const ss = typeof item.value === "string" ? item : Object.assign({}, item, { value: String(item.value) });
    let { type } = item;
    if (type !== Scalar.QUOTE_DOUBLE) {
      if (/[\x00-\x08\x0b-\x1f\x7f-\x9f\u{D800}-\u{DFFF}]/u.test(ss.value))
        type = Scalar.QUOTE_DOUBLE;
    }
    const _stringify = (_type) => {
      switch (_type) {
        case Scalar.BLOCK_FOLDED:
        case Scalar.BLOCK_LITERAL:
          return implicitKey || inFlow ? quotedString(ss.value, ctx) : blockString(ss, ctx, onComment, onChompKeep);
        case Scalar.QUOTE_DOUBLE:
          return doubleQuotedString(ss.value, ctx);
        case Scalar.QUOTE_SINGLE:
          return singleQuotedString(ss.value, ctx);
        case Scalar.PLAIN:
          return plainString(ss, ctx, onComment, onChompKeep);
        default:
          return null;
      }
    };
    let res = _stringify(type);
    if (res === null) {
      const { defaultKeyType, defaultStringType } = ctx.options;
      const t = implicitKey && defaultKeyType || defaultStringType;
      res = _stringify(t);
      if (res === null)
        throw new Error(`Unsupported default string type ${t}`);
    }
    return res;
  }

  // node_modules/yaml/browser/dist/stringify/stringify.js
  function createStringifyContext(doc, options) {
    const opt = Object.assign({
      blockQuote: true,
      commentString: stringifyComment,
      defaultKeyType: null,
      defaultStringType: "PLAIN",
      directives: null,
      doubleQuotedAsJSON: false,
      doubleQuotedMinMultiLineLength: 40,
      falseStr: "false",
      flowCollectionPadding: true,
      indentSeq: true,
      lineWidth: 80,
      minContentWidth: 20,
      nullStr: "null",
      simpleKeys: false,
      singleQuote: null,
      trailingComma: false,
      trueStr: "true",
      verifyAliasOrder: true
    }, doc.schema.toStringOptions, options);
    let inFlow;
    switch (opt.collectionStyle) {
      case "block":
        inFlow = false;
        break;
      case "flow":
        inFlow = true;
        break;
      default:
        inFlow = null;
    }
    return {
      anchors: /* @__PURE__ */ new Set(),
      doc,
      flowCollectionPadding: opt.flowCollectionPadding ? " " : "",
      indent: "",
      indentStep: typeof opt.indent === "number" ? " ".repeat(opt.indent) : "  ",
      inFlow,
      options: opt
    };
  }
  function getTagObject(tags, item) {
    if (item.tag) {
      const match = tags.filter((t) => t.tag === item.tag);
      if (match.length > 0)
        return match.find((t) => t.format === item.format) ?? match[0];
    }
    let tagObj = void 0;
    let obj;
    if (isScalar(item)) {
      obj = item.value;
      let match = tags.filter((t) => t.identify?.(obj));
      if (match.length > 1) {
        const testMatch = match.filter((t) => t.test);
        if (testMatch.length > 0)
          match = testMatch;
      }
      tagObj = match.find((t) => t.format === item.format) ?? match.find((t) => !t.format);
    } else {
      obj = item;
      tagObj = tags.find((t) => t.nodeClass && obj instanceof t.nodeClass);
    }
    if (!tagObj) {
      const name2 = obj?.constructor?.name ?? (obj === null ? "null" : typeof obj);
      throw new Error(`Tag not resolved for ${name2} value`);
    }
    return tagObj;
  }
  function stringifyProps(node, tagObj, { anchors, doc }) {
    if (!doc.directives)
      return "";
    const props = [];
    const anchor = (isScalar(node) || isCollection(node)) && node.anchor;
    if (anchor && anchorIsValid(anchor)) {
      anchors.add(anchor);
      props.push(`&${anchor}`);
    }
    const tag = node.tag ?? (tagObj.default ? null : tagObj.tag);
    if (tag)
      props.push(doc.directives.tagString(tag));
    return props.join(" ");
  }
  function stringify(item, ctx, onComment, onChompKeep) {
    if (isPair(item))
      return item.toString(ctx, onComment, onChompKeep);
    if (isAlias(item)) {
      if (ctx.doc.directives)
        return item.toString(ctx);
      if (ctx.resolvedAliases?.has(item)) {
        throw new TypeError(`Cannot stringify circular structure without alias nodes`);
      } else {
        if (ctx.resolvedAliases)
          ctx.resolvedAliases.add(item);
        else
          ctx.resolvedAliases = /* @__PURE__ */ new Set([item]);
        item = item.resolve(ctx.doc);
      }
    }
    let tagObj = void 0;
    const node = isNode(item) ? item : ctx.doc.createNode(item, { onTagObj: (o) => tagObj = o });
    tagObj ?? (tagObj = getTagObject(ctx.doc.schema.tags, node));
    const props = stringifyProps(node, tagObj, ctx);
    if (props.length > 0)
      ctx.indentAtStart = (ctx.indentAtStart ?? 0) + props.length + 1;
    const str = typeof tagObj.stringify === "function" ? tagObj.stringify(node, ctx, onComment, onChompKeep) : isScalar(node) ? stringifyString(node, ctx, onComment, onChompKeep) : node.toString(ctx, onComment, onChompKeep);
    if (!props)
      return str;
    return isScalar(node) || str[0] === "{" || str[0] === "[" ? `${props} ${str}` : `${props}
${ctx.indent}${str}`;
  }

  // node_modules/yaml/browser/dist/stringify/stringifyPair.js
  function stringifyPair({ key, value }, ctx, onComment, onChompKeep) {
    const { allNullValues, doc, indent, indentStep, options: { commentString, indentSeq, simpleKeys } } = ctx;
    let keyComment = isNode(key) && key.comment || null;
    if (simpleKeys) {
      if (keyComment) {
        throw new Error("With simple keys, key nodes cannot have comments");
      }
      if (isCollection(key) || !isNode(key) && typeof key === "object") {
        const msg = "With simple keys, collection cannot be used as a key value";
        throw new Error(msg);
      }
    }
    let explicitKey = !simpleKeys && (!key || keyComment && value == null && !ctx.inFlow || isCollection(key) || (isScalar(key) ? key.type === Scalar.BLOCK_FOLDED || key.type === Scalar.BLOCK_LITERAL : typeof key === "object"));
    ctx = Object.assign({}, ctx, {
      allNullValues: false,
      implicitKey: !explicitKey && (simpleKeys || !allNullValues),
      indent: indent + indentStep
    });
    let keyCommentDone = false;
    let chompKeep = false;
    let str = stringify(key, ctx, () => keyCommentDone = true, () => chompKeep = true);
    if (!explicitKey && !ctx.inFlow && str.length > 1024) {
      if (simpleKeys)
        throw new Error("With simple keys, single line scalar must not span more than 1024 characters");
      explicitKey = true;
    }
    if (ctx.inFlow) {
      if (allNullValues || value == null) {
        if (keyCommentDone && onComment)
          onComment();
        return str === "" ? "?" : explicitKey ? `? ${str}` : str;
      }
    } else if (allNullValues && !simpleKeys || value == null && explicitKey) {
      str = `? ${str}`;
      if (keyComment && !keyCommentDone) {
        str += lineComment(str, ctx.indent, commentString(keyComment));
      } else if (chompKeep && onChompKeep)
        onChompKeep();
      return str;
    }
    if (keyCommentDone)
      keyComment = null;
    if (explicitKey) {
      if (keyComment)
        str += lineComment(str, ctx.indent, commentString(keyComment));
      str = `? ${str}
${indent}:`;
    } else {
      str = `${str}:`;
      if (keyComment)
        str += lineComment(str, ctx.indent, commentString(keyComment));
    }
    let vsb, vcb, valueComment;
    if (isNode(value)) {
      vsb = !!value.spaceBefore;
      vcb = value.commentBefore;
      valueComment = value.comment;
    } else {
      vsb = false;
      vcb = null;
      valueComment = null;
      if (value && typeof value === "object")
        value = doc.createNode(value);
    }
    ctx.implicitKey = false;
    if (!explicitKey && !keyComment && isScalar(value))
      ctx.indentAtStart = str.length + 1;
    chompKeep = false;
    if (!indentSeq && indentStep.length >= 2 && !ctx.inFlow && !explicitKey && isSeq(value) && !value.flow && !value.tag && !value.anchor) {
      ctx.indent = ctx.indent.substring(2);
    }
    let valueCommentDone = false;
    const valueStr = stringify(value, ctx, () => valueCommentDone = true, () => chompKeep = true);
    let ws = " ";
    if (keyComment || vsb || vcb) {
      ws = vsb ? "\n" : "";
      if (vcb) {
        const cs = commentString(vcb);
        ws += `
${indentComment(cs, ctx.indent)}`;
      }
      if (valueStr === "" && !ctx.inFlow) {
        if (ws === "\n" && valueComment)
          ws = "\n\n";
      } else {
        ws += `
${ctx.indent}`;
      }
    } else if (!explicitKey && isCollection(value)) {
      const vs0 = valueStr[0];
      const nl0 = valueStr.indexOf("\n");
      const hasNewline = nl0 !== -1;
      const flow = ctx.inFlow ?? value.flow ?? value.items.length === 0;
      if (hasNewline || !flow) {
        let hasPropsLine = false;
        if (hasNewline && (vs0 === "&" || vs0 === "!")) {
          let sp0 = valueStr.indexOf(" ");
          if (vs0 === "&" && sp0 !== -1 && sp0 < nl0 && valueStr[sp0 + 1] === "!") {
            sp0 = valueStr.indexOf(" ", sp0 + 1);
          }
          if (sp0 === -1 || nl0 < sp0)
            hasPropsLine = true;
        }
        if (!hasPropsLine)
          ws = `
${ctx.indent}`;
      }
    } else if (valueStr === "" || valueStr[0] === "\n") {
      ws = "";
    }
    str += ws + valueStr;
    if (ctx.inFlow) {
      if (valueCommentDone && onComment)
        onComment();
    } else if (valueComment && !valueCommentDone) {
      str += lineComment(str, ctx.indent, commentString(valueComment));
    } else if (chompKeep && onChompKeep) {
      onChompKeep();
    }
    return str;
  }

  // node_modules/yaml/browser/dist/log.js
  function warn(logLevel, warning) {
    if (logLevel === "debug" || logLevel === "warn") {
      console.warn(warning);
    }
  }

  // node_modules/yaml/browser/dist/schema/yaml-1.1/merge.js
  var MERGE_KEY = "<<";
  var merge = {
    identify: (value) => value === MERGE_KEY || typeof value === "symbol" && value.description === MERGE_KEY,
    default: "key",
    tag: "tag:yaml.org,2002:merge",
    test: /^<<$/,
    resolve: () => Object.assign(new Scalar(Symbol(MERGE_KEY)), {
      addToJSMap: addMergeToJSMap
    }),
    stringify: () => MERGE_KEY
  };
  var isMergeKey = (ctx, key) => (merge.identify(key) || isScalar(key) && (!key.type || key.type === Scalar.PLAIN) && merge.identify(key.value)) && ctx?.doc.schema.tags.some((tag) => tag.tag === merge.tag && tag.default);
  function addMergeToJSMap(ctx, map2, value) {
    const source = resolveAliasValue(ctx, value);
    if (isSeq(source))
      for (const it of source.items)
        mergeValue(ctx, map2, it);
    else if (Array.isArray(source))
      for (const it of source)
        mergeValue(ctx, map2, it);
    else
      mergeValue(ctx, map2, source);
  }
  function mergeValue(ctx, map2, value) {
    const source = resolveAliasValue(ctx, value);
    if (!isMap(source))
      throw new Error("Merge sources must be maps or map aliases");
    const srcMap = source.toJSON(null, ctx, Map);
    for (const [key, value2] of srcMap) {
      if (map2 instanceof Map) {
        if (!map2.has(key))
          map2.set(key, value2);
      } else if (map2 instanceof Set) {
        map2.add(key);
      } else if (!Object.prototype.hasOwnProperty.call(map2, key)) {
        Object.defineProperty(map2, key, {
          value: value2,
          writable: true,
          enumerable: true,
          configurable: true
        });
      }
    }
    return map2;
  }
  function resolveAliasValue(ctx, value) {
    return ctx && isAlias(value) ? value.resolve(ctx.doc, ctx) : value;
  }

  // node_modules/yaml/browser/dist/nodes/addPairToJSMap.js
  function addPairToJSMap(ctx, map2, { key, value }) {
    if (isNode(key) && key.addToJSMap)
      key.addToJSMap(ctx, map2, value);
    else if (isMergeKey(ctx, key))
      addMergeToJSMap(ctx, map2, value);
    else {
      const jsKey = toJS(key, "", ctx);
      if (map2 instanceof Map) {
        map2.set(jsKey, toJS(value, jsKey, ctx));
      } else if (map2 instanceof Set) {
        map2.add(jsKey);
      } else {
        const stringKey = stringifyKey(key, jsKey, ctx);
        const jsValue = toJS(value, stringKey, ctx);
        if (stringKey in map2)
          Object.defineProperty(map2, stringKey, {
            value: jsValue,
            writable: true,
            enumerable: true,
            configurable: true
          });
        else
          map2[stringKey] = jsValue;
      }
    }
    return map2;
  }
  function stringifyKey(key, jsKey, ctx) {
    if (jsKey === null)
      return "";
    if (typeof jsKey !== "object")
      return String(jsKey);
    if (isNode(key) && ctx?.doc) {
      const strCtx = createStringifyContext(ctx.doc, {});
      strCtx.anchors = /* @__PURE__ */ new Set();
      for (const node of ctx.anchors.keys())
        strCtx.anchors.add(node.anchor);
      strCtx.inFlow = true;
      strCtx.inStringifyKey = true;
      const strKey = key.toString(strCtx);
      if (!ctx.mapKeyWarned) {
        let jsonStr = JSON.stringify(strKey);
        if (jsonStr.length > 40)
          jsonStr = jsonStr.substring(0, 36) + '..."';
        warn(ctx.doc.options.logLevel, `Keys with collection values will be stringified due to JS Object restrictions: ${jsonStr}. Set mapAsMap: true to use object keys.`);
        ctx.mapKeyWarned = true;
      }
      return strKey;
    }
    return JSON.stringify(jsKey);
  }

  // node_modules/yaml/browser/dist/nodes/Pair.js
  function createPair(key, value, ctx) {
    const k = createNode(key, void 0, ctx);
    const v = createNode(value, void 0, ctx);
    return new Pair(k, v);
  }
  var Pair = class _Pair {
    constructor(key, value = null) {
      Object.defineProperty(this, NODE_TYPE, { value: PAIR });
      this.key = key;
      this.value = value;
    }
    clone(schema4) {
      let { key, value } = this;
      if (isNode(key))
        key = key.clone(schema4);
      if (isNode(value))
        value = value.clone(schema4);
      return new _Pair(key, value);
    }
    toJSON(_, ctx) {
      const pair = ctx?.mapAsMap ? /* @__PURE__ */ new Map() : {};
      return addPairToJSMap(ctx, pair, this);
    }
    toString(ctx, onComment, onChompKeep) {
      return ctx?.doc ? stringifyPair(this, ctx, onComment, onChompKeep) : JSON.stringify(this);
    }
  };

  // node_modules/yaml/browser/dist/stringify/stringifyCollection.js
  function stringifyCollection(collection, ctx, options) {
    const flow = ctx.inFlow ?? collection.flow;
    const stringify4 = flow ? stringifyFlowCollection : stringifyBlockCollection;
    return stringify4(collection, ctx, options);
  }
  function stringifyBlockCollection({ comment, items }, ctx, { blockItemPrefix, flowChars, itemIndent, onChompKeep, onComment }) {
    const { indent, options: { commentString } } = ctx;
    const itemCtx = Object.assign({}, ctx, { indent: itemIndent, type: null });
    let chompKeep = false;
    const lines = [];
    for (let i = 0; i < items.length; ++i) {
      const item = items[i];
      let comment2 = null;
      if (isNode(item)) {
        if (!chompKeep && item.spaceBefore)
          lines.push("");
        addCommentBefore(ctx, lines, item.commentBefore, chompKeep);
        if (item.comment)
          comment2 = item.comment;
      } else if (isPair(item)) {
        const ik = isNode(item.key) ? item.key : null;
        if (ik) {
          if (!chompKeep && ik.spaceBefore)
            lines.push("");
          addCommentBefore(ctx, lines, ik.commentBefore, chompKeep);
        }
      }
      chompKeep = false;
      let str2 = stringify(item, itemCtx, () => comment2 = null, () => chompKeep = true);
      if (comment2)
        str2 += lineComment(str2, itemIndent, commentString(comment2));
      if (chompKeep && comment2)
        chompKeep = false;
      lines.push(blockItemPrefix + str2);
    }
    let str;
    if (lines.length === 0) {
      str = flowChars.start + flowChars.end;
    } else {
      str = lines[0];
      for (let i = 1; i < lines.length; ++i) {
        const line = lines[i];
        str += line ? `
${indent}${line}` : "\n";
      }
    }
    if (comment) {
      str += "\n" + indentComment(commentString(comment), indent);
      if (onComment)
        onComment();
    } else if (chompKeep && onChompKeep)
      onChompKeep();
    return str;
  }
  function stringifyFlowCollection({ items }, ctx, { flowChars, itemIndent }) {
    const { indent, indentStep, flowCollectionPadding: fcPadding, options: { commentString } } = ctx;
    itemIndent += indentStep;
    const itemCtx = Object.assign({}, ctx, {
      indent: itemIndent,
      inFlow: true,
      type: null
    });
    let reqNewline = false;
    let linesAtValue = 0;
    const lines = [];
    for (let i = 0; i < items.length; ++i) {
      const item = items[i];
      let comment = null;
      if (isNode(item)) {
        if (item.spaceBefore)
          lines.push("");
        addCommentBefore(ctx, lines, item.commentBefore, false);
        if (item.comment)
          comment = item.comment;
      } else if (isPair(item)) {
        const ik = isNode(item.key) ? item.key : null;
        if (ik) {
          if (ik.spaceBefore)
            lines.push("");
          addCommentBefore(ctx, lines, ik.commentBefore, false);
          if (ik.comment)
            reqNewline = true;
        }
        const iv = isNode(item.value) ? item.value : null;
        if (iv) {
          if (iv.comment)
            comment = iv.comment;
          if (iv.commentBefore)
            reqNewline = true;
        } else if (item.value == null && ik?.comment) {
          comment = ik.comment;
        }
      }
      if (comment)
        reqNewline = true;
      let str = stringify(item, itemCtx, () => comment = null);
      reqNewline || (reqNewline = lines.length > linesAtValue || str.includes("\n"));
      if (i < items.length - 1) {
        str += ",";
      } else if (ctx.options.trailingComma) {
        if (ctx.options.lineWidth > 0) {
          reqNewline || (reqNewline = lines.reduce((sum, line) => sum + line.length + 2, 2) + (str.length + 2) > ctx.options.lineWidth);
        }
        if (reqNewline) {
          str += ",";
        }
      }
      if (comment)
        str += lineComment(str, itemIndent, commentString(comment));
      lines.push(str);
      linesAtValue = lines.length;
    }
    const { start, end } = flowChars;
    if (lines.length === 0) {
      return start + end;
    } else {
      if (!reqNewline) {
        const len = lines.reduce((sum, line) => sum + line.length + 2, 2);
        reqNewline = ctx.options.lineWidth > 0 && len > ctx.options.lineWidth;
      }
      if (reqNewline) {
        let str = start;
        for (const line of lines)
          str += line ? `
${indentStep}${indent}${line}` : "\n";
        return `${str}
${indent}${end}`;
      } else {
        return `${start}${fcPadding}${lines.join(" ")}${fcPadding}${end}`;
      }
    }
  }
  function addCommentBefore({ indent, options: { commentString } }, lines, comment, chompKeep) {
    if (comment && chompKeep)
      comment = comment.replace(/^\n+/, "");
    if (comment) {
      const ic = indentComment(commentString(comment), indent);
      lines.push(ic.trimStart());
    }
  }

  // node_modules/yaml/browser/dist/nodes/YAMLMap.js
  function findPair(items, key) {
    const k = isScalar(key) ? key.value : key;
    for (const it of items) {
      if (isPair(it)) {
        if (it.key === key || it.key === k)
          return it;
        if (isScalar(it.key) && it.key.value === k)
          return it;
      }
    }
    return void 0;
  }
  var YAMLMap = class extends Collection {
    static get tagName() {
      return "tag:yaml.org,2002:map";
    }
    constructor(schema4) {
      super(MAP, schema4);
      this.items = [];
    }
    /**
     * A generic collection parsing method that can be extended
     * to other node classes that inherit from YAMLMap
     */
    static from(schema4, obj, ctx) {
      const { keepUndefined, replacer } = ctx;
      const map2 = new this(schema4);
      const add = (key, value) => {
        if (typeof replacer === "function")
          value = replacer.call(obj, key, value);
        else if (Array.isArray(replacer) && !replacer.includes(key))
          return;
        if (value !== void 0 || keepUndefined)
          map2.items.push(createPair(key, value, ctx));
      };
      if (obj instanceof Map) {
        for (const [key, value] of obj)
          add(key, value);
      } else if (obj && typeof obj === "object") {
        for (const key of Object.keys(obj))
          add(key, obj[key]);
      }
      if (typeof schema4.sortMapEntries === "function") {
        map2.items.sort(schema4.sortMapEntries);
      }
      return map2;
    }
    /**
     * Adds a value to the collection.
     *
     * @param overwrite - If not set `true`, using a key that is already in the
     *   collection will throw. Otherwise, overwrites the previous value.
     */
    add(pair, overwrite) {
      let _pair;
      if (isPair(pair))
        _pair = pair;
      else if (!pair || typeof pair !== "object" || !("key" in pair)) {
        _pair = new Pair(pair, pair?.value);
      } else
        _pair = new Pair(pair.key, pair.value);
      const prev = findPair(this.items, _pair.key);
      const sortEntries = this.schema?.sortMapEntries;
      if (prev) {
        if (!overwrite)
          throw new Error(`Key ${_pair.key} already set`);
        if (isScalar(prev.value) && isScalarValue(_pair.value))
          prev.value.value = _pair.value;
        else
          prev.value = _pair.value;
      } else if (sortEntries) {
        const i = this.items.findIndex((item) => sortEntries(_pair, item) < 0);
        if (i === -1)
          this.items.push(_pair);
        else
          this.items.splice(i, 0, _pair);
      } else {
        this.items.push(_pair);
      }
    }
    delete(key) {
      const it = findPair(this.items, key);
      if (!it)
        return false;
      const del = this.items.splice(this.items.indexOf(it), 1);
      return del.length > 0;
    }
    get(key, keepScalar) {
      const it = findPair(this.items, key);
      const node = it?.value;
      return (!keepScalar && isScalar(node) ? node.value : node) ?? void 0;
    }
    has(key) {
      return !!findPair(this.items, key);
    }
    set(key, value) {
      this.add(new Pair(key, value), true);
    }
    /**
     * @param ctx - Conversion context, originally set in Document#toJS()
     * @param {Class} Type - If set, forces the returned collection type
     * @returns Instance of Type, Map, or Object
     */
    toJSON(_, ctx, Type) {
      const map2 = Type ? new Type() : ctx?.mapAsMap ? /* @__PURE__ */ new Map() : {};
      if (ctx?.onCreate)
        ctx.onCreate(map2);
      for (const item of this.items)
        addPairToJSMap(ctx, map2, item);
      return map2;
    }
    toString(ctx, onComment, onChompKeep) {
      if (!ctx)
        return JSON.stringify(this);
      for (const item of this.items) {
        if (!isPair(item))
          throw new Error(`Map items must all be pairs; found ${JSON.stringify(item)} instead`);
      }
      if (!ctx.allNullValues && this.hasAllNullValues(false))
        ctx = Object.assign({}, ctx, { allNullValues: true });
      return stringifyCollection(this, ctx, {
        blockItemPrefix: "",
        flowChars: { start: "{", end: "}" },
        itemIndent: ctx.indent || "",
        onChompKeep,
        onComment
      });
    }
  };

  // node_modules/yaml/browser/dist/schema/common/map.js
  var map = {
    collection: "map",
    default: true,
    nodeClass: YAMLMap,
    tag: "tag:yaml.org,2002:map",
    resolve(map2, onError) {
      if (!isMap(map2))
        onError("Expected a mapping for this tag");
      return map2;
    },
    createNode: (schema4, obj, ctx) => YAMLMap.from(schema4, obj, ctx)
  };

  // node_modules/yaml/browser/dist/nodes/YAMLSeq.js
  var YAMLSeq = class extends Collection {
    static get tagName() {
      return "tag:yaml.org,2002:seq";
    }
    constructor(schema4) {
      super(SEQ, schema4);
      this.items = [];
    }
    add(value) {
      this.items.push(value);
    }
    /**
     * Removes a value from the collection.
     *
     * `key` must contain a representation of an integer for this to succeed.
     * It may be wrapped in a `Scalar`.
     *
     * @returns `true` if the item was found and removed.
     */
    delete(key) {
      const idx = asItemIndex(key);
      if (typeof idx !== "number")
        return false;
      const del = this.items.splice(idx, 1);
      return del.length > 0;
    }
    get(key, keepScalar) {
      const idx = asItemIndex(key);
      if (typeof idx !== "number")
        return void 0;
      const it = this.items[idx];
      return !keepScalar && isScalar(it) ? it.value : it;
    }
    /**
     * Checks if the collection includes a value with the key `key`.
     *
     * `key` must contain a representation of an integer for this to succeed.
     * It may be wrapped in a `Scalar`.
     */
    has(key) {
      const idx = asItemIndex(key);
      return typeof idx === "number" && idx < this.items.length;
    }
    /**
     * Sets a value in this collection. For `!!set`, `value` needs to be a
     * boolean to add/remove the item from the set.
     *
     * If `key` does not contain a representation of an integer, this will throw.
     * It may be wrapped in a `Scalar`.
     */
    set(key, value) {
      const idx = asItemIndex(key);
      if (typeof idx !== "number")
        throw new Error(`Expected a valid index, not ${key}.`);
      const prev = this.items[idx];
      if (isScalar(prev) && isScalarValue(value))
        prev.value = value;
      else
        this.items[idx] = value;
    }
    toJSON(_, ctx) {
      const seq2 = [];
      if (ctx?.onCreate)
        ctx.onCreate(seq2);
      let i = 0;
      for (const item of this.items)
        seq2.push(toJS(item, String(i++), ctx));
      return seq2;
    }
    toString(ctx, onComment, onChompKeep) {
      if (!ctx)
        return JSON.stringify(this);
      return stringifyCollection(this, ctx, {
        blockItemPrefix: "- ",
        flowChars: { start: "[", end: "]" },
        itemIndent: (ctx.indent || "") + "  ",
        onChompKeep,
        onComment
      });
    }
    static from(schema4, obj, ctx) {
      const { replacer } = ctx;
      const seq2 = new this(schema4);
      if (obj && Symbol.iterator in Object(obj)) {
        let i = 0;
        for (let it of obj) {
          if (typeof replacer === "function") {
            const key = obj instanceof Set ? it : String(i++);
            it = replacer.call(obj, key, it);
          }
          seq2.items.push(createNode(it, void 0, ctx));
        }
      }
      return seq2;
    }
  };
  function asItemIndex(key) {
    let idx = isScalar(key) ? key.value : key;
    if (idx && typeof idx === "string")
      idx = Number(idx);
    return typeof idx === "number" && Number.isInteger(idx) && idx >= 0 ? idx : null;
  }

  // node_modules/yaml/browser/dist/schema/common/seq.js
  var seq = {
    collection: "seq",
    default: true,
    nodeClass: YAMLSeq,
    tag: "tag:yaml.org,2002:seq",
    resolve(seq2, onError) {
      if (!isSeq(seq2))
        onError("Expected a sequence for this tag");
      return seq2;
    },
    createNode: (schema4, obj, ctx) => YAMLSeq.from(schema4, obj, ctx)
  };

  // node_modules/yaml/browser/dist/schema/common/string.js
  var string = {
    identify: (value) => typeof value === "string",
    default: true,
    tag: "tag:yaml.org,2002:str",
    resolve: (str) => str,
    stringify(item, ctx, onComment, onChompKeep) {
      ctx = Object.assign({ actualString: true }, ctx);
      return stringifyString(item, ctx, onComment, onChompKeep);
    }
  };

  // node_modules/yaml/browser/dist/schema/common/null.js
  var nullTag = {
    identify: (value) => value == null,
    createNode: () => new Scalar(null),
    default: true,
    tag: "tag:yaml.org,2002:null",
    test: /^(?:~|[Nn]ull|NULL)?$/,
    resolve: () => new Scalar(null),
    stringify: ({ source }, ctx) => typeof source === "string" && nullTag.test.test(source) ? source : ctx.options.nullStr
  };

  // node_modules/yaml/browser/dist/schema/core/bool.js
  var boolTag = {
    identify: (value) => typeof value === "boolean",
    default: true,
    tag: "tag:yaml.org,2002:bool",
    test: /^(?:[Tt]rue|TRUE|[Ff]alse|FALSE)$/,
    resolve: (str) => new Scalar(str[0] === "t" || str[0] === "T"),
    stringify({ source, value }, ctx) {
      if (source && boolTag.test.test(source)) {
        const sv = source[0] === "t" || source[0] === "T";
        if (value === sv)
          return source;
      }
      return value ? ctx.options.trueStr : ctx.options.falseStr;
    }
  };

  // node_modules/yaml/browser/dist/stringify/stringifyNumber.js
  function stringifyNumber({ format, minFractionDigits, tag, value }) {
    if (typeof value === "bigint")
      return String(value);
    const num = typeof value === "number" ? value : Number(value);
    if (!isFinite(num))
      return isNaN(num) ? ".nan" : num < 0 ? "-.inf" : ".inf";
    let n = Object.is(value, -0) ? "-0" : JSON.stringify(value);
    if (!format && minFractionDigits && (!tag || tag === "tag:yaml.org,2002:float") && /^-?\d/.test(n) && !n.includes("e")) {
      let i = n.indexOf(".");
      if (i < 0) {
        i = n.length;
        n += ".";
      }
      let d = minFractionDigits - (n.length - i - 1);
      while (d-- > 0)
        n += "0";
    }
    return n;
  }

  // node_modules/yaml/browser/dist/schema/core/float.js
  var floatNaN = {
    identify: (value) => typeof value === "number",
    default: true,
    tag: "tag:yaml.org,2002:float",
    test: /^(?:[-+]?\.(?:inf|Inf|INF)|\.nan|\.NaN|\.NAN)$/,
    resolve: (str) => str.slice(-3).toLowerCase() === "nan" ? NaN : str[0] === "-" ? Number.NEGATIVE_INFINITY : Number.POSITIVE_INFINITY,
    stringify: stringifyNumber
  };
  var floatExp = {
    identify: (value) => typeof value === "number",
    default: true,
    tag: "tag:yaml.org,2002:float",
    format: "EXP",
    test: /^[-+]?(?:\.[0-9]+|[0-9]+(?:\.[0-9]*)?)[eE][-+]?[0-9]+$/,
    resolve: (str) => parseFloat(str),
    stringify(node) {
      const num = Number(node.value);
      return isFinite(num) ? num.toExponential() : stringifyNumber(node);
    }
  };
  var float = {
    identify: (value) => typeof value === "number",
    default: true,
    tag: "tag:yaml.org,2002:float",
    test: /^[-+]?(?:\.[0-9]+|[0-9]+\.[0-9]*)$/,
    resolve(str) {
      const node = new Scalar(parseFloat(str));
      const dot = str.indexOf(".");
      if (dot !== -1 && str[str.length - 1] === "0")
        node.minFractionDigits = str.length - dot - 1;
      return node;
    },
    stringify: stringifyNumber
  };

  // node_modules/yaml/browser/dist/schema/core/int.js
  var intIdentify = (value) => typeof value === "bigint" || Number.isInteger(value);
  var intResolve = (str, offset, radix, { intAsBigInt }) => intAsBigInt ? BigInt(str) : parseInt(str.substring(offset), radix);
  function intStringify(node, radix, prefix) {
    const { value } = node;
    if (intIdentify(value) && value >= 0)
      return prefix + value.toString(radix);
    return stringifyNumber(node);
  }
  var intOct = {
    identify: (value) => intIdentify(value) && value >= 0,
    default: true,
    tag: "tag:yaml.org,2002:int",
    format: "OCT",
    test: /^0o[0-7]+$/,
    resolve: (str, _onError, opt) => intResolve(str, 2, 8, opt),
    stringify: (node) => intStringify(node, 8, "0o")
  };
  var int = {
    identify: intIdentify,
    default: true,
    tag: "tag:yaml.org,2002:int",
    test: /^[-+]?[0-9]+$/,
    resolve: (str, _onError, opt) => intResolve(str, 0, 10, opt),
    stringify: stringifyNumber
  };
  var intHex = {
    identify: (value) => intIdentify(value) && value >= 0,
    default: true,
    tag: "tag:yaml.org,2002:int",
    format: "HEX",
    test: /^0x[0-9a-fA-F]+$/,
    resolve: (str, _onError, opt) => intResolve(str, 2, 16, opt),
    stringify: (node) => intStringify(node, 16, "0x")
  };

  // node_modules/yaml/browser/dist/schema/core/schema.js
  var schema = [
    map,
    seq,
    string,
    nullTag,
    boolTag,
    intOct,
    int,
    intHex,
    floatNaN,
    floatExp,
    float
  ];

  // node_modules/yaml/browser/dist/schema/json/schema.js
  function intIdentify2(value) {
    return typeof value === "bigint" || Number.isInteger(value);
  }
  var stringifyJSON = ({ value }) => JSON.stringify(value);
  var jsonScalars = [
    {
      identify: (value) => typeof value === "string",
      default: true,
      tag: "tag:yaml.org,2002:str",
      resolve: (str) => str,
      stringify: stringifyJSON
    },
    {
      identify: (value) => value == null,
      createNode: () => new Scalar(null),
      default: true,
      tag: "tag:yaml.org,2002:null",
      test: /^null$/,
      resolve: () => null,
      stringify: stringifyJSON
    },
    {
      identify: (value) => typeof value === "boolean",
      default: true,
      tag: "tag:yaml.org,2002:bool",
      test: /^true$|^false$/,
      resolve: (str) => str === "true",
      stringify: stringifyJSON
    },
    {
      identify: intIdentify2,
      default: true,
      tag: "tag:yaml.org,2002:int",
      test: /^-?(?:0|[1-9][0-9]*)$/,
      resolve: (str, _onError, { intAsBigInt }) => intAsBigInt ? BigInt(str) : parseInt(str, 10),
      stringify: ({ value }) => intIdentify2(value) ? value.toString() : JSON.stringify(value)
    },
    {
      identify: (value) => typeof value === "number",
      default: true,
      tag: "tag:yaml.org,2002:float",
      test: /^-?(?:0|[1-9][0-9]*)(?:\.[0-9]*)?(?:[eE][-+]?[0-9]+)?$/,
      resolve: (str) => parseFloat(str),
      stringify: stringifyJSON
    }
  ];
  var jsonError = {
    default: true,
    tag: "",
    test: /^/,
    resolve(str, onError) {
      onError(`Unresolved plain scalar ${JSON.stringify(str)}`);
      return str;
    }
  };
  var schema2 = [map, seq].concat(jsonScalars, jsonError);

  // node_modules/yaml/browser/dist/schema/yaml-1.1/binary.js
  var binary = {
    identify: (value) => value instanceof Uint8Array,
    // Buffer inherits from Uint8Array
    default: false,
    tag: "tag:yaml.org,2002:binary",
    /**
     * Returns a Buffer in node and an Uint8Array in browsers
     *
     * To use the resulting buffer as an image, you'll want to do something like:
     *
     *   const blob = new Blob([buffer], { type: 'image/jpeg' })
     *   document.querySelector('#photo').src = URL.createObjectURL(blob)
     */
    resolve(src, onError) {
      if (typeof atob === "function") {
        const str = atob(src.replace(/[\n\r]/g, ""));
        const buffer = new Uint8Array(str.length);
        for (let i = 0; i < str.length; ++i)
          buffer[i] = str.charCodeAt(i);
        return buffer;
      } else {
        onError("This environment does not support reading binary tags; either Buffer or atob is required");
        return src;
      }
    },
    stringify({ comment, type, value }, ctx, onComment, onChompKeep) {
      if (!value)
        return "";
      const buf = value;
      let str;
      if (typeof btoa === "function") {
        let s = "";
        for (let i = 0; i < buf.length; ++i)
          s += String.fromCharCode(buf[i]);
        str = btoa(s);
      } else {
        throw new Error("This environment does not support writing binary tags; either Buffer or btoa is required");
      }
      type ?? (type = Scalar.BLOCK_LITERAL);
      if (type !== Scalar.QUOTE_DOUBLE) {
        const lineWidth = Math.max(ctx.options.lineWidth - ctx.indent.length, ctx.options.minContentWidth);
        const n = Math.ceil(str.length / lineWidth);
        const lines = new Array(n);
        for (let i = 0, o = 0; i < n; ++i, o += lineWidth) {
          lines[i] = str.substr(o, lineWidth);
        }
        str = lines.join(type === Scalar.BLOCK_LITERAL ? "\n" : " ");
      }
      return stringifyString({ comment, type, value: str }, ctx, onComment, onChompKeep);
    }
  };

  // node_modules/yaml/browser/dist/schema/yaml-1.1/pairs.js
  function resolvePairs(seq2, onError) {
    if (isSeq(seq2)) {
      for (let i = 0; i < seq2.items.length; ++i) {
        let item = seq2.items[i];
        if (isPair(item))
          continue;
        else if (isMap(item)) {
          if (item.items.length > 1)
            onError("Each pair must have its own sequence indicator");
          const pair = item.items[0] || new Pair(new Scalar(null));
          if (item.commentBefore)
            pair.key.commentBefore = pair.key.commentBefore ? `${item.commentBefore}
${pair.key.commentBefore}` : item.commentBefore;
          if (item.comment) {
            const cn = pair.value ?? pair.key;
            cn.comment = cn.comment ? `${item.comment}
${cn.comment}` : item.comment;
          }
          item = pair;
        }
        seq2.items[i] = isPair(item) ? item : new Pair(item);
      }
    } else
      onError("Expected a sequence for this tag");
    return seq2;
  }
  function createPairs(schema4, iterable, ctx) {
    const { replacer } = ctx;
    const pairs2 = new YAMLSeq(schema4);
    pairs2.tag = "tag:yaml.org,2002:pairs";
    let i = 0;
    if (iterable && Symbol.iterator in Object(iterable))
      for (let it of iterable) {
        if (typeof replacer === "function")
          it = replacer.call(iterable, String(i++), it);
        let key, value;
        if (Array.isArray(it)) {
          if (it.length === 2) {
            key = it[0];
            value = it[1];
          } else
            throw new TypeError(`Expected [key, value] tuple: ${it}`);
        } else if (it && it instanceof Object) {
          const keys = Object.keys(it);
          if (keys.length === 1) {
            key = keys[0];
            value = it[key];
          } else {
            throw new TypeError(`Expected tuple with one key, not ${keys.length} keys`);
          }
        } else {
          key = it;
        }
        pairs2.items.push(createPair(key, value, ctx));
      }
    return pairs2;
  }
  var pairs = {
    collection: "seq",
    default: false,
    tag: "tag:yaml.org,2002:pairs",
    resolve: resolvePairs,
    createNode: createPairs
  };

  // node_modules/yaml/browser/dist/schema/yaml-1.1/omap.js
  var YAMLOMap = class _YAMLOMap extends YAMLSeq {
    constructor() {
      super();
      this.add = YAMLMap.prototype.add.bind(this);
      this.delete = YAMLMap.prototype.delete.bind(this);
      this.get = YAMLMap.prototype.get.bind(this);
      this.has = YAMLMap.prototype.has.bind(this);
      this.set = YAMLMap.prototype.set.bind(this);
      this.tag = _YAMLOMap.tag;
    }
    /**
     * If `ctx` is given, the return type is actually `Map<unknown, unknown>`,
     * but TypeScript won't allow widening the signature of a child method.
     */
    toJSON(_, ctx) {
      if (!ctx)
        return super.toJSON(_);
      const map2 = /* @__PURE__ */ new Map();
      if (ctx?.onCreate)
        ctx.onCreate(map2);
      for (const pair of this.items) {
        let key, value;
        if (isPair(pair)) {
          key = toJS(pair.key, "", ctx);
          value = toJS(pair.value, key, ctx);
        } else {
          key = toJS(pair, "", ctx);
        }
        if (map2.has(key))
          throw new Error("Ordered maps must not include duplicate keys");
        map2.set(key, value);
      }
      return map2;
    }
    static from(schema4, iterable, ctx) {
      const pairs2 = createPairs(schema4, iterable, ctx);
      const omap2 = new this();
      omap2.items = pairs2.items;
      return omap2;
    }
  };
  YAMLOMap.tag = "tag:yaml.org,2002:omap";
  var omap = {
    collection: "seq",
    identify: (value) => value instanceof Map,
    nodeClass: YAMLOMap,
    default: false,
    tag: "tag:yaml.org,2002:omap",
    resolve(seq2, onError) {
      const pairs2 = resolvePairs(seq2, onError);
      const seenKeys = [];
      for (const { key } of pairs2.items) {
        if (isScalar(key)) {
          if (seenKeys.includes(key.value)) {
            onError(`Ordered maps must not include duplicate keys: ${key.value}`);
          } else {
            seenKeys.push(key.value);
          }
        }
      }
      return Object.assign(new YAMLOMap(), pairs2);
    },
    createNode: (schema4, iterable, ctx) => YAMLOMap.from(schema4, iterable, ctx)
  };

  // node_modules/yaml/browser/dist/schema/yaml-1.1/bool.js
  function boolStringify({ value, source }, ctx) {
    const boolObj = value ? trueTag : falseTag;
    if (source && boolObj.test.test(source))
      return source;
    return value ? ctx.options.trueStr : ctx.options.falseStr;
  }
  var trueTag = {
    identify: (value) => value === true,
    default: true,
    tag: "tag:yaml.org,2002:bool",
    test: /^(?:Y|y|[Yy]es|YES|[Tt]rue|TRUE|[Oo]n|ON)$/,
    resolve: () => new Scalar(true),
    stringify: boolStringify
  };
  var falseTag = {
    identify: (value) => value === false,
    default: true,
    tag: "tag:yaml.org,2002:bool",
    test: /^(?:N|n|[Nn]o|NO|[Ff]alse|FALSE|[Oo]ff|OFF)$/,
    resolve: () => new Scalar(false),
    stringify: boolStringify
  };

  // node_modules/yaml/browser/dist/schema/yaml-1.1/float.js
  var floatNaN2 = {
    identify: (value) => typeof value === "number",
    default: true,
    tag: "tag:yaml.org,2002:float",
    test: /^(?:[-+]?\.(?:inf|Inf|INF)|\.nan|\.NaN|\.NAN)$/,
    resolve: (str) => str.slice(-3).toLowerCase() === "nan" ? NaN : str[0] === "-" ? Number.NEGATIVE_INFINITY : Number.POSITIVE_INFINITY,
    stringify: stringifyNumber
  };
  var floatExp2 = {
    identify: (value) => typeof value === "number",
    default: true,
    tag: "tag:yaml.org,2002:float",
    format: "EXP",
    test: /^[-+]?(?:[0-9][0-9_]*)?(?:\.[0-9_]*)?[eE][-+]?[0-9]+$/,
    resolve: (str) => parseFloat(str.replace(/_/g, "")),
    stringify(node) {
      const num = Number(node.value);
      return isFinite(num) ? num.toExponential() : stringifyNumber(node);
    }
  };
  var float2 = {
    identify: (value) => typeof value === "number",
    default: true,
    tag: "tag:yaml.org,2002:float",
    test: /^[-+]?(?:[0-9][0-9_]*)?\.[0-9_]*$/,
    resolve(str) {
      const node = new Scalar(parseFloat(str.replace(/_/g, "")));
      const dot = str.indexOf(".");
      if (dot !== -1) {
        const f = str.substring(dot + 1).replace(/_/g, "");
        if (f[f.length - 1] === "0")
          node.minFractionDigits = f.length;
      }
      return node;
    },
    stringify: stringifyNumber
  };

  // node_modules/yaml/browser/dist/schema/yaml-1.1/int.js
  var intIdentify3 = (value) => typeof value === "bigint" || Number.isInteger(value);
  function intResolve2(str, offset, radix, { intAsBigInt }) {
    const sign = str[0];
    if (sign === "-" || sign === "+")
      offset += 1;
    str = str.substring(offset).replace(/_/g, "");
    if (intAsBigInt) {
      switch (radix) {
        case 2:
          str = `0b${str}`;
          break;
        case 8:
          str = `0o${str}`;
          break;
        case 16:
          str = `0x${str}`;
          break;
      }
      const n2 = BigInt(str);
      return sign === "-" ? BigInt(-1) * n2 : n2;
    }
    const n = parseInt(str, radix);
    return sign === "-" ? -1 * n : n;
  }
  function intStringify2(node, radix, prefix) {
    const { value } = node;
    if (intIdentify3(value)) {
      const str = value.toString(radix);
      return value < 0 ? "-" + prefix + str.substr(1) : prefix + str;
    }
    return stringifyNumber(node);
  }
  var intBin = {
    identify: intIdentify3,
    default: true,
    tag: "tag:yaml.org,2002:int",
    format: "BIN",
    test: /^[-+]?0b[0-1_]+$/,
    resolve: (str, _onError, opt) => intResolve2(str, 2, 2, opt),
    stringify: (node) => intStringify2(node, 2, "0b")
  };
  var intOct2 = {
    identify: intIdentify3,
    default: true,
    tag: "tag:yaml.org,2002:int",
    format: "OCT",
    test: /^[-+]?0[0-7_]+$/,
    resolve: (str, _onError, opt) => intResolve2(str, 1, 8, opt),
    stringify: (node) => intStringify2(node, 8, "0")
  };
  var int2 = {
    identify: intIdentify3,
    default: true,
    tag: "tag:yaml.org,2002:int",
    test: /^[-+]?[0-9][0-9_]*$/,
    resolve: (str, _onError, opt) => intResolve2(str, 0, 10, opt),
    stringify: stringifyNumber
  };
  var intHex2 = {
    identify: intIdentify3,
    default: true,
    tag: "tag:yaml.org,2002:int",
    format: "HEX",
    test: /^[-+]?0x[0-9a-fA-F_]+$/,
    resolve: (str, _onError, opt) => intResolve2(str, 2, 16, opt),
    stringify: (node) => intStringify2(node, 16, "0x")
  };

  // node_modules/yaml/browser/dist/schema/yaml-1.1/set.js
  var YAMLSet = class _YAMLSet extends YAMLMap {
    constructor(schema4) {
      super(schema4);
      this.tag = _YAMLSet.tag;
    }
    add(key) {
      let pair;
      if (isPair(key))
        pair = key;
      else if (key && typeof key === "object" && "key" in key && "value" in key && key.value === null)
        pair = new Pair(key.key, null);
      else
        pair = new Pair(key, null);
      const prev = findPair(this.items, pair.key);
      if (!prev)
        this.items.push(pair);
    }
    /**
     * If `keepPair` is `true`, returns the Pair matching `key`.
     * Otherwise, returns the value of that Pair's key.
     */
    get(key, keepPair) {
      const pair = findPair(this.items, key);
      return !keepPair && isPair(pair) ? isScalar(pair.key) ? pair.key.value : pair.key : pair;
    }
    set(key, value) {
      if (typeof value !== "boolean")
        throw new Error(`Expected boolean value for set(key, value) in a YAML set, not ${typeof value}`);
      const prev = findPair(this.items, key);
      if (prev && !value) {
        this.items.splice(this.items.indexOf(prev), 1);
      } else if (!prev && value) {
        this.items.push(new Pair(key));
      }
    }
    toJSON(_, ctx) {
      return super.toJSON(_, ctx, Set);
    }
    toString(ctx, onComment, onChompKeep) {
      if (!ctx)
        return JSON.stringify(this);
      if (this.hasAllNullValues(true))
        return super.toString(Object.assign({}, ctx, { allNullValues: true }), onComment, onChompKeep);
      else
        throw new Error("Set items must all have null values");
    }
    static from(schema4, iterable, ctx) {
      const { replacer } = ctx;
      const set2 = new this(schema4);
      if (iterable && Symbol.iterator in Object(iterable))
        for (let value of iterable) {
          if (typeof replacer === "function")
            value = replacer.call(iterable, value, value);
          set2.items.push(createPair(value, null, ctx));
        }
      return set2;
    }
  };
  YAMLSet.tag = "tag:yaml.org,2002:set";
  var set = {
    collection: "map",
    identify: (value) => value instanceof Set,
    nodeClass: YAMLSet,
    default: false,
    tag: "tag:yaml.org,2002:set",
    createNode: (schema4, iterable, ctx) => YAMLSet.from(schema4, iterable, ctx),
    resolve(map2, onError) {
      if (isMap(map2)) {
        if (map2.hasAllNullValues(true))
          return Object.assign(new YAMLSet(), map2);
        else
          onError("Set items must all have null values");
      } else
        onError("Expected a mapping for this tag");
      return map2;
    }
  };

  // node_modules/yaml/browser/dist/schema/yaml-1.1/timestamp.js
  function parseSexagesimal(str, asBigInt) {
    const sign = str[0];
    const parts = sign === "-" || sign === "+" ? str.substring(1) : str;
    const num = (n) => asBigInt ? BigInt(n) : Number(n);
    const res = parts.replace(/_/g, "").split(":").reduce((res2, p) => res2 * num(60) + num(p), num(0));
    return sign === "-" ? num(-1) * res : res;
  }
  function stringifySexagesimal(node) {
    let { value } = node;
    let num = (n) => n;
    if (typeof value === "bigint")
      num = (n) => BigInt(n);
    else if (isNaN(value) || !isFinite(value))
      return stringifyNumber(node);
    let sign = "";
    if (value < 0) {
      sign = "-";
      value *= num(-1);
    }
    const _60 = num(60);
    const parts = [value % _60];
    if (value < 60) {
      parts.unshift(0);
    } else {
      value = (value - parts[0]) / _60;
      parts.unshift(value % _60);
      if (value >= 60) {
        value = (value - parts[0]) / _60;
        parts.unshift(value);
      }
    }
    return sign + parts.map((n) => String(n).padStart(2, "0")).join(":").replace(/000000\d*$/, "");
  }
  var intTime = {
    identify: (value) => typeof value === "bigint" || Number.isInteger(value),
    default: true,
    tag: "tag:yaml.org,2002:int",
    format: "TIME",
    test: /^[-+]?[0-9][0-9_]*(?::[0-5]?[0-9])+$/,
    resolve: (str, _onError, { intAsBigInt }) => parseSexagesimal(str, intAsBigInt),
    stringify: stringifySexagesimal
  };
  var floatTime = {
    identify: (value) => typeof value === "number",
    default: true,
    tag: "tag:yaml.org,2002:float",
    format: "TIME",
    test: /^[-+]?[0-9][0-9_]*(?::[0-5]?[0-9])+\.[0-9_]*$/,
    resolve: (str) => parseSexagesimal(str, false),
    stringify: stringifySexagesimal
  };
  var timestamp = {
    identify: (value) => value instanceof Date,
    default: true,
    tag: "tag:yaml.org,2002:timestamp",
    // If the time zone is omitted, the timestamp is assumed to be specified in UTC. The time part
    // may be omitted altogether, resulting in a date format. In such a case, the time part is
    // assumed to be 00:00:00Z (start of day, UTC).
    test: RegExp("^([0-9]{4})-([0-9]{1,2})-([0-9]{1,2})(?:(?:t|T|[ \\t]+)([0-9]{1,2}):([0-9]{1,2}):([0-9]{1,2}(\\.[0-9]+)?)(?:[ \\t]*(Z|[-+][012]?[0-9](?::[0-9]{2})?))?)?$"),
    resolve(str) {
      const match = str.match(timestamp.test);
      if (!match)
        throw new Error("!!timestamp expects a date, starting with yyyy-mm-dd");
      const [, year, month, day, hour, minute, second] = match.map(Number);
      const millisec = match[7] ? Number((match[7] + "00").substr(1, 3)) : 0;
      let date = Date.UTC(year, month - 1, day, hour || 0, minute || 0, second || 0, millisec);
      const tz = match[8];
      if (tz && tz !== "Z") {
        let d = parseSexagesimal(tz, false);
        if (Math.abs(d) < 30)
          d *= 60;
        date -= 6e4 * d;
      }
      return new Date(date);
    },
    stringify: ({ value }) => value?.toISOString().replace(/(T00:00:00)?\.000Z$/, "") ?? ""
  };

  // node_modules/yaml/browser/dist/schema/yaml-1.1/schema.js
  var schema3 = [
    map,
    seq,
    string,
    nullTag,
    trueTag,
    falseTag,
    intBin,
    intOct2,
    int2,
    intHex2,
    floatNaN2,
    floatExp2,
    float2,
    binary,
    merge,
    omap,
    pairs,
    set,
    intTime,
    floatTime,
    timestamp
  ];

  // node_modules/yaml/browser/dist/schema/tags.js
  var schemas = /* @__PURE__ */ new Map([
    ["core", schema],
    ["failsafe", [map, seq, string]],
    ["json", schema2],
    ["yaml11", schema3],
    ["yaml-1.1", schema3]
  ]);
  var tagsByName = {
    binary,
    bool: boolTag,
    float,
    floatExp,
    floatNaN,
    floatTime,
    int,
    intHex,
    intOct,
    intTime,
    map,
    merge,
    null: nullTag,
    omap,
    pairs,
    seq,
    set,
    timestamp
  };
  var coreKnownTags = {
    "tag:yaml.org,2002:binary": binary,
    "tag:yaml.org,2002:merge": merge,
    "tag:yaml.org,2002:omap": omap,
    "tag:yaml.org,2002:pairs": pairs,
    "tag:yaml.org,2002:set": set,
    "tag:yaml.org,2002:timestamp": timestamp
  };
  function getTags(customTags, schemaName, addMergeTag) {
    const schemaTags = schemas.get(schemaName);
    if (schemaTags && !customTags) {
      return addMergeTag && !schemaTags.includes(merge) ? schemaTags.concat(merge) : schemaTags.slice();
    }
    let tags = schemaTags;
    if (!tags) {
      if (Array.isArray(customTags))
        tags = [];
      else {
        const keys = Array.from(schemas.keys()).filter((key) => key !== "yaml11").map((key) => JSON.stringify(key)).join(", ");
        throw new Error(`Unknown schema "${schemaName}"; use one of ${keys} or define customTags array`);
      }
    }
    if (Array.isArray(customTags)) {
      for (const tag of customTags)
        tags = tags.concat(tag);
    } else if (typeof customTags === "function") {
      tags = customTags(tags.slice());
    }
    if (addMergeTag)
      tags = tags.concat(merge);
    return tags.reduce((tags2, tag) => {
      const tagObj = typeof tag === "string" ? tagsByName[tag] : tag;
      if (!tagObj) {
        const tagName = JSON.stringify(tag);
        const keys = Object.keys(tagsByName).map((key) => JSON.stringify(key)).join(", ");
        throw new Error(`Unknown custom tag ${tagName}; use one of ${keys}`);
      }
      if (!tags2.includes(tagObj))
        tags2.push(tagObj);
      return tags2;
    }, []);
  }

  // node_modules/yaml/browser/dist/schema/Schema.js
  var sortMapEntriesByKey = (a, b) => a.key < b.key ? -1 : a.key > b.key ? 1 : 0;
  var Schema = class _Schema {
    constructor({ compat, customTags, merge: merge2, resolveKnownTags, schema: schema4, sortMapEntries, toStringDefaults }) {
      this.compat = Array.isArray(compat) ? getTags(compat, "compat") : compat ? getTags(null, compat) : null;
      this.name = typeof schema4 === "string" && schema4 || "core";
      this.knownTags = resolveKnownTags ? coreKnownTags : {};
      this.tags = getTags(customTags, this.name, merge2);
      this.toStringOptions = toStringDefaults ?? null;
      Object.defineProperty(this, MAP, { value: map });
      Object.defineProperty(this, SCALAR, { value: string });
      Object.defineProperty(this, SEQ, { value: seq });
      this.sortMapEntries = typeof sortMapEntries === "function" ? sortMapEntries : sortMapEntries === true ? sortMapEntriesByKey : null;
    }
    clone() {
      const copy = Object.create(_Schema.prototype, Object.getOwnPropertyDescriptors(this));
      copy.tags = this.tags.slice();
      return copy;
    }
  };

  // node_modules/yaml/browser/dist/stringify/stringifyDocument.js
  function stringifyDocument(doc, options) {
    const lines = [];
    let hasDirectives = options.directives === true;
    if (options.directives !== false && doc.directives) {
      const dir = doc.directives.toString(doc);
      if (dir) {
        lines.push(dir);
        hasDirectives = true;
      } else if (doc.directives.docStart)
        hasDirectives = true;
    }
    if (hasDirectives)
      lines.push("---");
    const ctx = createStringifyContext(doc, options);
    const { commentString } = ctx.options;
    if (doc.commentBefore) {
      if (lines.length !== 1)
        lines.unshift("");
      const cs = commentString(doc.commentBefore);
      lines.unshift(indentComment(cs, ""));
    }
    let chompKeep = false;
    let contentComment = null;
    if (doc.contents) {
      if (isNode(doc.contents)) {
        if (doc.contents.spaceBefore && hasDirectives)
          lines.push("");
        if (doc.contents.commentBefore) {
          const cs = commentString(doc.contents.commentBefore);
          lines.push(indentComment(cs, ""));
        }
        ctx.forceBlockIndent = !!doc.comment;
        contentComment = doc.contents.comment;
      }
      const onChompKeep = contentComment ? void 0 : () => chompKeep = true;
      let body = stringify(doc.contents, ctx, () => contentComment = null, onChompKeep);
      if (contentComment)
        body += lineComment(body, "", commentString(contentComment));
      if ((body[0] === "|" || body[0] === ">") && lines[lines.length - 1] === "---") {
        lines[lines.length - 1] = `--- ${body}`;
      } else
        lines.push(body);
    } else {
      lines.push(stringify(doc.contents, ctx));
    }
    if (doc.directives?.docEnd) {
      if (doc.comment) {
        const cs = commentString(doc.comment);
        if (cs.includes("\n")) {
          lines.push("...");
          lines.push(indentComment(cs, ""));
        } else {
          lines.push(`... ${cs}`);
        }
      } else {
        lines.push("...");
      }
    } else {
      let dc = doc.comment;
      if (dc && chompKeep)
        dc = dc.replace(/^\n+/, "");
      if (dc) {
        if ((!chompKeep || contentComment) && lines[lines.length - 1] !== "")
          lines.push("");
        lines.push(indentComment(commentString(dc), ""));
      }
    }
    return lines.join("\n") + "\n";
  }

  // node_modules/yaml/browser/dist/doc/Document.js
  var Document = class _Document {
    constructor(value, replacer, options) {
      this.commentBefore = null;
      this.comment = null;
      this.errors = [];
      this.warnings = [];
      Object.defineProperty(this, NODE_TYPE, { value: DOC });
      let _replacer = null;
      if (typeof replacer === "function" || Array.isArray(replacer)) {
        _replacer = replacer;
      } else if (options === void 0 && replacer) {
        options = replacer;
        replacer = void 0;
      }
      const opt = Object.assign({
        intAsBigInt: false,
        keepSourceTokens: false,
        logLevel: "warn",
        prettyErrors: true,
        strict: true,
        stringKeys: false,
        uniqueKeys: true,
        version: "1.2"
      }, options);
      this.options = opt;
      let { version } = opt;
      if (options?._directives) {
        this.directives = options._directives.atDocument();
        if (this.directives.yaml.explicit)
          version = this.directives.yaml.version;
      } else
        this.directives = new Directives({ version });
      this.setSchema(version, options);
      this.contents = value === void 0 ? null : this.createNode(value, _replacer, options);
    }
    /**
     * Create a deep copy of this Document and its contents.
     *
     * Custom Node values that inherit from `Object` still refer to their original instances.
     */
    clone() {
      const copy = Object.create(_Document.prototype, {
        [NODE_TYPE]: { value: DOC }
      });
      copy.commentBefore = this.commentBefore;
      copy.comment = this.comment;
      copy.errors = this.errors.slice();
      copy.warnings = this.warnings.slice();
      copy.options = Object.assign({}, this.options);
      if (this.directives)
        copy.directives = this.directives.clone();
      copy.schema = this.schema.clone();
      copy.contents = isNode(this.contents) ? this.contents.clone(copy.schema) : this.contents;
      if (this.range)
        copy.range = this.range.slice();
      return copy;
    }
    /** Adds a value to the document. */
    add(value) {
      if (assertCollection(this.contents))
        this.contents.add(value);
    }
    /** Adds a value to the document. */
    addIn(path, value) {
      if (assertCollection(this.contents))
        this.contents.addIn(path, value);
    }
    /**
     * Create a new `Alias` node, ensuring that the target `node` has the required anchor.
     *
     * If `node` already has an anchor, `name` is ignored.
     * Otherwise, the `node.anchor` value will be set to `name`,
     * or if an anchor with that name is already present in the document,
     * `name` will be used as a prefix for a new unique anchor.
     * If `name` is undefined, the generated anchor will use 'a' as a prefix.
     */
    createAlias(node, name2) {
      if (!node.anchor) {
        const prev = anchorNames(this);
        node.anchor = // eslint-disable-next-line @typescript-eslint/prefer-nullish-coalescing
        !name2 || prev.has(name2) ? findNewAnchor(name2 || "a", prev) : name2;
      }
      return new Alias(node.anchor);
    }
    createNode(value, replacer, options) {
      let _replacer = void 0;
      if (typeof replacer === "function") {
        value = replacer.call({ "": value }, "", value);
        _replacer = replacer;
      } else if (Array.isArray(replacer)) {
        const keyToStr = (v) => typeof v === "number" || v instanceof String || v instanceof Number;
        const asStr = replacer.filter(keyToStr).map(String);
        if (asStr.length > 0)
          replacer = replacer.concat(asStr);
        _replacer = replacer;
      } else if (options === void 0 && replacer) {
        options = replacer;
        replacer = void 0;
      }
      const { aliasDuplicateObjects, anchorPrefix, flow, keepUndefined, onTagObj, tag } = options ?? {};
      const { onAnchor, setAnchors, sourceObjects } = createNodeAnchors(
        this,
        // eslint-disable-next-line @typescript-eslint/prefer-nullish-coalescing
        anchorPrefix || "a"
      );
      const ctx = {
        aliasDuplicateObjects: aliasDuplicateObjects ?? true,
        keepUndefined: keepUndefined ?? false,
        onAnchor,
        onTagObj,
        replacer: _replacer,
        schema: this.schema,
        sourceObjects
      };
      const node = createNode(value, tag, ctx);
      if (flow && isCollection(node))
        node.flow = true;
      setAnchors();
      return node;
    }
    /**
     * Convert a key and a value into a `Pair` using the current schema,
     * recursively wrapping all values as `Scalar` or `Collection` nodes.
     */
    createPair(key, value, options = {}) {
      const k = this.createNode(key, null, options);
      const v = this.createNode(value, null, options);
      return new Pair(k, v);
    }
    /**
     * Removes a value from the document.
     * @returns `true` if the item was found and removed.
     */
    delete(key) {
      return assertCollection(this.contents) ? this.contents.delete(key) : false;
    }
    /**
     * Removes a value from the document.
     * @returns `true` if the item was found and removed.
     */
    deleteIn(path) {
      if (isEmptyPath(path)) {
        if (this.contents == null)
          return false;
        this.contents = null;
        return true;
      }
      return assertCollection(this.contents) ? this.contents.deleteIn(path) : false;
    }
    /**
     * Returns item at `key`, or `undefined` if not found. By default unwraps
     * scalar values from their surrounding node; to disable set `keepScalar` to
     * `true` (collections are always returned intact).
     */
    get(key, keepScalar) {
      return isCollection(this.contents) ? this.contents.get(key, keepScalar) : void 0;
    }
    /**
     * Returns item at `path`, or `undefined` if not found. By default unwraps
     * scalar values from their surrounding node; to disable set `keepScalar` to
     * `true` (collections are always returned intact).
     */
    getIn(path, keepScalar) {
      if (isEmptyPath(path))
        return !keepScalar && isScalar(this.contents) ? this.contents.value : this.contents;
      return isCollection(this.contents) ? this.contents.getIn(path, keepScalar) : void 0;
    }
    /**
     * Checks if the document includes a value with the key `key`.
     */
    has(key) {
      return isCollection(this.contents) ? this.contents.has(key) : false;
    }
    /**
     * Checks if the document includes a value at `path`.
     */
    hasIn(path) {
      if (isEmptyPath(path))
        return this.contents !== void 0;
      return isCollection(this.contents) ? this.contents.hasIn(path) : false;
    }
    /**
     * Sets a value in this document. For `!!set`, `value` needs to be a
     * boolean to add/remove the item from the set.
     */
    set(key, value) {
      if (this.contents == null) {
        this.contents = collectionFromPath(this.schema, [key], value);
      } else if (assertCollection(this.contents)) {
        this.contents.set(key, value);
      }
    }
    /**
     * Sets a value in this document. For `!!set`, `value` needs to be a
     * boolean to add/remove the item from the set.
     */
    setIn(path, value) {
      if (isEmptyPath(path)) {
        this.contents = value;
      } else if (this.contents == null) {
        this.contents = collectionFromPath(this.schema, Array.from(path), value);
      } else if (assertCollection(this.contents)) {
        this.contents.setIn(path, value);
      }
    }
    /**
     * Change the YAML version and schema used by the document.
     * A `null` version disables support for directives, explicit tags, anchors, and aliases.
     * It also requires the `schema` option to be given as a `Schema` instance value.
     *
     * Overrides all previously set schema options.
     */
    setSchema(version, options = {}) {
      if (typeof version === "number")
        version = String(version);
      let opt;
      switch (version) {
        case "1.1":
          if (this.directives)
            this.directives.yaml.version = "1.1";
          else
            this.directives = new Directives({ version: "1.1" });
          opt = { resolveKnownTags: false, schema: "yaml-1.1" };
          break;
        case "1.2":
        case "next":
          if (this.directives)
            this.directives.yaml.version = version;
          else
            this.directives = new Directives({ version });
          opt = { resolveKnownTags: true, schema: "core" };
          break;
        case null:
          if (this.directives)
            delete this.directives;
          opt = null;
          break;
        default: {
          const sv = JSON.stringify(version);
          throw new Error(`Expected '1.1', '1.2' or null as first argument, but found: ${sv}`);
        }
      }
      if (options.schema instanceof Object)
        this.schema = options.schema;
      else if (opt)
        this.schema = new Schema(Object.assign(opt, options));
      else
        throw new Error(`With a null YAML version, the { schema: Schema } option is required`);
    }
    // json & jsonArg are only used from toJSON()
    toJS({ json, jsonArg, mapAsMap, maxAliasCount, onAnchor, reviver } = {}) {
      const ctx = {
        anchors: /* @__PURE__ */ new Map(),
        doc: this,
        keep: !json,
        mapAsMap: mapAsMap === true,
        mapKeyWarned: false,
        maxAliasCount: typeof maxAliasCount === "number" ? maxAliasCount : 100
      };
      const res = toJS(this.contents, jsonArg ?? "", ctx);
      if (typeof onAnchor === "function")
        for (const { count, res: res2 } of ctx.anchors.values())
          onAnchor(res2, count);
      return typeof reviver === "function" ? applyReviver(reviver, { "": res }, "", res) : res;
    }
    /**
     * A JSON representation of the document `contents`.
     *
     * @param jsonArg Used by `JSON.stringify` to indicate the array index or
     *   property name.
     */
    toJSON(jsonArg, onAnchor) {
      return this.toJS({ json: true, jsonArg, mapAsMap: false, onAnchor });
    }
    /** A YAML representation of the document. */
    toString(options = {}) {
      if (this.errors.length > 0)
        throw new Error("Document with errors cannot be stringified");
      if ("indent" in options && (!Number.isInteger(options.indent) || Number(options.indent) <= 0)) {
        const s = JSON.stringify(options.indent);
        throw new Error(`"indent" option must be a positive integer, not ${s}`);
      }
      return stringifyDocument(this, options);
    }
  };
  function assertCollection(contents) {
    if (isCollection(contents))
      return true;
    throw new Error("Expected a YAML collection as document contents");
  }

  // node_modules/yaml/browser/dist/errors.js
  var YAMLError = class extends Error {
    constructor(name2, pos, code, message) {
      super();
      this.name = name2;
      this.code = code;
      this.message = message;
      this.pos = pos;
    }
  };
  var YAMLParseError = class extends YAMLError {
    constructor(pos, code, message) {
      super("YAMLParseError", pos, code, message);
    }
  };
  var YAMLWarning = class extends YAMLError {
    constructor(pos, code, message) {
      super("YAMLWarning", pos, code, message);
    }
  };
  var prettifyError = (src, lc) => (error) => {
    if (error.pos[0] === -1)
      return;
    error.linePos = error.pos.map((pos) => lc.linePos(pos));
    const { line, col } = error.linePos[0];
    error.message += ` at line ${line}, column ${col}`;
    let ci = col - 1;
    let lineStr = src.substring(lc.lineStarts[line - 1], lc.lineStarts[line]).replace(/[\n\r]+$/, "");
    if (ci >= 60 && lineStr.length > 80) {
      const trimStart = Math.min(ci - 39, lineStr.length - 79);
      lineStr = "\u2026" + lineStr.substring(trimStart);
      ci -= trimStart - 1;
    }
    if (lineStr.length > 80)
      lineStr = lineStr.substring(0, 79) + "\u2026";
    if (line > 1 && /^ *$/.test(lineStr.substring(0, ci))) {
      let prev = src.substring(lc.lineStarts[line - 2], lc.lineStarts[line - 1]);
      if (prev.length > 80)
        prev = prev.substring(0, 79) + "\u2026\n";
      lineStr = prev + lineStr;
    }
    if (/[^ ]/.test(lineStr)) {
      let count = 1;
      const end = error.linePos[1];
      if (end?.line === line && end.col > col) {
        count = Math.max(1, Math.min(end.col - col, 80 - ci));
      }
      const pointer = " ".repeat(ci) + "^".repeat(count);
      error.message += `:

${lineStr}
${pointer}
`;
    }
  };

  // node_modules/yaml/browser/dist/compose/resolve-props.js
  function resolveProps(tokens, { flow, indicator, next, offset, onError, parentIndent, startOnNewline }) {
    let spaceBefore = false;
    let atNewline = startOnNewline;
    let hasSpace = startOnNewline;
    let comment = "";
    let commentSep = "";
    let hasNewline = false;
    let reqSpace = false;
    let tab = null;
    let anchor = null;
    let tag = null;
    let newlineAfterProp = null;
    let comma = null;
    let found = null;
    let start = null;
    for (const token of tokens) {
      if (reqSpace) {
        if (token.type !== "space" && token.type !== "newline" && token.type !== "comma")
          onError(token.offset, "MISSING_CHAR", "Tags and anchors must be separated from the next token by white space");
        reqSpace = false;
      }
      if (tab) {
        if (atNewline && token.type !== "comment" && token.type !== "newline") {
          onError(tab, "TAB_AS_INDENT", "Tabs are not allowed as indentation");
        }
        tab = null;
      }
      switch (token.type) {
        case "space":
          if (!flow && (indicator !== "doc-start" || next?.type !== "flow-collection") && token.source.includes("	")) {
            tab = token;
          }
          hasSpace = true;
          break;
        case "comment": {
          if (!hasSpace)
            onError(token, "MISSING_CHAR", "Comments must be separated from other tokens by white space characters");
          const cb = token.source.substring(1) || " ";
          if (!comment)
            comment = cb;
          else
            comment += commentSep + cb;
          commentSep = "";
          atNewline = false;
          break;
        }
        case "newline":
          if (atNewline) {
            if (comment)
              comment += token.source;
            else if (!found || indicator !== "seq-item-ind")
              spaceBefore = true;
          } else
            commentSep += token.source;
          atNewline = true;
          hasNewline = true;
          if (anchor || tag)
            newlineAfterProp = token;
          hasSpace = true;
          break;
        case "anchor":
          if (anchor)
            onError(token, "MULTIPLE_ANCHORS", "A node can have at most one anchor");
          if (token.source.endsWith(":"))
            onError(token.offset + token.source.length - 1, "BAD_ALIAS", "Anchor ending in : is ambiguous", true);
          anchor = token;
          start ?? (start = token.offset);
          atNewline = false;
          hasSpace = false;
          reqSpace = true;
          break;
        case "tag": {
          if (tag)
            onError(token, "MULTIPLE_TAGS", "A node can have at most one tag");
          tag = token;
          start ?? (start = token.offset);
          atNewline = false;
          hasSpace = false;
          reqSpace = true;
          break;
        }
        case indicator:
          if (anchor || tag)
            onError(token, "BAD_PROP_ORDER", `Anchors and tags must be after the ${token.source} indicator`);
          if (found)
            onError(token, "UNEXPECTED_TOKEN", `Unexpected ${token.source} in ${flow ?? "collection"}`);
          found = token;
          atNewline = indicator === "seq-item-ind" || indicator === "explicit-key-ind";
          hasSpace = false;
          break;
        case "comma":
          if (flow) {
            if (comma)
              onError(token, "UNEXPECTED_TOKEN", `Unexpected , in ${flow}`);
            comma = token;
            atNewline = false;
            hasSpace = false;
            break;
          }
        // else fallthrough
        default:
          onError(token, "UNEXPECTED_TOKEN", `Unexpected ${token.type} token`);
          atNewline = false;
          hasSpace = false;
      }
    }
    const last = tokens[tokens.length - 1];
    const end = last ? last.offset + last.source.length : offset;
    if (reqSpace && next && next.type !== "space" && next.type !== "newline" && next.type !== "comma" && (next.type !== "scalar" || next.source !== "")) {
      onError(next.offset, "MISSING_CHAR", "Tags and anchors must be separated from the next token by white space");
    }
    if (tab && (atNewline && tab.indent <= parentIndent || next?.type === "block-map" || next?.type === "block-seq"))
      onError(tab, "TAB_AS_INDENT", "Tabs are not allowed as indentation");
    return {
      comma,
      found,
      spaceBefore,
      comment,
      hasNewline,
      anchor,
      tag,
      newlineAfterProp,
      end,
      start: start ?? end
    };
  }

  // node_modules/yaml/browser/dist/compose/util-contains-newline.js
  function containsNewline(key) {
    if (!key)
      return null;
    switch (key.type) {
      case "alias":
      case "scalar":
      case "double-quoted-scalar":
      case "single-quoted-scalar":
        if (key.source.includes("\n"))
          return true;
        if (key.end) {
          for (const st of key.end)
            if (st.type === "newline")
              return true;
        }
        return false;
      case "flow-collection":
        for (const it of key.items) {
          for (const st of it.start)
            if (st.type === "newline")
              return true;
          if (it.sep) {
            for (const st of it.sep)
              if (st.type === "newline")
                return true;
          }
          if (containsNewline(it.key) || containsNewline(it.value))
            return true;
        }
        return false;
      default:
        return true;
    }
  }

  // node_modules/yaml/browser/dist/compose/util-flow-indent-check.js
  function flowIndentCheck(indent, fc, onError) {
    if (fc?.type === "flow-collection") {
      const end = fc.end[0];
      if (end.indent === indent && (end.source === "]" || end.source === "}") && containsNewline(fc)) {
        const msg = "Flow end indicator should be more indented than parent";
        onError(end, "BAD_INDENT", msg, true);
      }
    }
  }

  // node_modules/yaml/browser/dist/compose/util-map-includes.js
  function mapIncludes(ctx, items, search) {
    const { uniqueKeys } = ctx.options;
    if (uniqueKeys === false)
      return false;
    const isEqual = typeof uniqueKeys === "function" ? uniqueKeys : (a, b) => a === b || isScalar(a) && isScalar(b) && a.value === b.value;
    return items.some((pair) => isEqual(pair.key, search));
  }

  // node_modules/yaml/browser/dist/compose/resolve-block-map.js
  var startColMsg = "All mapping items must start at the same column";
  function resolveBlockMap({ composeNode: composeNode2, composeEmptyNode: composeEmptyNode2 }, ctx, bm, onError, tag) {
    const NodeClass = tag?.nodeClass ?? YAMLMap;
    const map2 = new NodeClass(ctx.schema);
    if (ctx.atRoot)
      ctx.atRoot = false;
    let offset = bm.offset;
    let commentEnd = null;
    for (const collItem of bm.items) {
      const { start, key, sep, value } = collItem;
      const keyProps = resolveProps(start, {
        indicator: "explicit-key-ind",
        next: key ?? sep?.[0],
        offset,
        onError,
        parentIndent: bm.indent,
        startOnNewline: true
      });
      const implicitKey = !keyProps.found;
      if (implicitKey) {
        if (key) {
          if (key.type === "block-seq")
            onError(offset, "BLOCK_AS_IMPLICIT_KEY", "A block sequence may not be used as an implicit map key");
          else if ("indent" in key && key.indent !== bm.indent)
            onError(offset, "BAD_INDENT", startColMsg);
        }
        if (!keyProps.anchor && !keyProps.tag && !sep) {
          commentEnd = keyProps.end;
          if (keyProps.comment) {
            if (map2.comment)
              map2.comment += "\n" + keyProps.comment;
            else
              map2.comment = keyProps.comment;
          }
          continue;
        }
        if (keyProps.newlineAfterProp || containsNewline(key)) {
          onError(key ?? start[start.length - 1], "MULTILINE_IMPLICIT_KEY", "Implicit keys need to be on a single line");
        }
      } else if (keyProps.found?.indent !== bm.indent) {
        onError(offset, "BAD_INDENT", startColMsg);
      }
      ctx.atKey = true;
      const keyStart = keyProps.end;
      const keyNode = key ? composeNode2(ctx, key, keyProps, onError) : composeEmptyNode2(ctx, keyStart, start, null, keyProps, onError);
      if (ctx.schema.compat)
        flowIndentCheck(bm.indent, key, onError);
      ctx.atKey = false;
      if (mapIncludes(ctx, map2.items, keyNode))
        onError(keyStart, "DUPLICATE_KEY", "Map keys must be unique");
      const valueProps = resolveProps(sep ?? [], {
        indicator: "map-value-ind",
        next: value,
        offset: keyNode.range[2],
        onError,
        parentIndent: bm.indent,
        startOnNewline: !key || key.type === "block-scalar"
      });
      offset = valueProps.end;
      if (valueProps.found) {
        if (implicitKey) {
          if (value?.type === "block-map" && !valueProps.hasNewline)
            onError(offset, "BLOCK_AS_IMPLICIT_KEY", "Nested mappings are not allowed in compact mappings");
          if (ctx.options.strict && keyProps.start < valueProps.found.offset - 1024)
            onError(keyNode.range, "KEY_OVER_1024_CHARS", "The : indicator must be at most 1024 chars after the start of an implicit block mapping key");
        }
        const valueNode = value ? composeNode2(ctx, value, valueProps, onError) : composeEmptyNode2(ctx, offset, sep, null, valueProps, onError);
        if (ctx.schema.compat)
          flowIndentCheck(bm.indent, value, onError);
        offset = valueNode.range[2];
        const pair = new Pair(keyNode, valueNode);
        if (ctx.options.keepSourceTokens)
          pair.srcToken = collItem;
        map2.items.push(pair);
      } else {
        if (implicitKey)
          onError(keyNode.range, "MISSING_CHAR", "Implicit map keys need to be followed by map values");
        if (valueProps.comment) {
          if (keyNode.comment)
            keyNode.comment += "\n" + valueProps.comment;
          else
            keyNode.comment = valueProps.comment;
        }
        const pair = new Pair(keyNode);
        if (ctx.options.keepSourceTokens)
          pair.srcToken = collItem;
        map2.items.push(pair);
      }
    }
    if (commentEnd && commentEnd < offset)
      onError(commentEnd, "IMPOSSIBLE", "Map comment with trailing content");
    map2.range = [bm.offset, offset, commentEnd ?? offset];
    return map2;
  }

  // node_modules/yaml/browser/dist/compose/resolve-block-seq.js
  function resolveBlockSeq({ composeNode: composeNode2, composeEmptyNode: composeEmptyNode2 }, ctx, bs, onError, tag) {
    const NodeClass = tag?.nodeClass ?? YAMLSeq;
    const seq2 = new NodeClass(ctx.schema);
    if (ctx.atRoot)
      ctx.atRoot = false;
    if (ctx.atKey)
      ctx.atKey = false;
    let offset = bs.offset;
    let commentEnd = null;
    for (const { start, value } of bs.items) {
      const props = resolveProps(start, {
        indicator: "seq-item-ind",
        next: value,
        offset,
        onError,
        parentIndent: bs.indent,
        startOnNewline: true
      });
      if (!props.found) {
        if (props.anchor || props.tag || value) {
          if (value?.type === "block-seq")
            onError(props.end, "BAD_INDENT", "All sequence items must start at the same column");
          else
            onError(offset, "MISSING_CHAR", "Sequence item without - indicator");
        } else {
          commentEnd = props.end;
          if (props.comment)
            seq2.comment = props.comment;
          continue;
        }
      }
      const node = value ? composeNode2(ctx, value, props, onError) : composeEmptyNode2(ctx, props.end, start, null, props, onError);
      if (ctx.schema.compat)
        flowIndentCheck(bs.indent, value, onError);
      offset = node.range[2];
      seq2.items.push(node);
    }
    seq2.range = [bs.offset, offset, commentEnd ?? offset];
    return seq2;
  }

  // node_modules/yaml/browser/dist/compose/resolve-end.js
  function resolveEnd(end, offset, reqSpace, onError) {
    let comment = "";
    if (end) {
      let hasSpace = false;
      let sep = "";
      for (const token of end) {
        const { source, type } = token;
        switch (type) {
          case "space":
            hasSpace = true;
            break;
          case "comment": {
            if (reqSpace && !hasSpace)
              onError(token, "MISSING_CHAR", "Comments must be separated from other tokens by white space characters");
            const cb = source.substring(1) || " ";
            if (!comment)
              comment = cb;
            else
              comment += sep + cb;
            sep = "";
            break;
          }
          case "newline":
            if (comment)
              sep += source;
            hasSpace = true;
            break;
          default:
            onError(token, "UNEXPECTED_TOKEN", `Unexpected ${type} at node end`);
        }
        offset += source.length;
      }
    }
    return { comment, offset };
  }

  // node_modules/yaml/browser/dist/compose/resolve-flow-collection.js
  var blockMsg = "Block collections are not allowed within flow collections";
  var isBlock = (token) => token && (token.type === "block-map" || token.type === "block-seq");
  function resolveFlowCollection({ composeNode: composeNode2, composeEmptyNode: composeEmptyNode2 }, ctx, fc, onError, tag) {
    const isMap2 = fc.start.source === "{";
    const fcName = isMap2 ? "flow map" : "flow sequence";
    const NodeClass = tag?.nodeClass ?? (isMap2 ? YAMLMap : YAMLSeq);
    const coll = new NodeClass(ctx.schema);
    coll.flow = true;
    const atRoot = ctx.atRoot;
    if (atRoot)
      ctx.atRoot = false;
    if (ctx.atKey)
      ctx.atKey = false;
    let offset = fc.offset + fc.start.source.length;
    for (let i = 0; i < fc.items.length; ++i) {
      const collItem = fc.items[i];
      const { start, key, sep, value } = collItem;
      const props = resolveProps(start, {
        flow: fcName,
        indicator: "explicit-key-ind",
        next: key ?? sep?.[0],
        offset,
        onError,
        parentIndent: fc.indent,
        startOnNewline: false
      });
      if (!props.found) {
        if (!props.anchor && !props.tag && !sep && !value) {
          if (i === 0 && props.comma)
            onError(props.comma, "UNEXPECTED_TOKEN", `Unexpected , in ${fcName}`);
          else if (i < fc.items.length - 1)
            onError(props.start, "UNEXPECTED_TOKEN", `Unexpected empty item in ${fcName}`);
          if (props.comment) {
            if (coll.comment)
              coll.comment += "\n" + props.comment;
            else
              coll.comment = props.comment;
          }
          offset = props.end;
          continue;
        }
        if (!isMap2 && ctx.options.strict && containsNewline(key))
          onError(
            key,
            // checked by containsNewline()
            "MULTILINE_IMPLICIT_KEY",
            "Implicit keys of flow sequence pairs need to be on a single line"
          );
      }
      if (i === 0) {
        if (props.comma)
          onError(props.comma, "UNEXPECTED_TOKEN", `Unexpected , in ${fcName}`);
      } else {
        if (!props.comma)
          onError(props.start, "MISSING_CHAR", `Missing , between ${fcName} items`);
        if (props.comment) {
          let prevItemComment = "";
          loop: for (const st of start) {
            switch (st.type) {
              case "comma":
              case "space":
                break;
              case "comment":
                prevItemComment = st.source.substring(1);
                break loop;
              default:
                break loop;
            }
          }
          if (prevItemComment) {
            let prev = coll.items[coll.items.length - 1];
            if (isPair(prev))
              prev = prev.value ?? prev.key;
            if (prev.comment)
              prev.comment += "\n" + prevItemComment;
            else
              prev.comment = prevItemComment;
            props.comment = props.comment.substring(prevItemComment.length + 1);
          }
        }
      }
      if (!isMap2 && !sep && !props.found) {
        const valueNode = value ? composeNode2(ctx, value, props, onError) : composeEmptyNode2(ctx, props.end, sep, null, props, onError);
        coll.items.push(valueNode);
        offset = valueNode.range[2];
        if (isBlock(value))
          onError(valueNode.range, "BLOCK_IN_FLOW", blockMsg);
      } else {
        ctx.atKey = true;
        const keyStart = props.end;
        const keyNode = key ? composeNode2(ctx, key, props, onError) : composeEmptyNode2(ctx, keyStart, start, null, props, onError);
        if (isBlock(key))
          onError(keyNode.range, "BLOCK_IN_FLOW", blockMsg);
        ctx.atKey = false;
        const valueProps = resolveProps(sep ?? [], {
          flow: fcName,
          indicator: "map-value-ind",
          next: value,
          offset: keyNode.range[2],
          onError,
          parentIndent: fc.indent,
          startOnNewline: false
        });
        if (valueProps.found) {
          if (!isMap2 && !props.found && ctx.options.strict) {
            if (sep)
              for (const st of sep) {
                if (st === valueProps.found)
                  break;
                if (st.type === "newline") {
                  onError(st, "MULTILINE_IMPLICIT_KEY", "Implicit keys of flow sequence pairs need to be on a single line");
                  break;
                }
              }
            if (props.start < valueProps.found.offset - 1024)
              onError(valueProps.found, "KEY_OVER_1024_CHARS", "The : indicator must be at most 1024 chars after the start of an implicit flow sequence key");
          }
        } else if (value) {
          if ("source" in value && value.source?.[0] === ":")
            onError(value, "MISSING_CHAR", `Missing space after : in ${fcName}`);
          else
            onError(valueProps.start, "MISSING_CHAR", `Missing , or : between ${fcName} items`);
        }
        const valueNode = value ? composeNode2(ctx, value, valueProps, onError) : valueProps.found ? composeEmptyNode2(ctx, valueProps.end, sep, null, valueProps, onError) : null;
        if (valueNode) {
          if (isBlock(value))
            onError(valueNode.range, "BLOCK_IN_FLOW", blockMsg);
        } else if (valueProps.comment) {
          if (keyNode.comment)
            keyNode.comment += "\n" + valueProps.comment;
          else
            keyNode.comment = valueProps.comment;
        }
        const pair = new Pair(keyNode, valueNode);
        if (ctx.options.keepSourceTokens)
          pair.srcToken = collItem;
        if (isMap2) {
          const map2 = coll;
          if (mapIncludes(ctx, map2.items, keyNode))
            onError(keyStart, "DUPLICATE_KEY", "Map keys must be unique");
          map2.items.push(pair);
        } else {
          const map2 = new YAMLMap(ctx.schema);
          map2.flow = true;
          map2.items.push(pair);
          const endRange = (valueNode ?? keyNode).range;
          map2.range = [keyNode.range[0], endRange[1], endRange[2]];
          coll.items.push(map2);
        }
        offset = valueNode ? valueNode.range[2] : valueProps.end;
      }
    }
    const expectedEnd = isMap2 ? "}" : "]";
    const [ce, ...ee] = fc.end;
    let cePos = offset;
    if (ce?.source === expectedEnd)
      cePos = ce.offset + ce.source.length;
    else {
      const name2 = fcName[0].toUpperCase() + fcName.substring(1);
      const msg = atRoot ? `${name2} must end with a ${expectedEnd}` : `${name2} in block collection must be sufficiently indented and end with a ${expectedEnd}`;
      onError(offset, atRoot ? "MISSING_CHAR" : "BAD_INDENT", msg);
      if (ce && ce.source.length !== 1)
        ee.unshift(ce);
    }
    if (ee.length > 0) {
      const end = resolveEnd(ee, cePos, ctx.options.strict, onError);
      if (end.comment) {
        if (coll.comment)
          coll.comment += "\n" + end.comment;
        else
          coll.comment = end.comment;
      }
      coll.range = [fc.offset, cePos, end.offset];
    } else {
      coll.range = [fc.offset, cePos, cePos];
    }
    return coll;
  }

  // node_modules/yaml/browser/dist/compose/compose-collection.js
  function resolveCollection(CN2, ctx, token, onError, tagName, tag) {
    const coll = token.type === "block-map" ? resolveBlockMap(CN2, ctx, token, onError, tag) : token.type === "block-seq" ? resolveBlockSeq(CN2, ctx, token, onError, tag) : resolveFlowCollection(CN2, ctx, token, onError, tag);
    const Coll = coll.constructor;
    if (tagName === "!" || tagName === Coll.tagName) {
      coll.tag = Coll.tagName;
      return coll;
    }
    if (tagName)
      coll.tag = tagName;
    return coll;
  }
  function composeCollection(CN2, ctx, token, props, onError) {
    const tagToken = props.tag;
    const tagName = !tagToken ? null : ctx.directives.tagName(tagToken.source, (msg) => onError(tagToken, "TAG_RESOLVE_FAILED", msg));
    if (token.type === "block-seq") {
      const { anchor, newlineAfterProp: nl } = props;
      const lastProp = anchor && tagToken ? anchor.offset > tagToken.offset ? anchor : tagToken : anchor ?? tagToken;
      if (lastProp && (!nl || nl.offset < lastProp.offset)) {
        const message = "Missing newline after block sequence props";
        onError(lastProp, "MISSING_CHAR", message);
      }
    }
    const expType = token.type === "block-map" ? "map" : token.type === "block-seq" ? "seq" : token.start.source === "{" ? "map" : "seq";
    if (!tagToken || !tagName || tagName === "!" || tagName === YAMLMap.tagName && expType === "map" || tagName === YAMLSeq.tagName && expType === "seq") {
      return resolveCollection(CN2, ctx, token, onError, tagName);
    }
    let tag = ctx.schema.tags.find((t) => t.tag === tagName && t.collection === expType);
    if (!tag) {
      const kt = ctx.schema.knownTags[tagName];
      if (kt?.collection === expType) {
        ctx.schema.tags.push(Object.assign({}, kt, { default: false }));
        tag = kt;
      } else {
        if (kt) {
          onError(tagToken, "BAD_COLLECTION_TYPE", `${kt.tag} used for ${expType} collection, but expects ${kt.collection ?? "scalar"}`, true);
        } else {
          onError(tagToken, "TAG_RESOLVE_FAILED", `Unresolved tag: ${tagName}`, true);
        }
        return resolveCollection(CN2, ctx, token, onError, tagName);
      }
    }
    const coll = resolveCollection(CN2, ctx, token, onError, tagName, tag);
    const res = tag.resolve?.(coll, (msg) => onError(tagToken, "TAG_RESOLVE_FAILED", msg), ctx.options) ?? coll;
    const node = isNode(res) ? res : new Scalar(res);
    node.range = coll.range;
    node.tag = tagName;
    if (tag?.format)
      node.format = tag.format;
    return node;
  }

  // node_modules/yaml/browser/dist/compose/resolve-block-scalar.js
  function resolveBlockScalar(ctx, scalar, onError) {
    const start = scalar.offset;
    const header = parseBlockScalarHeader(scalar, ctx.options.strict, onError);
    if (!header)
      return { value: "", type: null, comment: "", range: [start, start, start] };
    const type = header.mode === ">" ? Scalar.BLOCK_FOLDED : Scalar.BLOCK_LITERAL;
    const lines = scalar.source ? splitLines(scalar.source) : [];
    let chompStart = lines.length;
    for (let i = lines.length - 1; i >= 0; --i) {
      const content = lines[i][1];
      if (content === "" || content === "\r")
        chompStart = i;
      else
        break;
    }
    if (chompStart === 0) {
      const value2 = header.chomp === "+" && lines.length > 0 ? "\n".repeat(Math.max(1, lines.length - 1)) : "";
      let end2 = start + header.length;
      if (scalar.source)
        end2 += scalar.source.length;
      return { value: value2, type, comment: header.comment, range: [start, end2, end2] };
    }
    let trimIndent = scalar.indent + header.indent;
    let offset = scalar.offset + header.length;
    let contentStart = 0;
    for (let i = 0; i < chompStart; ++i) {
      const [indent, content] = lines[i];
      if (content === "" || content === "\r") {
        if (header.indent === 0 && indent.length > trimIndent)
          trimIndent = indent.length;
      } else {
        if (indent.length < trimIndent) {
          const message = "Block scalars with more-indented leading empty lines must use an explicit indentation indicator";
          onError(offset + indent.length, "MISSING_CHAR", message);
        }
        if (header.indent === 0)
          trimIndent = indent.length;
        contentStart = i;
        if (trimIndent === 0 && !ctx.atRoot) {
          const message = "Block scalar values in collections must be indented";
          onError(offset, "BAD_INDENT", message);
        }
        break;
      }
      offset += indent.length + content.length + 1;
    }
    for (let i = lines.length - 1; i >= chompStart; --i) {
      if (lines[i][0].length > trimIndent)
        chompStart = i + 1;
    }
    let value = "";
    let sep = "";
    let prevMoreIndented = false;
    for (let i = 0; i < contentStart; ++i)
      value += lines[i][0].slice(trimIndent) + "\n";
    for (let i = contentStart; i < chompStart; ++i) {
      let [indent, content] = lines[i];
      offset += indent.length + content.length + 1;
      const crlf = content[content.length - 1] === "\r";
      if (crlf)
        content = content.slice(0, -1);
      if (content && indent.length < trimIndent) {
        const src = header.indent ? "explicit indentation indicator" : "first line";
        const message = `Block scalar lines must not be less indented than their ${src}`;
        onError(offset - content.length - (crlf ? 2 : 1), "BAD_INDENT", message);
        indent = "";
      }
      if (type === Scalar.BLOCK_LITERAL) {
        value += sep + indent.slice(trimIndent) + content;
        sep = "\n";
      } else if (indent.length > trimIndent || content[0] === "	") {
        if (sep === " ")
          sep = "\n";
        else if (!prevMoreIndented && sep === "\n")
          sep = "\n\n";
        value += sep + indent.slice(trimIndent) + content;
        sep = "\n";
        prevMoreIndented = true;
      } else if (content === "") {
        if (sep === "\n")
          value += "\n";
        else
          sep = "\n";
      } else {
        value += sep + content;
        sep = " ";
        prevMoreIndented = false;
      }
    }
    switch (header.chomp) {
      case "-":
        break;
      case "+":
        for (let i = chompStart; i < lines.length; ++i)
          value += "\n" + lines[i][0].slice(trimIndent);
        if (value[value.length - 1] !== "\n")
          value += "\n";
        break;
      default:
        value += "\n";
    }
    const end = start + header.length + scalar.source.length;
    return { value, type, comment: header.comment, range: [start, end, end] };
  }
  function parseBlockScalarHeader({ offset, props }, strict, onError) {
    if (props[0].type !== "block-scalar-header") {
      onError(props[0], "IMPOSSIBLE", "Block scalar header not found");
      return null;
    }
    const { source } = props[0];
    const mode = source[0];
    let indent = 0;
    let chomp = "";
    let error = -1;
    for (let i = 1; i < source.length; ++i) {
      const ch = source[i];
      if (!chomp && (ch === "-" || ch === "+"))
        chomp = ch;
      else {
        const n = Number(ch);
        if (!indent && n)
          indent = n;
        else if (error === -1)
          error = offset + i;
      }
    }
    if (error !== -1)
      onError(error, "UNEXPECTED_TOKEN", `Block scalar header includes extra characters: ${source}`);
    let hasSpace = false;
    let comment = "";
    let length = source.length;
    for (let i = 1; i < props.length; ++i) {
      const token = props[i];
      switch (token.type) {
        case "space":
          hasSpace = true;
        // fallthrough
        case "newline":
          length += token.source.length;
          break;
        case "comment":
          if (strict && !hasSpace) {
            const message = "Comments must be separated from other tokens by white space characters";
            onError(token, "MISSING_CHAR", message);
          }
          length += token.source.length;
          comment = token.source.substring(1);
          break;
        case "error":
          onError(token, "UNEXPECTED_TOKEN", token.message);
          length += token.source.length;
          break;
        /* istanbul ignore next should not happen */
        default: {
          const message = `Unexpected token in block scalar header: ${token.type}`;
          onError(token, "UNEXPECTED_TOKEN", message);
          const ts = token.source;
          if (ts && typeof ts === "string")
            length += ts.length;
        }
      }
    }
    return { mode, indent, chomp, comment, length };
  }
  function splitLines(source) {
    const split = source.split(/\n( *)/);
    const first = split[0];
    const m = first.match(/^( *)/);
    const line0 = m?.[1] ? [m[1], first.slice(m[1].length)] : ["", first];
    const lines = [line0];
    for (let i = 1; i < split.length; i += 2)
      lines.push([split[i], split[i + 1]]);
    return lines;
  }

  // node_modules/yaml/browser/dist/compose/resolve-flow-scalar.js
  function resolveFlowScalar(scalar, strict, onError) {
    const { offset, type, source, end } = scalar;
    let _type;
    let value;
    const _onError = (rel, code, msg) => onError(offset + rel, code, msg);
    switch (type) {
      case "scalar":
        _type = Scalar.PLAIN;
        value = plainValue(source, _onError);
        break;
      case "single-quoted-scalar":
        _type = Scalar.QUOTE_SINGLE;
        value = singleQuotedValue(source, _onError);
        break;
      case "double-quoted-scalar":
        _type = Scalar.QUOTE_DOUBLE;
        value = doubleQuotedValue(source, _onError);
        break;
      /* istanbul ignore next should not happen */
      default:
        onError(scalar, "UNEXPECTED_TOKEN", `Expected a flow scalar value, but found: ${type}`);
        return {
          value: "",
          type: null,
          comment: "",
          range: [offset, offset + source.length, offset + source.length]
        };
    }
    const valueEnd = offset + source.length;
    const re = resolveEnd(end, valueEnd, strict, onError);
    return {
      value,
      type: _type,
      comment: re.comment,
      range: [offset, valueEnd, re.offset]
    };
  }
  function plainValue(source, onError) {
    let badChar = "";
    switch (source[0]) {
      /* istanbul ignore next should not happen */
      case "	":
        badChar = "a tab character";
        break;
      case ",":
        badChar = "flow indicator character ,";
        break;
      case "%":
        badChar = "directive indicator character %";
        break;
      case "|":
      case ">": {
        badChar = `block scalar indicator ${source[0]}`;
        break;
      }
      case "@":
      case "`": {
        badChar = `reserved character ${source[0]}`;
        break;
      }
    }
    if (badChar)
      onError(0, "BAD_SCALAR_START", `Plain value cannot start with ${badChar}`);
    return unfoldLines(source);
  }
  function singleQuotedValue(source, onError) {
    if (source[source.length - 1] !== "'" || source.length === 1)
      onError(source.length, "MISSING_CHAR", "Missing closing 'quote");
    return unfoldLines(source.slice(1, -1)).replace(/''/g, "'");
  }
  function unfoldLines(source) {
    const line = /(.*?)\r?\n/sy;
    let match = line.exec(source);
    if (!match)
      return source;
    let trimEnd, trimBoth;
    try {
      trimEnd = new RegExp("(?<![ 	])[ 	]+$");
      trimBoth = new RegExp("^[ 	]+|(?<![ 	])[ 	]+$", "g");
    } catch {
      trimEnd = /[ \t]+$/;
      trimBoth = /^[ \t]+|[ \t]+$/g;
    }
    let res = match[1].replace(trimEnd, "");
    let sep = " ";
    let pos = line.lastIndex;
    while (match = line.exec(source)) {
      const lm = match[1].replace(trimBoth, "");
      if (lm === "") {
        if (sep === "\n")
          res += sep;
        else
          sep = "\n";
      } else {
        res += sep + lm;
        sep = " ";
      }
      pos = line.lastIndex;
    }
    const last = /[ \t]*(.*)/sy;
    last.lastIndex = pos;
    match = last.exec(source);
    return res + sep + (match?.[1] ?? "");
  }
  function doubleQuotedValue(source, onError) {
    let res = "";
    for (let i = 1; i < source.length - 1; ++i) {
      const ch = source[i];
      if (ch === "\r" && source[i + 1] === "\n")
        continue;
      if (ch === "\n") {
        const { fold, offset } = foldNewline(source, i);
        res += fold;
        i = offset;
      } else if (ch === "\\") {
        let next = source[++i];
        const cc = escapeCodes[next];
        if (cc)
          res += cc;
        else if (next === "\n") {
          next = source[i + 1];
          while (next === " " || next === "	")
            next = source[++i + 1];
        } else if (next === "\r" && source[i + 1] === "\n") {
          next = source[++i + 1];
          while (next === " " || next === "	")
            next = source[++i + 1];
        } else if (next === "x" || next === "u" || next === "U") {
          const length = next === "x" ? 2 : next === "u" ? 4 : 8;
          res += parseCharCode(source, i + 1, length, onError);
          i += length;
        } else {
          const raw = source.substr(i - 1, 2);
          onError(i - 1, "BAD_DQ_ESCAPE", `Invalid escape sequence ${raw}`);
          res += raw;
        }
      } else if (ch === " " || ch === "	") {
        const wsStart = i;
        let next = source[i + 1];
        while (next === " " || next === "	")
          next = source[++i + 1];
        if (next !== "\n" && !(next === "\r" && source[i + 2] === "\n"))
          res += i > wsStart ? source.slice(wsStart, i + 1) : ch;
      } else {
        res += ch;
      }
    }
    if (source[source.length - 1] !== '"' || source.length === 1)
      onError(source.length, "MISSING_CHAR", 'Missing closing "quote');
    return res;
  }
  function foldNewline(source, offset) {
    let fold = "";
    let ch = source[offset + 1];
    while (ch === " " || ch === "	" || ch === "\n" || ch === "\r") {
      if (ch === "\r" && source[offset + 2] !== "\n")
        break;
      if (ch === "\n")
        fold += "\n";
      offset += 1;
      ch = source[offset + 1];
    }
    if (!fold)
      fold = " ";
    return { fold, offset };
  }
  var escapeCodes = {
    "0": "\0",
    // null character
    a: "\x07",
    // bell character
    b: "\b",
    // backspace
    e: "\x1B",
    // escape character
    f: "\f",
    // form feed
    n: "\n",
    // line feed
    r: "\r",
    // carriage return
    t: "	",
    // horizontal tab
    v: "\v",
    // vertical tab
    N: "\x85",
    // Unicode next line
    _: "\xA0",
    // Unicode non-breaking space
    L: "\u2028",
    // Unicode line separator
    P: "\u2029",
    // Unicode paragraph separator
    " ": " ",
    '"': '"',
    "/": "/",
    "\\": "\\",
    "	": "	"
  };
  function parseCharCode(source, offset, length, onError) {
    const cc = source.substr(offset, length);
    const ok = cc.length === length && /^[0-9a-fA-F]+$/.test(cc);
    const code = ok ? parseInt(cc, 16) : NaN;
    try {
      return String.fromCodePoint(code);
    } catch {
      const raw = source.substr(offset - 2, length + 2);
      onError(offset - 2, "BAD_DQ_ESCAPE", `Invalid escape sequence ${raw}`);
      return raw;
    }
  }

  // node_modules/yaml/browser/dist/compose/compose-scalar.js
  function composeScalar(ctx, token, tagToken, onError) {
    const { value, type, comment, range } = token.type === "block-scalar" ? resolveBlockScalar(ctx, token, onError) : resolveFlowScalar(token, ctx.options.strict, onError);
    const tagName = tagToken ? ctx.directives.tagName(tagToken.source, (msg) => onError(tagToken, "TAG_RESOLVE_FAILED", msg)) : null;
    let tag;
    if (ctx.options.stringKeys && ctx.atKey) {
      tag = ctx.schema[SCALAR];
    } else if (tagName)
      tag = findScalarTagByName(ctx.schema, value, tagName, tagToken, onError);
    else if (token.type === "scalar")
      tag = findScalarTagByTest(ctx, value, token, onError);
    else
      tag = ctx.schema[SCALAR];
    let scalar;
    try {
      const res = tag.resolve(value, (msg) => onError(tagToken ?? token, "TAG_RESOLVE_FAILED", msg), ctx.options);
      scalar = isScalar(res) ? res : new Scalar(res);
    } catch (error) {
      const msg = error instanceof Error ? error.message : String(error);
      onError(tagToken ?? token, "TAG_RESOLVE_FAILED", msg);
      scalar = new Scalar(value);
    }
    scalar.range = range;
    scalar.source = value;
    if (type)
      scalar.type = type;
    if (tagName)
      scalar.tag = tagName;
    if (tag.format)
      scalar.format = tag.format;
    if (comment)
      scalar.comment = comment;
    return scalar;
  }
  function findScalarTagByName(schema4, value, tagName, tagToken, onError) {
    if (tagName === "!")
      return schema4[SCALAR];
    const matchWithTest = [];
    for (const tag of schema4.tags) {
      if (!tag.collection && tag.tag === tagName) {
        if (tag.default && tag.test)
          matchWithTest.push(tag);
        else
          return tag;
      }
    }
    for (const tag of matchWithTest)
      if (tag.test?.test(value))
        return tag;
    const kt = schema4.knownTags[tagName];
    if (kt && !kt.collection) {
      schema4.tags.push(Object.assign({}, kt, { default: false, test: void 0 }));
      return kt;
    }
    onError(tagToken, "TAG_RESOLVE_FAILED", `Unresolved tag: ${tagName}`, tagName !== "tag:yaml.org,2002:str");
    return schema4[SCALAR];
  }
  function findScalarTagByTest({ atKey, directives, schema: schema4 }, value, token, onError) {
    const tag = schema4.tags.find((tag2) => (tag2.default === true || atKey && tag2.default === "key") && tag2.test?.test(value)) || schema4[SCALAR];
    if (schema4.compat) {
      const compat = schema4.compat.find((tag2) => tag2.default && tag2.test?.test(value)) ?? schema4[SCALAR];
      if (tag.tag !== compat.tag) {
        const ts = directives.tagString(tag.tag);
        const cs = directives.tagString(compat.tag);
        const msg = `Value may be parsed as either ${ts} or ${cs}`;
        onError(token, "TAG_RESOLVE_FAILED", msg, true);
      }
    }
    return tag;
  }

  // node_modules/yaml/browser/dist/compose/util-empty-scalar-position.js
  function emptyScalarPosition(offset, before, pos) {
    if (before) {
      pos ?? (pos = before.length);
      for (let i = pos - 1; i >= 0; --i) {
        let st = before[i];
        switch (st.type) {
          case "space":
          case "comment":
          case "newline":
            offset -= st.source.length;
            continue;
        }
        st = before[++i];
        while (st?.type === "space") {
          offset += st.source.length;
          st = before[++i];
        }
        break;
      }
    }
    return offset;
  }

  // node_modules/yaml/browser/dist/compose/compose-node.js
  var CN = { composeNode, composeEmptyNode };
  function composeNode(ctx, token, props, onError) {
    const atKey = ctx.atKey;
    const { spaceBefore, comment, anchor, tag } = props;
    let node;
    let isSrcToken = true;
    switch (token.type) {
      case "alias":
        node = composeAlias(ctx, token, onError);
        if (anchor || tag)
          onError(token, "ALIAS_PROPS", "An alias node must not specify any properties");
        break;
      case "scalar":
      case "single-quoted-scalar":
      case "double-quoted-scalar":
      case "block-scalar":
        node = composeScalar(ctx, token, tag, onError);
        if (anchor)
          node.anchor = anchor.source.substring(1);
        break;
      case "block-map":
      case "block-seq":
      case "flow-collection":
        try {
          node = composeCollection(CN, ctx, token, props, onError);
          if (anchor)
            node.anchor = anchor.source.substring(1);
        } catch (error) {
          const message = error instanceof Error ? error.message : String(error);
          onError(token, "RESOURCE_EXHAUSTION", message);
        }
        break;
      default: {
        const message = token.type === "error" ? token.message : `Unsupported token (type: ${token.type})`;
        onError(token, "UNEXPECTED_TOKEN", message);
        isSrcToken = false;
      }
    }
    node ?? (node = composeEmptyNode(ctx, token.offset, void 0, null, props, onError));
    if (anchor && node.anchor === "")
      onError(anchor, "BAD_ALIAS", "Anchor cannot be an empty string");
    if (atKey && ctx.options.stringKeys && (!isScalar(node) || typeof node.value !== "string" || node.tag && node.tag !== "tag:yaml.org,2002:str")) {
      const msg = "With stringKeys, all keys must be strings";
      onError(tag ?? token, "NON_STRING_KEY", msg);
    }
    if (spaceBefore)
      node.spaceBefore = true;
    if (comment) {
      if (token.type === "scalar" && token.source === "")
        node.comment = comment;
      else
        node.commentBefore = comment;
    }
    if (ctx.options.keepSourceTokens && isSrcToken)
      node.srcToken = token;
    return node;
  }
  function composeEmptyNode(ctx, offset, before, pos, { spaceBefore, comment, anchor, tag, end }, onError) {
    const token = {
      type: "scalar",
      offset: emptyScalarPosition(offset, before, pos),
      indent: -1,
      source: ""
    };
    const node = composeScalar(ctx, token, tag, onError);
    if (anchor) {
      node.anchor = anchor.source.substring(1);
      if (node.anchor === "")
        onError(anchor, "BAD_ALIAS", "Anchor cannot be an empty string");
    }
    if (spaceBefore)
      node.spaceBefore = true;
    if (comment) {
      node.comment = comment;
      node.range[2] = end;
    }
    return node;
  }
  function composeAlias({ options }, { offset, source, end }, onError) {
    const alias = new Alias(source.substring(1));
    if (alias.source === "")
      onError(offset, "BAD_ALIAS", "Alias cannot be an empty string");
    if (alias.source.endsWith(":"))
      onError(offset + source.length - 1, "BAD_ALIAS", "Alias ending in : is ambiguous", true);
    const valueEnd = offset + source.length;
    const re = resolveEnd(end, valueEnd, options.strict, onError);
    alias.range = [offset, valueEnd, re.offset];
    if (re.comment)
      alias.comment = re.comment;
    return alias;
  }

  // node_modules/yaml/browser/dist/compose/compose-doc.js
  function composeDoc(options, directives, { offset, start, value, end }, onError) {
    const opts = Object.assign({ _directives: directives }, options);
    const doc = new Document(void 0, opts);
    const ctx = {
      atKey: false,
      atRoot: true,
      directives: doc.directives,
      options: doc.options,
      schema: doc.schema
    };
    const props = resolveProps(start, {
      indicator: "doc-start",
      next: value ?? end?.[0],
      offset,
      onError,
      parentIndent: 0,
      startOnNewline: true
    });
    if (props.found) {
      doc.directives.docStart = true;
      if (value && (value.type === "block-map" || value.type === "block-seq") && !props.hasNewline)
        onError(props.end, "MISSING_CHAR", "Block collection cannot start on same line with directives-end marker");
    }
    doc.contents = value ? composeNode(ctx, value, props, onError) : composeEmptyNode(ctx, props.end, start, null, props, onError);
    const contentEnd = doc.contents.range[2];
    const re = resolveEnd(end, contentEnd, false, onError);
    if (re.comment)
      doc.comment = re.comment;
    doc.range = [offset, contentEnd, re.offset];
    return doc;
  }

  // node_modules/yaml/browser/dist/compose/composer.js
  function getErrorPos(src) {
    if (typeof src === "number")
      return [src, src + 1];
    if (Array.isArray(src))
      return src.length === 2 ? src : [src[0], src[1]];
    const { offset, source } = src;
    return [offset, offset + (typeof source === "string" ? source.length : 1)];
  }
  function parsePrelude(prelude) {
    let comment = "";
    let atComment = false;
    let afterEmptyLine = false;
    for (let i = 0; i < prelude.length; ++i) {
      const source = prelude[i];
      switch (source[0]) {
        case "#":
          comment += (comment === "" ? "" : afterEmptyLine ? "\n\n" : "\n") + (source.substring(1) || " ");
          atComment = true;
          afterEmptyLine = false;
          break;
        case "%":
          if (prelude[i + 1]?.[0] !== "#")
            i += 1;
          atComment = false;
          break;
        default:
          if (!atComment)
            afterEmptyLine = true;
          atComment = false;
      }
    }
    return { comment, afterEmptyLine };
  }
  var Composer = class {
    constructor(options = {}) {
      this.doc = null;
      this.atDirectives = false;
      this.prelude = [];
      this.errors = [];
      this.warnings = [];
      this.onError = (source, code, message, warning) => {
        const pos = getErrorPos(source);
        if (warning)
          this.warnings.push(new YAMLWarning(pos, code, message));
        else
          this.errors.push(new YAMLParseError(pos, code, message));
      };
      this.directives = new Directives({ version: options.version || "1.2" });
      this.options = options;
    }
    decorate(doc, afterDoc) {
      const { comment, afterEmptyLine } = parsePrelude(this.prelude);
      if (comment) {
        const dc = doc.contents;
        if (afterDoc) {
          doc.comment = doc.comment ? `${doc.comment}
${comment}` : comment;
        } else if (afterEmptyLine || doc.directives.docStart || !dc) {
          doc.commentBefore = comment;
        } else if (isCollection(dc) && !dc.flow && dc.items.length > 0) {
          let it = dc.items[0];
          if (isPair(it))
            it = it.key;
          const cb = it.commentBefore;
          it.commentBefore = cb ? `${comment}
${cb}` : comment;
        } else {
          const cb = dc.commentBefore;
          dc.commentBefore = cb ? `${comment}
${cb}` : comment;
        }
      }
      if (afterDoc) {
        for (let i = 0; i < this.errors.length; ++i)
          doc.errors.push(this.errors[i]);
        for (let i = 0; i < this.warnings.length; ++i)
          doc.warnings.push(this.warnings[i]);
      } else {
        doc.errors = this.errors;
        doc.warnings = this.warnings;
      }
      this.prelude = [];
      this.errors = [];
      this.warnings = [];
    }
    /**
     * Current stream status information.
     *
     * Mostly useful at the end of input for an empty stream.
     */
    streamInfo() {
      return {
        comment: parsePrelude(this.prelude).comment,
        directives: this.directives,
        errors: this.errors,
        warnings: this.warnings
      };
    }
    /**
     * Compose tokens into documents.
     *
     * @param forceDoc - If the stream contains no document, still emit a final document including any comments and directives that would be applied to a subsequent document.
     * @param endOffset - Should be set if `forceDoc` is also set, to set the document range end and to indicate errors correctly.
     */
    *compose(tokens, forceDoc = false, endOffset = -1) {
      for (const token of tokens)
        yield* this.next(token);
      yield* this.end(forceDoc, endOffset);
    }
    /** Advance the composer by one CST token. */
    *next(token) {
      switch (token.type) {
        case "directive":
          this.directives.add(token.source, (offset, message, warning) => {
            const pos = getErrorPos(token);
            pos[0] += offset;
            this.onError(pos, "BAD_DIRECTIVE", message, warning);
          });
          this.prelude.push(token.source);
          this.atDirectives = true;
          break;
        case "document": {
          const doc = composeDoc(this.options, this.directives, token, this.onError);
          if (this.atDirectives && !doc.directives.docStart)
            this.onError(token, "MISSING_CHAR", "Missing directives-end/doc-start indicator line");
          this.decorate(doc, false);
          if (this.doc)
            yield this.doc;
          this.doc = doc;
          this.atDirectives = false;
          break;
        }
        case "byte-order-mark":
        case "space":
          break;
        case "comment":
        case "newline":
          this.prelude.push(token.source);
          break;
        case "error": {
          const msg = token.source ? `${token.message}: ${JSON.stringify(token.source)}` : token.message;
          const error = new YAMLParseError(getErrorPos(token), "UNEXPECTED_TOKEN", msg);
          if (this.atDirectives || !this.doc)
            this.errors.push(error);
          else
            this.doc.errors.push(error);
          break;
        }
        case "doc-end": {
          if (!this.doc) {
            const msg = "Unexpected doc-end without preceding document";
            this.errors.push(new YAMLParseError(getErrorPos(token), "UNEXPECTED_TOKEN", msg));
            break;
          }
          this.doc.directives.docEnd = true;
          const end = resolveEnd(token.end, token.offset + token.source.length, this.doc.options.strict, this.onError);
          this.decorate(this.doc, true);
          if (end.comment) {
            const dc = this.doc.comment;
            this.doc.comment = dc ? `${dc}
${end.comment}` : end.comment;
          }
          this.doc.range[2] = end.offset;
          break;
        }
        default:
          this.errors.push(new YAMLParseError(getErrorPos(token), "UNEXPECTED_TOKEN", `Unsupported token ${token.type}`));
      }
    }
    /**
     * Call at end of input to yield any remaining document.
     *
     * @param forceDoc - If the stream contains no document, still emit a final document including any comments and directives that would be applied to a subsequent document.
     * @param endOffset - Should be set if `forceDoc` is also set, to set the document range end and to indicate errors correctly.
     */
    *end(forceDoc = false, endOffset = -1) {
      if (this.doc) {
        this.decorate(this.doc, true);
        yield this.doc;
        this.doc = null;
      } else if (forceDoc) {
        const opts = Object.assign({ _directives: this.directives }, this.options);
        const doc = new Document(void 0, opts);
        if (this.atDirectives)
          this.onError(endOffset, "MISSING_CHAR", "Missing directives-end indicator line");
        doc.range = [0, endOffset, endOffset];
        this.decorate(doc, false);
        yield doc;
      }
    }
  };

  // node_modules/yaml/browser/dist/parse/cst.js
  var cst_exports = {};
  __export(cst_exports, {
    BOM: () => BOM,
    DOCUMENT: () => DOCUMENT,
    FLOW_END: () => FLOW_END,
    SCALAR: () => SCALAR2,
    createScalarToken: () => createScalarToken,
    isCollection: () => isCollection2,
    isScalar: () => isScalar2,
    prettyToken: () => prettyToken,
    resolveAsScalar: () => resolveAsScalar,
    setScalarValue: () => setScalarValue,
    stringify: () => stringify2,
    tokenType: () => tokenType,
    visit: () => visit2
  });

  // node_modules/yaml/browser/dist/parse/cst-scalar.js
  function resolveAsScalar(token, strict = true, onError) {
    if (token) {
      const _onError = (pos, code, message) => {
        const offset = typeof pos === "number" ? pos : Array.isArray(pos) ? pos[0] : pos.offset;
        if (onError)
          onError(offset, code, message);
        else
          throw new YAMLParseError([offset, offset + 1], code, message);
      };
      switch (token.type) {
        case "scalar":
        case "single-quoted-scalar":
        case "double-quoted-scalar":
          return resolveFlowScalar(token, strict, _onError);
        case "block-scalar":
          return resolveBlockScalar({ options: { strict } }, token, _onError);
      }
    }
    return null;
  }
  function createScalarToken(value, context) {
    const { implicitKey = false, indent, inFlow = false, offset = -1, type = "PLAIN" } = context;
    const source = stringifyString({ type, value }, {
      implicitKey,
      indent: indent > 0 ? " ".repeat(indent) : "",
      inFlow,
      options: { blockQuote: true, lineWidth: -1 }
    });
    const end = context.end ?? [
      { type: "newline", offset: -1, indent, source: "\n" }
    ];
    switch (source[0]) {
      case "|":
      case ">": {
        const he = source.indexOf("\n");
        const head = source.substring(0, he);
        const body = source.substring(he + 1) + "\n";
        const props = [
          { type: "block-scalar-header", offset, indent, source: head }
        ];
        if (!addEndtoBlockProps(props, end))
          props.push({ type: "newline", offset: -1, indent, source: "\n" });
        return { type: "block-scalar", offset, indent, props, source: body };
      }
      case '"':
        return { type: "double-quoted-scalar", offset, indent, source, end };
      case "'":
        return { type: "single-quoted-scalar", offset, indent, source, end };
      default:
        return { type: "scalar", offset, indent, source, end };
    }
  }
  function setScalarValue(token, value, context = {}) {
    let { afterKey = false, implicitKey = false, inFlow = false, type } = context;
    let indent = "indent" in token ? token.indent : null;
    if (afterKey && typeof indent === "number")
      indent += 2;
    if (!type)
      switch (token.type) {
        case "single-quoted-scalar":
          type = "QUOTE_SINGLE";
          break;
        case "double-quoted-scalar":
          type = "QUOTE_DOUBLE";
          break;
        case "block-scalar": {
          const header = token.props[0];
          if (header.type !== "block-scalar-header")
            throw new Error("Invalid block scalar header");
          type = header.source[0] === ">" ? "BLOCK_FOLDED" : "BLOCK_LITERAL";
          break;
        }
        default:
          type = "PLAIN";
      }
    const source = stringifyString({ type, value }, {
      implicitKey: implicitKey || indent === null,
      indent: indent !== null && indent > 0 ? " ".repeat(indent) : "",
      inFlow,
      options: { blockQuote: true, lineWidth: -1 }
    });
    switch (source[0]) {
      case "|":
      case ">":
        setBlockScalarValue(token, source);
        break;
      case '"':
        setFlowScalarValue(token, source, "double-quoted-scalar");
        break;
      case "'":
        setFlowScalarValue(token, source, "single-quoted-scalar");
        break;
      default:
        setFlowScalarValue(token, source, "scalar");
    }
  }
  function setBlockScalarValue(token, source) {
    const he = source.indexOf("\n");
    const head = source.substring(0, he);
    const body = source.substring(he + 1) + "\n";
    if (token.type === "block-scalar") {
      const header = token.props[0];
      if (header.type !== "block-scalar-header")
        throw new Error("Invalid block scalar header");
      header.source = head;
      token.source = body;
    } else {
      const { offset } = token;
      const indent = "indent" in token ? token.indent : -1;
      const props = [
        { type: "block-scalar-header", offset, indent, source: head }
      ];
      if (!addEndtoBlockProps(props, "end" in token ? token.end : void 0))
        props.push({ type: "newline", offset: -1, indent, source: "\n" });
      for (const key of Object.keys(token))
        if (key !== "type" && key !== "offset")
          delete token[key];
      Object.assign(token, { type: "block-scalar", indent, props, source: body });
    }
  }
  function addEndtoBlockProps(props, end) {
    if (end)
      for (const st of end)
        switch (st.type) {
          case "space":
          case "comment":
            props.push(st);
            break;
          case "newline":
            props.push(st);
            return true;
        }
    return false;
  }
  function setFlowScalarValue(token, source, type) {
    switch (token.type) {
      case "scalar":
      case "double-quoted-scalar":
      case "single-quoted-scalar":
        token.type = type;
        token.source = source;
        break;
      case "block-scalar": {
        const end = token.props.slice(1);
        let oa = source.length;
        if (token.props[0].type === "block-scalar-header")
          oa -= token.props[0].source.length;
        for (const tok of end)
          tok.offset += oa;
        delete token.props;
        Object.assign(token, { type, source, end });
        break;
      }
      case "block-map":
      case "block-seq": {
        const offset = token.offset + source.length;
        const nl = { type: "newline", offset, indent: token.indent, source: "\n" };
        delete token.items;
        Object.assign(token, { type, source, end: [nl] });
        break;
      }
      default: {
        const indent = "indent" in token ? token.indent : -1;
        const end = "end" in token && Array.isArray(token.end) ? token.end.filter((st) => st.type === "space" || st.type === "comment" || st.type === "newline") : [];
        for (const key of Object.keys(token))
          if (key !== "type" && key !== "offset")
            delete token[key];
        Object.assign(token, { type, indent, source, end });
      }
    }
  }

  // node_modules/yaml/browser/dist/parse/cst-stringify.js
  var stringify2 = (cst) => "type" in cst ? stringifyToken(cst) : stringifyItem(cst);
  function stringifyToken(token) {
    switch (token.type) {
      case "block-scalar": {
        let res = "";
        for (const tok of token.props)
          res += stringifyToken(tok);
        return res + token.source;
      }
      case "block-map":
      case "block-seq": {
        let res = "";
        for (const item of token.items)
          res += stringifyItem(item);
        return res;
      }
      case "flow-collection": {
        let res = token.start.source;
        for (const item of token.items)
          res += stringifyItem(item);
        for (const st of token.end)
          res += st.source;
        return res;
      }
      case "document": {
        let res = stringifyItem(token);
        if (token.end)
          for (const st of token.end)
            res += st.source;
        return res;
      }
      default: {
        let res = token.source;
        if ("end" in token && token.end)
          for (const st of token.end)
            res += st.source;
        return res;
      }
    }
  }
  function stringifyItem({ start, key, sep, value }) {
    let res = "";
    for (const st of start)
      res += st.source;
    if (key)
      res += stringifyToken(key);
    if (sep)
      for (const st of sep)
        res += st.source;
    if (value)
      res += stringifyToken(value);
    return res;
  }

  // node_modules/yaml/browser/dist/parse/cst-visit.js
  var BREAK2 = Symbol("break visit");
  var SKIP2 = Symbol("skip children");
  var REMOVE2 = Symbol("remove item");
  function visit2(cst, visitor) {
    if ("type" in cst && cst.type === "document")
      cst = { start: cst.start, value: cst.value };
    _visit(Object.freeze([]), cst, visitor);
  }
  visit2.BREAK = BREAK2;
  visit2.SKIP = SKIP2;
  visit2.REMOVE = REMOVE2;
  visit2.itemAtPath = (cst, path) => {
    let item = cst;
    for (const [field, index] of path) {
      const tok = item?.[field];
      if (tok && "items" in tok) {
        item = tok.items[index];
      } else
        return void 0;
    }
    return item;
  };
  visit2.parentCollection = (cst, path) => {
    const parent = visit2.itemAtPath(cst, path.slice(0, -1));
    const field = path[path.length - 1][0];
    const coll = parent?.[field];
    if (coll && "items" in coll)
      return coll;
    throw new Error("Parent collection not found");
  };
  function _visit(path, item, visitor) {
    let ctrl = visitor(item, path);
    if (typeof ctrl === "symbol")
      return ctrl;
    for (const field of ["key", "value"]) {
      const token = item[field];
      if (token && "items" in token) {
        for (let i = 0; i < token.items.length; ++i) {
          const ci = _visit(Object.freeze(path.concat([[field, i]])), token.items[i], visitor);
          if (typeof ci === "number")
            i = ci - 1;
          else if (ci === BREAK2)
            return BREAK2;
          else if (ci === REMOVE2) {
            token.items.splice(i, 1);
            i -= 1;
          }
        }
        if (typeof ctrl === "function" && field === "key")
          ctrl = ctrl(item, path);
      }
    }
    return typeof ctrl === "function" ? ctrl(item, path) : ctrl;
  }

  // node_modules/yaml/browser/dist/parse/cst.js
  var BOM = "\uFEFF";
  var DOCUMENT = "";
  var FLOW_END = "";
  var SCALAR2 = "";
  var isCollection2 = (token) => !!token && "items" in token;
  var isScalar2 = (token) => !!token && (token.type === "scalar" || token.type === "single-quoted-scalar" || token.type === "double-quoted-scalar" || token.type === "block-scalar");
  function prettyToken(token) {
    switch (token) {
      case BOM:
        return "<BOM>";
      case DOCUMENT:
        return "<DOC>";
      case FLOW_END:
        return "<FLOW_END>";
      case SCALAR2:
        return "<SCALAR>";
      default:
        return JSON.stringify(token);
    }
  }
  function tokenType(source) {
    switch (source) {
      case BOM:
        return "byte-order-mark";
      case DOCUMENT:
        return "doc-mode";
      case FLOW_END:
        return "flow-error-end";
      case SCALAR2:
        return "scalar";
      case "---":
        return "doc-start";
      case "...":
        return "doc-end";
      case "":
      case "\n":
      case "\r\n":
        return "newline";
      case "-":
        return "seq-item-ind";
      case "?":
        return "explicit-key-ind";
      case ":":
        return "map-value-ind";
      case "{":
        return "flow-map-start";
      case "}":
        return "flow-map-end";
      case "[":
        return "flow-seq-start";
      case "]":
        return "flow-seq-end";
      case ",":
        return "comma";
    }
    switch (source[0]) {
      case " ":
      case "	":
        return "space";
      case "#":
        return "comment";
      case "%":
        return "directive-line";
      case "*":
        return "alias";
      case "&":
        return "anchor";
      case "!":
        return "tag";
      case "'":
        return "single-quoted-scalar";
      case '"':
        return "double-quoted-scalar";
      case "|":
      case ">":
        return "block-scalar-header";
    }
    return null;
  }

  // node_modules/yaml/browser/dist/parse/lexer.js
  function isEmpty(ch) {
    switch (ch) {
      case void 0:
      case " ":
      case "\n":
      case "\r":
      case "	":
        return true;
      default:
        return false;
    }
  }
  var hexDigits = new Set("0123456789ABCDEFabcdef");
  var tagChars = new Set("0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz-#;/?:@&=+$_.!~*'()");
  var flowIndicatorChars = new Set(",[]{}");
  var invalidAnchorChars = new Set(" ,[]{}\n\r	");
  var isNotAnchorChar = (ch) => !ch || invalidAnchorChars.has(ch);
  var Lexer = class {
    constructor() {
      this.atEnd = false;
      this.blockScalarIndent = -1;
      this.blockScalarKeep = false;
      this.buffer = "";
      this.flowKey = false;
      this.flowLevel = 0;
      this.indentNext = 0;
      this.indentValue = 0;
      this.lineEndPos = null;
      this.next = null;
      this.pos = 0;
    }
    /**
     * Generate YAML tokens from the `source` string. If `incomplete`,
     * a part of the last line may be left as a buffer for the next call.
     *
     * @returns A generator of lexical tokens
     */
    *lex(source, incomplete = false) {
      if (source) {
        if (typeof source !== "string")
          throw TypeError("source is not a string");
        this.buffer = this.buffer ? this.buffer + source : source;
        this.lineEndPos = null;
      }
      this.atEnd = !incomplete;
      let next = this.next ?? "stream";
      while (next && (incomplete || this.hasChars(1)))
        next = yield* this.parseNext(next);
    }
    atLineEnd() {
      let i = this.pos;
      let ch = this.buffer[i];
      while (ch === " " || ch === "	")
        ch = this.buffer[++i];
      if (!ch || ch === "#" || ch === "\n")
        return true;
      if (ch === "\r")
        return this.buffer[i + 1] === "\n";
      return false;
    }
    charAt(n) {
      return this.buffer[this.pos + n];
    }
    continueScalar(offset) {
      let ch = this.buffer[offset];
      if (this.indentNext > 0) {
        let indent = 0;
        while (ch === " ")
          ch = this.buffer[++indent + offset];
        if (ch === "\r") {
          const next = this.buffer[indent + offset + 1];
          if (next === "\n" || !next && !this.atEnd)
            return offset + indent + 1;
        }
        return ch === "\n" || indent >= this.indentNext || !ch && !this.atEnd ? offset + indent : -1;
      }
      if (ch === "-" || ch === ".") {
        const dt = this.buffer.substr(offset, 3);
        if ((dt === "---" || dt === "...") && isEmpty(this.buffer[offset + 3]))
          return -1;
      }
      return offset;
    }
    getLine() {
      let end = this.lineEndPos;
      if (typeof end !== "number" || end !== -1 && end < this.pos) {
        end = this.buffer.indexOf("\n", this.pos);
        this.lineEndPos = end;
      }
      if (end === -1)
        return this.atEnd ? this.buffer.substring(this.pos) : null;
      if (this.buffer[end - 1] === "\r")
        end -= 1;
      return this.buffer.substring(this.pos, end);
    }
    hasChars(n) {
      return this.pos + n <= this.buffer.length;
    }
    setNext(state) {
      this.buffer = this.buffer.substring(this.pos);
      this.pos = 0;
      this.lineEndPos = null;
      this.next = state;
      return null;
    }
    peek(n) {
      return this.buffer.substr(this.pos, n);
    }
    *parseNext(next) {
      switch (next) {
        case "stream":
          return yield* this.parseStream();
        case "line-start":
          return yield* this.parseLineStart();
        case "block-start":
          return yield* this.parseBlockStart();
        case "doc":
          return yield* this.parseDocument();
        case "flow":
          return yield* this.parseFlowCollection();
        case "quoted-scalar":
          return yield* this.parseQuotedScalar();
        case "block-scalar":
          return yield* this.parseBlockScalar();
        case "plain-scalar":
          return yield* this.parsePlainScalar();
      }
    }
    *parseStream() {
      let line = this.getLine();
      if (line === null)
        return this.setNext("stream");
      if (line[0] === BOM) {
        yield* this.pushCount(1);
        line = line.substring(1);
      }
      if (line[0] === "%") {
        let dirEnd = line.length;
        let cs = line.indexOf("#");
        while (cs !== -1) {
          const ch = line[cs - 1];
          if (ch === " " || ch === "	") {
            dirEnd = cs - 1;
            break;
          } else {
            cs = line.indexOf("#", cs + 1);
          }
        }
        while (true) {
          const ch = line[dirEnd - 1];
          if (ch === " " || ch === "	")
            dirEnd -= 1;
          else
            break;
        }
        const n = (yield* this.pushCount(dirEnd)) + (yield* this.pushSpaces(true));
        yield* this.pushCount(line.length - n);
        this.pushNewline();
        return "stream";
      }
      if (this.atLineEnd()) {
        const sp = yield* this.pushSpaces(true);
        yield* this.pushCount(line.length - sp);
        yield* this.pushNewline();
        return "stream";
      }
      yield DOCUMENT;
      return yield* this.parseLineStart();
    }
    *parseLineStart() {
      const ch = this.charAt(0);
      if (!ch && !this.atEnd)
        return this.setNext("line-start");
      if (ch === "-" || ch === ".") {
        if (!this.atEnd && !this.hasChars(4))
          return this.setNext("line-start");
        const s = this.peek(3);
        if ((s === "---" || s === "...") && isEmpty(this.charAt(3))) {
          yield* this.pushCount(3);
          this.indentValue = 0;
          this.indentNext = 0;
          return s === "---" ? "doc" : "stream";
        }
      }
      this.indentValue = yield* this.pushSpaces(false);
      if (this.indentNext > this.indentValue && !isEmpty(this.charAt(1)))
        this.indentNext = this.indentValue;
      return yield* this.parseBlockStart();
    }
    *parseBlockStart() {
      const [ch0, ch1] = this.peek(2);
      if (!ch1 && !this.atEnd)
        return this.setNext("block-start");
      if ((ch0 === "-" || ch0 === "?" || ch0 === ":") && isEmpty(ch1)) {
        const n = (yield* this.pushCount(1)) + (yield* this.pushSpaces(true));
        this.indentNext = this.indentValue + 1;
        this.indentValue += n;
        return "block-start";
      }
      return "doc";
    }
    *parseDocument() {
      yield* this.pushSpaces(true);
      const line = this.getLine();
      if (line === null)
        return this.setNext("doc");
      let n = yield* this.pushIndicators();
      switch (line[n]) {
        case "#":
          yield* this.pushCount(line.length - n);
        // fallthrough
        case void 0:
          yield* this.pushNewline();
          return yield* this.parseLineStart();
        case "{":
        case "[":
          yield* this.pushCount(1);
          this.flowKey = false;
          this.flowLevel = 1;
          return "flow";
        case "}":
        case "]":
          yield* this.pushCount(1);
          return "doc";
        case "*":
          yield* this.pushUntil(isNotAnchorChar);
          return "doc";
        case '"':
        case "'":
          return yield* this.parseQuotedScalar();
        case "|":
        case ">":
          n += yield* this.parseBlockScalarHeader();
          n += yield* this.pushSpaces(true);
          yield* this.pushCount(line.length - n);
          yield* this.pushNewline();
          return yield* this.parseBlockScalar();
        default:
          return yield* this.parsePlainScalar();
      }
    }
    *parseFlowCollection() {
      let nl, sp;
      let indent = -1;
      do {
        nl = yield* this.pushNewline();
        if (nl > 0) {
          sp = yield* this.pushSpaces(false);
          this.indentValue = indent = sp;
        } else {
          sp = 0;
        }
        sp += yield* this.pushSpaces(true);
      } while (nl + sp > 0);
      const line = this.getLine();
      if (line === null)
        return this.setNext("flow");
      if (indent !== -1 && indent < this.indentNext && line[0] !== "#" || indent === 0 && (line.startsWith("---") || line.startsWith("...")) && isEmpty(line[3])) {
        const atFlowEndMarker = indent === this.indentNext - 1 && this.flowLevel === 1 && (line[0] === "]" || line[0] === "}");
        if (!atFlowEndMarker) {
          this.flowLevel = 0;
          yield FLOW_END;
          return yield* this.parseLineStart();
        }
      }
      let n = 0;
      while (line[n] === ",") {
        n += yield* this.pushCount(1);
        n += yield* this.pushSpaces(true);
        this.flowKey = false;
      }
      n += yield* this.pushIndicators();
      switch (line[n]) {
        case void 0:
          return "flow";
        case "#":
          yield* this.pushCount(line.length - n);
          return "flow";
        case "{":
        case "[":
          yield* this.pushCount(1);
          this.flowKey = false;
          this.flowLevel += 1;
          return "flow";
        case "}":
        case "]":
          yield* this.pushCount(1);
          this.flowKey = true;
          this.flowLevel -= 1;
          return this.flowLevel ? "flow" : "doc";
        case "*":
          yield* this.pushUntil(isNotAnchorChar);
          return "flow";
        case '"':
        case "'":
          this.flowKey = true;
          return yield* this.parseQuotedScalar();
        case ":": {
          const next = this.charAt(1);
          if (this.flowKey || isEmpty(next) || next === ",") {
            this.flowKey = false;
            yield* this.pushCount(1);
            yield* this.pushSpaces(true);
            return "flow";
          }
        }
        // fallthrough
        default:
          this.flowKey = false;
          return yield* this.parsePlainScalar();
      }
    }
    *parseQuotedScalar() {
      const quote = this.charAt(0);
      let end = this.buffer.indexOf(quote, this.pos + 1);
      if (quote === "'") {
        while (end !== -1 && this.buffer[end + 1] === "'")
          end = this.buffer.indexOf("'", end + 2);
      } else {
        while (end !== -1) {
          let n = 0;
          while (this.buffer[end - 1 - n] === "\\")
            n += 1;
          if (n % 2 === 0)
            break;
          end = this.buffer.indexOf('"', end + 1);
        }
      }
      const qb = this.buffer.substring(0, end);
      let nl = qb.indexOf("\n", this.pos);
      if (nl !== -1) {
        while (nl !== -1) {
          const cs = this.continueScalar(nl + 1);
          if (cs === -1)
            break;
          nl = qb.indexOf("\n", cs);
        }
        if (nl !== -1) {
          end = nl - (qb[nl - 1] === "\r" ? 2 : 1);
        }
      }
      if (end === -1) {
        if (!this.atEnd)
          return this.setNext("quoted-scalar");
        end = this.buffer.length;
      }
      yield* this.pushToIndex(end + 1, false);
      return this.flowLevel ? "flow" : "doc";
    }
    *parseBlockScalarHeader() {
      this.blockScalarIndent = -1;
      this.blockScalarKeep = false;
      let i = this.pos;
      while (true) {
        const ch = this.buffer[++i];
        if (ch === "+")
          this.blockScalarKeep = true;
        else if (ch > "0" && ch <= "9")
          this.blockScalarIndent = Number(ch) - 1;
        else if (ch !== "-")
          break;
      }
      return yield* this.pushUntil((ch) => isEmpty(ch) || ch === "#");
    }
    *parseBlockScalar() {
      let nl = this.pos - 1;
      let indent = 0;
      let ch;
      loop: for (let i2 = this.pos; ch = this.buffer[i2]; ++i2) {
        switch (ch) {
          case " ":
            indent += 1;
            break;
          case "\n":
            nl = i2;
            indent = 0;
            break;
          case "\r": {
            const next = this.buffer[i2 + 1];
            if (!next && !this.atEnd)
              return this.setNext("block-scalar");
            if (next === "\n")
              break;
          }
          // fallthrough
          default:
            break loop;
        }
      }
      if (!ch && !this.atEnd)
        return this.setNext("block-scalar");
      if (indent >= this.indentNext) {
        if (this.blockScalarIndent === -1)
          this.indentNext = indent;
        else {
          this.indentNext = this.blockScalarIndent + (this.indentNext === 0 ? 1 : this.indentNext);
        }
        do {
          const cs = this.continueScalar(nl + 1);
          if (cs === -1)
            break;
          nl = this.buffer.indexOf("\n", cs);
        } while (nl !== -1);
        if (nl === -1) {
          if (!this.atEnd)
            return this.setNext("block-scalar");
          nl = this.buffer.length;
        }
      }
      let i = nl + 1;
      ch = this.buffer[i];
      while (ch === " ")
        ch = this.buffer[++i];
      if (ch === "	") {
        while (ch === "	" || ch === " " || ch === "\r" || ch === "\n")
          ch = this.buffer[++i];
        nl = i - 1;
      } else if (!this.blockScalarKeep) {
        do {
          let i2 = nl - 1;
          let ch2 = this.buffer[i2];
          if (ch2 === "\r")
            ch2 = this.buffer[--i2];
          const lastChar = i2;
          while (ch2 === " ")
            ch2 = this.buffer[--i2];
          if (ch2 === "\n" && i2 >= this.pos && i2 + 1 + indent > lastChar)
            nl = i2;
          else
            break;
        } while (true);
      }
      yield SCALAR2;
      yield* this.pushToIndex(nl + 1, true);
      return yield* this.parseLineStart();
    }
    *parsePlainScalar() {
      const inFlow = this.flowLevel > 0;
      let end = this.pos - 1;
      let i = this.pos - 1;
      let ch;
      while (ch = this.buffer[++i]) {
        if (ch === ":") {
          const next = this.buffer[i + 1];
          if (isEmpty(next) || inFlow && flowIndicatorChars.has(next))
            break;
          end = i;
        } else if (isEmpty(ch)) {
          let next = this.buffer[i + 1];
          if (ch === "\r") {
            if (next === "\n") {
              i += 1;
              ch = "\n";
              next = this.buffer[i + 1];
            } else
              end = i;
          }
          if (next === "#" || inFlow && flowIndicatorChars.has(next))
            break;
          if (ch === "\n") {
            const cs = this.continueScalar(i + 1);
            if (cs === -1)
              break;
            i = Math.max(i, cs - 2);
          }
        } else {
          if (inFlow && flowIndicatorChars.has(ch))
            break;
          end = i;
        }
      }
      if (!ch && !this.atEnd)
        return this.setNext("plain-scalar");
      yield SCALAR2;
      yield* this.pushToIndex(end + 1, true);
      return inFlow ? "flow" : "doc";
    }
    *pushCount(n) {
      if (n > 0) {
        yield this.buffer.substr(this.pos, n);
        this.pos += n;
        return n;
      }
      return 0;
    }
    *pushToIndex(i, allowEmpty) {
      const s = this.buffer.slice(this.pos, i);
      if (s) {
        yield s;
        this.pos += s.length;
        return s.length;
      } else if (allowEmpty)
        yield "";
      return 0;
    }
    *pushIndicators() {
      let n = 0;
      loop: while (true) {
        switch (this.charAt(0)) {
          case "!":
            n += yield* this.pushTag();
            n += yield* this.pushSpaces(true);
            continue loop;
          case "&":
            n += yield* this.pushUntil(isNotAnchorChar);
            n += yield* this.pushSpaces(true);
            continue loop;
          case "-":
          // this is an error
          case "?":
          // this is an error outside flow collections
          case ":": {
            const inFlow = this.flowLevel > 0;
            const ch1 = this.charAt(1);
            if (isEmpty(ch1) || inFlow && flowIndicatorChars.has(ch1)) {
              if (!inFlow)
                this.indentNext = this.indentValue + 1;
              else if (this.flowKey)
                this.flowKey = false;
              n += yield* this.pushCount(1);
              n += yield* this.pushSpaces(true);
              continue loop;
            }
          }
        }
        break loop;
      }
      return n;
    }
    *pushTag() {
      if (this.charAt(1) === "<") {
        let i = this.pos + 2;
        let ch = this.buffer[i];
        while (!isEmpty(ch) && ch !== ">")
          ch = this.buffer[++i];
        return yield* this.pushToIndex(ch === ">" ? i + 1 : i, false);
      } else {
        let i = this.pos + 1;
        let ch = this.buffer[i];
        while (ch) {
          if (tagChars.has(ch))
            ch = this.buffer[++i];
          else if (ch === "%" && hexDigits.has(this.buffer[i + 1]) && hexDigits.has(this.buffer[i + 2])) {
            ch = this.buffer[i += 3];
          } else
            break;
        }
        return yield* this.pushToIndex(i, false);
      }
    }
    *pushNewline() {
      const ch = this.buffer[this.pos];
      if (ch === "\n")
        return yield* this.pushCount(1);
      else if (ch === "\r" && this.charAt(1) === "\n")
        return yield* this.pushCount(2);
      else
        return 0;
    }
    *pushSpaces(allowTabs) {
      let i = this.pos - 1;
      let ch;
      do {
        ch = this.buffer[++i];
      } while (ch === " " || allowTabs && ch === "	");
      const n = i - this.pos;
      if (n > 0) {
        yield this.buffer.substr(this.pos, n);
        this.pos = i;
      }
      return n;
    }
    *pushUntil(test) {
      let i = this.pos;
      let ch = this.buffer[i];
      while (!test(ch))
        ch = this.buffer[++i];
      return yield* this.pushToIndex(i, false);
    }
  };

  // node_modules/yaml/browser/dist/parse/line-counter.js
  var LineCounter = class {
    constructor() {
      this.lineStarts = [];
      this.addNewLine = (offset) => this.lineStarts.push(offset);
      this.linePos = (offset) => {
        let low = 0;
        let high = this.lineStarts.length;
        while (low < high) {
          const mid = low + high >> 1;
          if (this.lineStarts[mid] < offset)
            low = mid + 1;
          else
            high = mid;
        }
        if (this.lineStarts[low] === offset)
          return { line: low + 1, col: 1 };
        if (low === 0)
          return { line: 0, col: offset };
        const start = this.lineStarts[low - 1];
        return { line: low, col: offset - start + 1 };
      };
    }
  };

  // node_modules/yaml/browser/dist/parse/parser.js
  function includesToken(list, type) {
    for (let i = 0; i < list.length; ++i)
      if (list[i].type === type)
        return true;
    return false;
  }
  function findNonEmptyIndex(list) {
    for (let i = 0; i < list.length; ++i) {
      switch (list[i].type) {
        case "space":
        case "comment":
        case "newline":
          break;
        default:
          return i;
      }
    }
    return -1;
  }
  function isFlowToken(token) {
    switch (token?.type) {
      case "alias":
      case "scalar":
      case "single-quoted-scalar":
      case "double-quoted-scalar":
      case "flow-collection":
        return true;
      default:
        return false;
    }
  }
  function getPrevProps(parent) {
    switch (parent.type) {
      case "document":
        return parent.start;
      case "block-map": {
        const it = parent.items[parent.items.length - 1];
        return it.sep ?? it.start;
      }
      case "block-seq":
        return parent.items[parent.items.length - 1].start;
      /* istanbul ignore next should not happen */
      default:
        return [];
    }
  }
  function getFirstKeyStartProps(prev) {
    if (prev.length === 0)
      return [];
    let i = prev.length;
    loop: while (--i >= 0) {
      switch (prev[i].type) {
        case "doc-start":
        case "explicit-key-ind":
        case "map-value-ind":
        case "seq-item-ind":
        case "newline":
          break loop;
      }
    }
    while (prev[++i]?.type === "space") {
    }
    return prev.splice(i, prev.length);
  }
  function arrayPushArray(target, source) {
    if (source.length < 1e5)
      Array.prototype.push.apply(target, source);
    else
      for (let i = 0; i < source.length; ++i)
        target.push(source[i]);
  }
  function fixFlowSeqItems(fc) {
    if (fc.start.type === "flow-seq-start") {
      for (const it of fc.items) {
        if (it.sep && !it.value && !includesToken(it.start, "explicit-key-ind") && !includesToken(it.sep, "map-value-ind")) {
          if (it.key)
            it.value = it.key;
          delete it.key;
          if (isFlowToken(it.value)) {
            if (it.value.end)
              arrayPushArray(it.value.end, it.sep);
            else
              it.value.end = it.sep;
          } else
            arrayPushArray(it.start, it.sep);
          delete it.sep;
        }
      }
    }
  }
  var Parser = class {
    /**
     * @param onNewLine - If defined, called separately with the start position of
     *   each new line (in `parse()`, including the start of input).
     */
    constructor(onNewLine) {
      this.atNewLine = true;
      this.atScalar = false;
      this.indent = 0;
      this.offset = 0;
      this.onKeyLine = false;
      this.stack = [];
      this.source = "";
      this.type = "";
      this.lexer = new Lexer();
      this.onNewLine = onNewLine;
    }
    /**
     * Parse `source` as a YAML stream.
     * If `incomplete`, a part of the last line may be left as a buffer for the next call.
     *
     * Errors are not thrown, but yielded as `{ type: 'error', message }` tokens.
     *
     * @returns A generator of tokens representing each directive, document, and other structure.
     */
    *parse(source, incomplete = false) {
      if (this.onNewLine && this.offset === 0)
        this.onNewLine(0);
      for (const lexeme of this.lexer.lex(source, incomplete))
        yield* this.next(lexeme);
      if (!incomplete)
        yield* this.end();
    }
    /**
     * Advance the parser by the `source` of one lexical token.
     */
    *next(source) {
      this.source = source;
      if (this.atScalar) {
        this.atScalar = false;
        yield* this.step();
        this.offset += source.length;
        return;
      }
      const type = tokenType(source);
      if (!type) {
        const message = `Not a YAML token: ${source}`;
        yield* this.pop({ type: "error", offset: this.offset, message, source });
        this.offset += source.length;
      } else if (type === "scalar") {
        this.atNewLine = false;
        this.atScalar = true;
        this.type = "scalar";
      } else {
        this.type = type;
        yield* this.step();
        switch (type) {
          case "newline":
            this.atNewLine = true;
            this.indent = 0;
            if (this.onNewLine)
              this.onNewLine(this.offset + source.length);
            break;
          case "space":
            if (this.atNewLine && source[0] === " ")
              this.indent += source.length;
            break;
          case "explicit-key-ind":
          case "map-value-ind":
          case "seq-item-ind":
            if (this.atNewLine)
              this.indent += source.length;
            break;
          case "doc-mode":
          case "flow-error-end":
            return;
          default:
            this.atNewLine = false;
        }
        this.offset += source.length;
      }
    }
    /** Call at end of input to push out any remaining constructions */
    *end() {
      while (this.stack.length > 0)
        yield* this.pop();
    }
    get sourceToken() {
      const st = {
        type: this.type,
        offset: this.offset,
        indent: this.indent,
        source: this.source
      };
      return st;
    }
    *step() {
      const top = this.peek(1);
      if (this.type === "doc-end" && top?.type !== "doc-end") {
        while (this.stack.length > 0)
          yield* this.pop();
        this.stack.push({
          type: "doc-end",
          offset: this.offset,
          source: this.source
        });
        return;
      }
      if (!top)
        return yield* this.stream();
      switch (top.type) {
        case "document":
          return yield* this.document(top);
        case "alias":
        case "scalar":
        case "single-quoted-scalar":
        case "double-quoted-scalar":
          return yield* this.scalar(top);
        case "block-scalar":
          return yield* this.blockScalar(top);
        case "block-map":
          return yield* this.blockMap(top);
        case "block-seq":
          return yield* this.blockSequence(top);
        case "flow-collection":
          return yield* this.flowCollection(top);
        case "doc-end":
          return yield* this.documentEnd(top);
      }
      yield* this.pop();
    }
    peek(n) {
      return this.stack[this.stack.length - n];
    }
    *pop(error) {
      const token = error ?? this.stack.pop();
      if (!token) {
        const message = "Tried to pop an empty stack";
        yield { type: "error", offset: this.offset, source: "", message };
      } else if (this.stack.length === 0) {
        yield token;
      } else {
        const top = this.peek(1);
        if (token.type === "block-scalar") {
          token.indent = "indent" in top ? top.indent : 0;
        } else if (token.type === "flow-collection" && top.type === "document") {
          token.indent = 0;
        }
        if (token.type === "flow-collection")
          fixFlowSeqItems(token);
        switch (top.type) {
          case "document":
            top.value = token;
            break;
          case "block-scalar":
            top.props.push(token);
            break;
          case "block-map": {
            const it = top.items[top.items.length - 1];
            if (it.value) {
              top.items.push({ start: [], key: token, sep: [] });
              this.onKeyLine = true;
              return;
            } else if (it.sep) {
              it.value = token;
            } else {
              Object.assign(it, { key: token, sep: [] });
              this.onKeyLine = !it.explicitKey;
              return;
            }
            break;
          }
          case "block-seq": {
            const it = top.items[top.items.length - 1];
            if (it.value)
              top.items.push({ start: [], value: token });
            else
              it.value = token;
            break;
          }
          case "flow-collection": {
            const it = top.items[top.items.length - 1];
            if (!it || it.value)
              top.items.push({ start: [], key: token, sep: [] });
            else if (it.sep)
              it.value = token;
            else
              Object.assign(it, { key: token, sep: [] });
            return;
          }
          /* istanbul ignore next should not happen */
          default:
            yield* this.pop();
            yield* this.pop(token);
        }
        if ((top.type === "document" || top.type === "block-map" || top.type === "block-seq") && (token.type === "block-map" || token.type === "block-seq")) {
          const last = token.items[token.items.length - 1];
          if (last && !last.sep && !last.value && last.start.length > 0 && findNonEmptyIndex(last.start) === -1 && (token.indent === 0 || last.start.every((st) => st.type !== "comment" || st.indent < token.indent))) {
            if (top.type === "document")
              top.end = last.start;
            else
              top.items.push({ start: last.start });
            token.items.splice(-1, 1);
          }
        }
      }
    }
    *stream() {
      switch (this.type) {
        case "directive-line":
          yield { type: "directive", offset: this.offset, source: this.source };
          return;
        case "byte-order-mark":
        case "space":
        case "comment":
        case "newline":
          yield this.sourceToken;
          return;
        case "doc-mode":
        case "doc-start": {
          const doc = {
            type: "document",
            offset: this.offset,
            start: []
          };
          if (this.type === "doc-start")
            doc.start.push(this.sourceToken);
          this.stack.push(doc);
          return;
        }
      }
      yield {
        type: "error",
        offset: this.offset,
        message: `Unexpected ${this.type} token in YAML stream`,
        source: this.source
      };
    }
    *document(doc) {
      if (doc.value)
        return yield* this.lineEnd(doc);
      switch (this.type) {
        case "doc-start": {
          if (findNonEmptyIndex(doc.start) !== -1) {
            yield* this.pop();
            yield* this.step();
          } else
            doc.start.push(this.sourceToken);
          return;
        }
        case "anchor":
        case "tag":
        case "space":
        case "comment":
        case "newline":
          doc.start.push(this.sourceToken);
          return;
      }
      const bv = this.startBlockValue(doc);
      if (bv)
        this.stack.push(bv);
      else {
        yield {
          type: "error",
          offset: this.offset,
          message: `Unexpected ${this.type} token in YAML document`,
          source: this.source
        };
      }
    }
    *scalar(scalar) {
      if (this.type === "map-value-ind") {
        const prev = getPrevProps(this.peek(2));
        const start = getFirstKeyStartProps(prev);
        let sep;
        if (scalar.end) {
          sep = scalar.end;
          sep.push(this.sourceToken);
          delete scalar.end;
        } else
          sep = [this.sourceToken];
        const map2 = {
          type: "block-map",
          offset: scalar.offset,
          indent: scalar.indent,
          items: [{ start, key: scalar, sep }]
        };
        this.onKeyLine = true;
        this.stack[this.stack.length - 1] = map2;
      } else
        yield* this.lineEnd(scalar);
    }
    *blockScalar(scalar) {
      switch (this.type) {
        case "space":
        case "comment":
        case "newline":
          scalar.props.push(this.sourceToken);
          return;
        case "scalar":
          scalar.source = this.source;
          this.atNewLine = true;
          this.indent = 0;
          if (this.onNewLine) {
            let nl = this.source.indexOf("\n") + 1;
            while (nl !== 0) {
              this.onNewLine(this.offset + nl);
              nl = this.source.indexOf("\n", nl) + 1;
            }
          }
          yield* this.pop();
          break;
        /* istanbul ignore next should not happen */
        default:
          yield* this.pop();
          yield* this.step();
      }
    }
    *blockMap(map2) {
      const it = map2.items[map2.items.length - 1];
      switch (this.type) {
        case "newline":
          this.onKeyLine = false;
          if (it.value) {
            const end = "end" in it.value ? it.value.end : void 0;
            const last = Array.isArray(end) ? end[end.length - 1] : void 0;
            if (last?.type === "comment")
              end?.push(this.sourceToken);
            else
              map2.items.push({ start: [this.sourceToken] });
          } else if (it.sep) {
            it.sep.push(this.sourceToken);
          } else {
            it.start.push(this.sourceToken);
          }
          return;
        case "space":
        case "comment":
          if (it.value) {
            map2.items.push({ start: [this.sourceToken] });
          } else if (it.sep) {
            it.sep.push(this.sourceToken);
          } else {
            if (this.atIndentedComment(it.start, map2.indent)) {
              const prev = map2.items[map2.items.length - 2];
              const end = prev?.value?.end;
              if (Array.isArray(end)) {
                arrayPushArray(end, it.start);
                end.push(this.sourceToken);
                map2.items.pop();
                return;
              }
            }
            it.start.push(this.sourceToken);
          }
          return;
      }
      if (this.indent >= map2.indent) {
        const atMapIndent = !this.onKeyLine && this.indent === map2.indent;
        const atNextItem = atMapIndent && (it.sep || it.explicitKey) && this.type !== "seq-item-ind";
        let start = [];
        if (atNextItem && it.sep && !it.value) {
          const nl = [];
          for (let i = 0; i < it.sep.length; ++i) {
            const st = it.sep[i];
            switch (st.type) {
              case "newline":
                nl.push(i);
                break;
              case "space":
                break;
              case "comment":
                if (st.indent > map2.indent)
                  nl.length = 0;
                break;
              default:
                nl.length = 0;
            }
          }
          if (nl.length >= 2)
            start = it.sep.splice(nl[1]);
        }
        switch (this.type) {
          case "anchor":
          case "tag":
            if (atNextItem || it.value) {
              start.push(this.sourceToken);
              map2.items.push({ start });
              this.onKeyLine = true;
            } else if (it.sep) {
              it.sep.push(this.sourceToken);
            } else {
              it.start.push(this.sourceToken);
            }
            return;
          case "explicit-key-ind":
            if (!it.sep && !it.explicitKey) {
              it.start.push(this.sourceToken);
              it.explicitKey = true;
            } else if (atNextItem || it.value) {
              start.push(this.sourceToken);
              map2.items.push({ start, explicitKey: true });
            } else {
              this.stack.push({
                type: "block-map",
                offset: this.offset,
                indent: this.indent,
                items: [{ start: [this.sourceToken], explicitKey: true }]
              });
            }
            this.onKeyLine = true;
            return;
          case "map-value-ind":
            if (it.explicitKey) {
              if (!it.sep) {
                if (includesToken(it.start, "newline")) {
                  Object.assign(it, { key: null, sep: [this.sourceToken] });
                } else {
                  const start2 = getFirstKeyStartProps(it.start);
                  this.stack.push({
                    type: "block-map",
                    offset: this.offset,
                    indent: this.indent,
                    items: [{ start: start2, key: null, sep: [this.sourceToken] }]
                  });
                }
              } else if (it.value) {
                map2.items.push({ start: [], key: null, sep: [this.sourceToken] });
              } else if (includesToken(it.sep, "map-value-ind")) {
                this.stack.push({
                  type: "block-map",
                  offset: this.offset,
                  indent: this.indent,
                  items: [{ start, key: null, sep: [this.sourceToken] }]
                });
              } else if (isFlowToken(it.key) && !includesToken(it.sep, "newline")) {
                const start2 = getFirstKeyStartProps(it.start);
                const key = it.key;
                const sep = it.sep;
                sep.push(this.sourceToken);
                delete it.key;
                delete it.sep;
                this.stack.push({
                  type: "block-map",
                  offset: this.offset,
                  indent: this.indent,
                  items: [{ start: start2, key, sep }]
                });
              } else if (start.length > 0) {
                it.sep = it.sep.concat(start, this.sourceToken);
              } else {
                it.sep.push(this.sourceToken);
              }
            } else {
              if (!it.sep) {
                Object.assign(it, { key: null, sep: [this.sourceToken] });
              } else if (it.value || atNextItem) {
                map2.items.push({ start, key: null, sep: [this.sourceToken] });
              } else if (includesToken(it.sep, "map-value-ind")) {
                this.stack.push({
                  type: "block-map",
                  offset: this.offset,
                  indent: this.indent,
                  items: [{ start: [], key: null, sep: [this.sourceToken] }]
                });
              } else {
                it.sep.push(this.sourceToken);
              }
            }
            this.onKeyLine = true;
            return;
          case "alias":
          case "scalar":
          case "single-quoted-scalar":
          case "double-quoted-scalar": {
            const fs = this.flowScalar(this.type);
            if (atNextItem || it.value) {
              map2.items.push({ start, key: fs, sep: [] });
              this.onKeyLine = true;
            } else if (it.sep) {
              this.stack.push(fs);
            } else {
              Object.assign(it, { key: fs, sep: [] });
              this.onKeyLine = true;
            }
            return;
          }
          default: {
            const bv = this.startBlockValue(map2);
            if (bv) {
              if (bv.type === "block-seq") {
                if (!it.explicitKey && it.sep && !includesToken(it.sep, "newline")) {
                  yield* this.pop({
                    type: "error",
                    offset: this.offset,
                    message: "Unexpected block-seq-ind on same line with key",
                    source: this.source
                  });
                  return;
                }
              } else if (atMapIndent) {
                map2.items.push({ start });
              }
              this.stack.push(bv);
              return;
            }
          }
        }
      }
      yield* this.pop();
      yield* this.step();
    }
    *blockSequence(seq2) {
      const it = seq2.items[seq2.items.length - 1];
      switch (this.type) {
        case "newline":
          if (it.value) {
            const end = "end" in it.value ? it.value.end : void 0;
            const last = Array.isArray(end) ? end[end.length - 1] : void 0;
            if (last?.type === "comment")
              end?.push(this.sourceToken);
            else
              seq2.items.push({ start: [this.sourceToken] });
          } else
            it.start.push(this.sourceToken);
          return;
        case "space":
        case "comment":
          if (it.value)
            seq2.items.push({ start: [this.sourceToken] });
          else {
            if (this.atIndentedComment(it.start, seq2.indent)) {
              const prev = seq2.items[seq2.items.length - 2];
              const end = prev?.value?.end;
              if (Array.isArray(end)) {
                arrayPushArray(end, it.start);
                end.push(this.sourceToken);
                seq2.items.pop();
                return;
              }
            }
            it.start.push(this.sourceToken);
          }
          return;
        case "anchor":
        case "tag":
          if (it.value || this.indent <= seq2.indent)
            break;
          it.start.push(this.sourceToken);
          return;
        case "seq-item-ind":
          if (this.indent !== seq2.indent)
            break;
          if (it.value || includesToken(it.start, "seq-item-ind"))
            seq2.items.push({ start: [this.sourceToken] });
          else
            it.start.push(this.sourceToken);
          return;
      }
      if (this.indent > seq2.indent) {
        const bv = this.startBlockValue(seq2);
        if (bv) {
          this.stack.push(bv);
          return;
        }
      }
      yield* this.pop();
      yield* this.step();
    }
    *flowCollection(fc) {
      const it = fc.items[fc.items.length - 1];
      if (this.type === "flow-error-end") {
        let top;
        do {
          yield* this.pop();
          top = this.peek(1);
        } while (top?.type === "flow-collection");
      } else if (fc.end.length === 0) {
        switch (this.type) {
          case "comma":
          case "explicit-key-ind":
            if (!it || it.sep)
              fc.items.push({ start: [this.sourceToken] });
            else
              it.start.push(this.sourceToken);
            return;
          case "map-value-ind":
            if (!it || it.value)
              fc.items.push({ start: [], key: null, sep: [this.sourceToken] });
            else if (it.sep)
              it.sep.push(this.sourceToken);
            else
              Object.assign(it, { key: null, sep: [this.sourceToken] });
            return;
          case "space":
          case "comment":
          case "newline":
          case "anchor":
          case "tag":
            if (!it || it.value)
              fc.items.push({ start: [this.sourceToken] });
            else if (it.sep)
              it.sep.push(this.sourceToken);
            else
              it.start.push(this.sourceToken);
            return;
          case "alias":
          case "scalar":
          case "single-quoted-scalar":
          case "double-quoted-scalar": {
            const fs = this.flowScalar(this.type);
            if (!it || it.value)
              fc.items.push({ start: [], key: fs, sep: [] });
            else if (it.sep)
              this.stack.push(fs);
            else
              Object.assign(it, { key: fs, sep: [] });
            return;
          }
          case "flow-map-end":
          case "flow-seq-end":
            fc.end.push(this.sourceToken);
            return;
        }
        const bv = this.startBlockValue(fc);
        if (bv)
          this.stack.push(bv);
        else {
          yield* this.pop();
          yield* this.step();
        }
      } else {
        const parent = this.peek(2);
        if (parent.type === "block-map" && (this.type === "map-value-ind" && parent.indent === fc.indent || this.type === "newline" && !parent.items[parent.items.length - 1].sep)) {
          yield* this.pop();
          yield* this.step();
        } else if (this.type === "map-value-ind" && parent.type !== "flow-collection") {
          const prev = getPrevProps(parent);
          const start = getFirstKeyStartProps(prev);
          fixFlowSeqItems(fc);
          const sep = fc.end.splice(1, fc.end.length);
          sep.push(this.sourceToken);
          const map2 = {
            type: "block-map",
            offset: fc.offset,
            indent: fc.indent,
            items: [{ start, key: fc, sep }]
          };
          this.onKeyLine = true;
          this.stack[this.stack.length - 1] = map2;
        } else {
          yield* this.lineEnd(fc);
        }
      }
    }
    flowScalar(type) {
      if (this.onNewLine) {
        let nl = this.source.indexOf("\n") + 1;
        while (nl !== 0) {
          this.onNewLine(this.offset + nl);
          nl = this.source.indexOf("\n", nl) + 1;
        }
      }
      return {
        type,
        offset: this.offset,
        indent: this.indent,
        source: this.source
      };
    }
    startBlockValue(parent) {
      switch (this.type) {
        case "alias":
        case "scalar":
        case "single-quoted-scalar":
        case "double-quoted-scalar":
          return this.flowScalar(this.type);
        case "block-scalar-header":
          return {
            type: "block-scalar",
            offset: this.offset,
            indent: this.indent,
            props: [this.sourceToken],
            source: ""
          };
        case "flow-map-start":
        case "flow-seq-start":
          return {
            type: "flow-collection",
            offset: this.offset,
            indent: this.indent,
            start: this.sourceToken,
            items: [],
            end: []
          };
        case "seq-item-ind":
          return {
            type: "block-seq",
            offset: this.offset,
            indent: this.indent,
            items: [{ start: [this.sourceToken] }]
          };
        case "explicit-key-ind": {
          this.onKeyLine = true;
          const prev = getPrevProps(parent);
          const start = getFirstKeyStartProps(prev);
          start.push(this.sourceToken);
          return {
            type: "block-map",
            offset: this.offset,
            indent: this.indent,
            items: [{ start, explicitKey: true }]
          };
        }
        case "map-value-ind": {
          this.onKeyLine = true;
          const prev = getPrevProps(parent);
          const start = getFirstKeyStartProps(prev);
          return {
            type: "block-map",
            offset: this.offset,
            indent: this.indent,
            items: [{ start, key: null, sep: [this.sourceToken] }]
          };
        }
      }
      return null;
    }
    atIndentedComment(start, indent) {
      if (this.type !== "comment")
        return false;
      if (this.indent <= indent)
        return false;
      return start.every((st) => st.type === "newline" || st.type === "space");
    }
    *documentEnd(docEnd) {
      if (this.type !== "doc-mode") {
        if (docEnd.end)
          docEnd.end.push(this.sourceToken);
        else
          docEnd.end = [this.sourceToken];
        if (this.type === "newline")
          yield* this.pop();
      }
    }
    *lineEnd(token) {
      switch (this.type) {
        case "comma":
        case "doc-start":
        case "doc-end":
        case "flow-seq-end":
        case "flow-map-end":
        case "map-value-ind":
          yield* this.pop();
          yield* this.step();
          break;
        case "newline":
          this.onKeyLine = false;
        // fallthrough
        case "space":
        case "comment":
        default:
          if (token.end)
            token.end.push(this.sourceToken);
          else
            token.end = [this.sourceToken];
          if (this.type === "newline")
            yield* this.pop();
      }
    }
  };

  // node_modules/yaml/browser/dist/public-api.js
  function parseOptions(options) {
    const prettyErrors = options.prettyErrors !== false;
    const lineCounter = options.lineCounter || prettyErrors && new LineCounter() || null;
    return { lineCounter, prettyErrors };
  }
  function parseAllDocuments(source, options = {}) {
    const { lineCounter, prettyErrors } = parseOptions(options);
    const parser = new Parser(lineCounter?.addNewLine);
    const composer = new Composer(options);
    const docs = Array.from(composer.compose(parser.parse(source)));
    if (prettyErrors && lineCounter)
      for (const doc of docs) {
        doc.errors.forEach(prettifyError(source, lineCounter));
        doc.warnings.forEach(prettifyError(source, lineCounter));
      }
    if (docs.length > 0)
      return docs;
    return Object.assign([], { empty: true }, composer.streamInfo());
  }
  function parseDocument(source, options = {}) {
    const { lineCounter, prettyErrors } = parseOptions(options);
    const parser = new Parser(lineCounter?.addNewLine);
    const composer = new Composer(options);
    let doc = null;
    for (const _doc of composer.compose(parser.parse(source), true, source.length)) {
      if (!doc)
        doc = _doc;
      else if (doc.options.logLevel !== "silent") {
        doc.errors.push(new YAMLParseError(_doc.range.slice(0, 2), "MULTIPLE_DOCS", "Source contains multiple documents; please use YAML.parseAllDocuments()"));
        break;
      }
    }
    if (prettyErrors && lineCounter) {
      doc.errors.forEach(prettifyError(source, lineCounter));
      doc.warnings.forEach(prettifyError(source, lineCounter));
    }
    return doc;
  }
  function parse(src, reviver, options) {
    let _reviver = void 0;
    if (typeof reviver === "function") {
      _reviver = reviver;
    } else if (options === void 0 && reviver && typeof reviver === "object") {
      options = reviver;
    }
    const doc = parseDocument(src, options);
    if (!doc)
      return null;
    doc.warnings.forEach((warning) => warn(doc.options.logLevel, warning));
    if (doc.errors.length > 0) {
      if (doc.options.logLevel !== "silent")
        throw doc.errors[0];
      else
        doc.errors = [];
    }
    return doc.toJS(Object.assign({ reviver: _reviver }, options));
  }
  function stringify3(value, replacer, options) {
    let _replacer = null;
    if (typeof replacer === "function" || Array.isArray(replacer)) {
      _replacer = replacer;
    } else if (options === void 0 && replacer) {
      options = replacer;
    }
    if (typeof options === "string")
      options = options.length;
    if (typeof options === "number") {
      const indent = Math.round(options);
      options = indent < 1 ? void 0 : indent > 8 ? { indent: 8 } : { indent };
    }
    if (value === void 0) {
      const { keepUndefined } = options ?? replacer ?? {};
      if (!keepUndefined)
        return void 0;
    }
    if (isDocument(value) && !_replacer)
      return value.toString(options);
    return new Document(value, _replacer, options).toString(options);
  }

  // node_modules/yaml/browser/index.js
  var browser_default = dist_exports;

  // node_modules/kipphi-player/respack.ts
  var toText = (blob) => blob.text();
  var Respack = class _Respack {
    constructor() {
      __publicField(this, "TAP");
      __publicField(this, "HOLD_HEAD");
      __publicField(this, "HOLD_BODY");
      __publicField(this, "HOLD_TAIL");
      __publicField(this, "FLICK");
      __publicField(this, "DRAG");
      __publicField(this, "TAP_HL");
      __publicField(this, "HOLD_HEAD_HL");
      __publicField(this, "HOLD_BODY_HL");
      __publicField(this, "HOLD_TAIL_HL");
      __publicField(this, "FLICK_HL");
      __publicField(this, "DRAG_HL");
      __publicField(this, "HIT_FX");
      __publicField(this, "TAP_SE");
      __publicField(this, "FLICK_SE");
      __publicField(this, "DRAG_SE");
      __publicField(this, "tintNotesMapping", /* @__PURE__ */ new Map());
      __publicField(this, "tintEffectMapping", /* @__PURE__ */ new Map());
      __publicField(this, "holdKeepHead", false);
      __publicField(this, "holdRepeat", false);
      __publicField(this, "holdCompact", false);
      __publicField(this, "hitFxFrames", [4, 4]);
      __publicField(this, "hitFxDuration", 0.5);
      __publicField(this, "colorPerfect", 3791645855);
      __publicField(this, "holdHlRatio", 1);
      __publicField(this, "tinter", new Tinter("note"));
      __publicField(this, "hitDrawer");
      __publicField(this, "noteDrawer");
    }
    spawnHitDrawer() {
      const frames = this.hitFxFrames;
      const duration = this.hitFxDuration;
      const totalFrames = frames[0] * frames[1];
      const fw = this.HIT_FX.width / frames[0];
      const fh = this.HIT_FX.height / frames[1];
      const asp = fh / fw;
      const tinter = this.tinter;
      this.hitDrawer = (ctx, cx, cy, width, time, tint) => {
        const frame = Math.floor(time / duration * totalFrames);
        const fx = frame % frames[0];
        const fy = Math.floor(frame / frames[0]);
        const height = width * asp;
        if (typeof tint === "number" && tint !== 16777215) {
          tinter.setTint(ctx, hex2rgb(tint));
        }
        ctx.drawImage(
          this.HIT_FX,
          fx * fw,
          fy * fh,
          fw,
          fh,
          cx - width / 2,
          cy - height / 2,
          width,
          height
        );
        if (tint && tint !== 16777215) ctx.filter = "none";
      };
    }
    spawnNoteDrawer() {
      const arr = [
        null,
        // 1           2       3             4
        this.TAP,
        null,
        this.FLICK,
        this.DRAG,
        this.TAP_HL,
        null,
        this.FLICK_HL,
        this.DRAG_HL
      ];
      const widths = arr.map((img) => img ? img.width : 0);
      const heights = arr.map((img) => img ? img.height : 0);
      const aspects = widths.map((w, i) => heights[i] / w);
      const hlRatios = [this.TAP_HL.width / this.TAP.width, NaN, this.FLICK_HL.width / this.FLICK.width, this.DRAG_HL.width / this.DRAG.width];
      const tinter = this.tinter;
      this.noteDrawer = (ctx, cx, cy, width, stdWidth, type, chord, tint) => {
        const index = type + (chord ? 4 : 0);
        const ratio = chord ? hlRatios[type - 1] : 1;
        const img = arr[index];
        const asp = aspects[index];
        const height = stdWidth * asp * ratio;
        width *= ratio;
        if (tint && tint !== 16777215) {
          tinter.setTint(ctx, hex2rgb(tint));
        }
        ctx.drawImage(img, cx - width / 2, cy - height / 2, width, height);
        if (tint && tint !== 16777215) ctx.filter = "none";
      };
      this.holdHlRatio = this.HOLD_BODY_HL.width / this.HOLD_BODY.width;
    }
    // holdDrawer: (
    //     ctx: CanvasRenderingContext2D,
    //     cx: number,
    //     yhead: number,
    //     ytail: number,
    //     width: number,
    //     type: NoteType.hold,
    //     chord: boolean
    // ) => void; 
    // spawnHoldDrawer() {
    //     const holdKeepHead = this.holdKeepHead;
    //     const holdCompact = this.holdCompact;
    //     const HOLD_BODY = this.HOLD_BODY;
    //     const HOLD_HEAD = this.HOLD_HEAD;
    //     const HOLD_TAIL = this.HOLD_TAIL;
    //     this.holdDrawer = holdKeepHead
    //     ? (ctx, cx, yhead, ytail, width, type, chord) => {
    //         ctx.drawImage()
    //     }
    // }
    /**
     * 从Phira资源包的结构加载资源包
     * @param readFile 一个函数，接受一个路径，返回资源包内该路径的文件。（KPP本身不负责解压）
     * 
     * 在浏览器中，它应当返回一个Blob，而在Node中应当返回buffer。
     * @returns 资源包对象
     */
    static async loadFromPhira(readFile) {
      const pack = new _Respack();
      const meta = browser_default.parse(await toText(await readFile("info.yml")));
      pack.holdKeepHead = meta.holdKeepHead;
      pack.holdRepeat = meta.holdRepeat;
      pack.holdCompact = meta.holdCompact;
      pack.hitFxFrames = meta.hitFx;
      pack.colorPerfect = meta.colorPerfect ?? 3791645855;
      pack.hitFxDuration = meta.hitFxDuration ?? 0.5;
      pack.HIT_FX = await _Respack.loadImage(await readFile(`hit_fx.png`));
      pack.HIT_FX = await _Respack.tintImage(pack.HIT_FX, pack.colorPerfect);
      pack.TAP = await _Respack.loadImage(await readFile("click.png"));
      pack.FLICK = await _Respack.loadImage(await readFile("flick.png"));
      pack.DRAG = await _Respack.loadImage(await readFile("drag.png"));
      pack.TAP_HL = await _Respack.loadImage(await readFile("click_mh.png"));
      pack.FLICK_HL = await _Respack.loadImage(await readFile("flick_mh.png"));
      pack.DRAG_HL = await _Respack.loadImage(await readFile("drag_mh.png"));
      const hold = await _Respack.loadImage(await readFile("hold.png"));
      const hold_hl = await _Respack.loadImage(await readFile("hold_mh.png"));
      pack.HOLD_TAIL = await pack.cropImage(hold, 0, 0, hold.width, meta.holdAtlas[0]);
      pack.HOLD_BODY = await pack.cropImage(hold, 0, meta.holdAtlas[0], hold.width, hold.height - meta.holdAtlas[1] - meta.holdAtlas[0]);
      pack.HOLD_HEAD = await pack.cropImage(hold, 0, hold.height - meta.holdAtlas[1], hold.width, meta.holdAtlas[1]);
      pack.HOLD_TAIL_HL = await pack.cropImage(hold_hl, 0, 0, hold_hl.width, meta.holdAtlasMH[0]);
      pack.HOLD_BODY_HL = await pack.cropImage(hold_hl, 0, meta.holdAtlasMH[0], hold_hl.width, hold_hl.height - meta.holdAtlasMH[1] - meta.holdAtlasMH[0]);
      pack.HOLD_HEAD_HL = await pack.cropImage(hold_hl, 0, hold_hl.height - meta.holdAtlasMH[1], hold_hl.width, meta.holdAtlasMH[1]);
      const ext = meta.useAudio ?? "ogg";
      pack.TAP_SE = await readFile(`click.${ext}`);
      pack.FLICK_SE = await readFile(`flick.${ext}`);
      pack.DRAG_SE = await readFile(`drag.${ext}`);
      pack.spawnHitDrawer();
      pack.spawnNoteDrawer();
      return pack;
    }
    // #default
    static async loadImage(blob) {
      if (!blob) {
        throw new Error("Blob is null or undefined");
      }
      return await createImageBitmap(blob);
    }
    // #enddefault
    /* #node{
        static async loadImage(buffer: Buffer) {
            if (!buffer) {
                throw new Error("Buffer is null or undefined");
            }
            const img = new Image();
            
            return await new Promise<Image>((resolve, reject) => {
                img.src = buffer;
                if (img.complete) { // 血的教训
                    resolve(img);
                }
                img.onload = () => resolve(img);
                img.onerror = () => reject(img);
            });
        }
    }
        */
    async cropImage(image, x, y, width, height, tint) {
      const canvas = new OffscreenCanvas(width, height);
      const context = canvas.getContext("2d");
      context.drawImage(image, x, y, width, height, 0, 0, width, height);
      return await createImageBitmap(canvas);
    }
    static async tintImage(image, tint) {
      const canvas = new OffscreenCanvas(image.width, image.height);
      const context = canvas.getContext("2d");
      context.drawImage(image, 0, 0);
      const data = context.getImageData(0, 0, image.width, image.height);
      for (let i = 0; i < data.data.length; i += 4) {
        data.data[i] = Math.round(data.data[i] * (tint >>> 16 & 255) / 255);
        data.data[i + 1] = Math.round(data.data[i + 1] * (tint >>> 8 & 255) / 255);
        data.data[i + 2] = Math.round(data.data[i + 2] * (tint & 255) / 255);
        data.data[i + 3] = Math.round(data.data[i + 3] * (tint >>> 24) / 255);
      }
      context.putImageData(data, 0, 0);
      return await createImageBitmap(canvas);
    }
    getNoteFromType(type) {
      const arr = [
        null,
        // 1           2                 3             4
        this.TAP,
        this.HOLD_HEAD,
        this.FLICK,
        this.DRAG
      ];
      return arr[type];
    }
  };

  // entry.ts
  var SKIN_DIR = "./player_assets";
  var CANVAS_W = 1350;
  var CANVAS_H = 900;
  function writeAscii(view, offset, text) {
    for (let i = 0; i < text.length; i++) view.setUint8(offset + i, text.charCodeAt(i));
  }
  function silentWav(seconds, rate = 8e3) {
    const samples = Math.max(1, Math.floor(seconds * rate));
    const buffer = new ArrayBuffer(44 + samples);
    const view = new DataView(buffer);
    writeAscii(view, 0, "RIFF");
    view.setUint32(4, 36 + samples, true);
    writeAscii(view, 8, "WAVE");
    writeAscii(view, 12, "fmt ");
    view.setUint32(16, 16, true);
    view.setUint16(20, 1, true);
    view.setUint16(22, 1, true);
    view.setUint32(24, rate, true);
    view.setUint32(28, rate, true);
    view.setUint16(32, 1, true);
    view.setUint16(34, 8, true);
    writeAscii(view, 36, "data");
    view.setUint32(40, samples, true);
    new Uint8Array(buffer, 44).fill(128);
    return new Blob([buffer], { type: "audio/wav" });
  }
  function buildHitFx() {
    const size = 256;
    const cols = 5;
    const canvas = new OffscreenCanvas(size * cols, size * cols);
    const context = canvas.getContext("2d");
    for (let frame = 0; frame < cols * cols; frame++) {
      const x = frame % cols * size;
      const y = Math.floor(frame / cols) * size;
      const progress = frame / (cols * cols - 1);
      const radius = 18 + progress * 92;
      const alpha = Math.max(0, 1 - progress);
      context.save();
      context.translate(x + size / 2, y + size / 2);
      context.strokeStyle = `rgba(255, 255, 255, ${alpha})`;
      context.lineWidth = 16 * (1 - progress) + 3;
      context.beginPath();
      context.arc(0, 0, radius, 0, Math.PI * 2);
      context.stroke();
      context.strokeStyle = `rgba(180, 230, 255, ${alpha * 0.6})`;
      context.lineWidth = 4;
      context.beginPath();
      context.arc(0, 0, radius * 0.7, 0, Math.PI * 2);
      context.stroke();
      context.restore();
    }
    return canvas;
  }
  function placeholderBackground() {
    const canvas = document.createElement("canvas");
    canvas.width = 960;
    canvas.height = 540;
    const context = canvas.getContext("2d");
    if (!context) throw new Error("canvas 2d \u4E0D\u53EF\u7528");
    const gradient = context.createLinearGradient(0, 0, 0, canvas.height);
    gradient.addColorStop(0, "#121620");
    gradient.addColorStop(0.55, "#0d1017");
    gradient.addColorStop(1, "#05070a");
    context.fillStyle = gradient;
    context.fillRect(0, 0, canvas.width, canvas.height);
    return new Promise((resolve, reject) => {
      canvas.toBlob((blob) => {
        if (blob) resolve(blob);
        else reject(new Error("\u80CC\u666F\u751F\u6210\u5931\u8D25"));
      }, "image/png");
    });
  }
  async function loadSkin() {
    const respack = await Respack.loadFromPhira(async (name2) => {
      const response = await fetch(`${SKIN_DIR}/${name2}`);
      if (!response.ok) throw new Error(`\u8D44\u6E90\u7F3A\u5931 ${name2}`);
      return await response.blob();
    });
    return respack;
  }
  function beatsOf(stamp) {
    if (Array.isArray(stamp)) return stamp[0] + (stamp[2] ? stamp[1] / stamp[2] : 0);
    return Number(stamp) || 0;
  }
  function compactChain(chain) {
    const rows = chain;
    const out = [];
    for (let index = 0; index < rows.length; index++) {
      const row = rows[index];
      const next = rows[index + 1];
      const empty = beatsOf(row.startTime) === beatsOf(row.endTime);
      if (empty && next && beatsOf(next.startTime) <= beatsOf(row.startTime)) continue;
      if (out.length) {
        const previous = out[out.length - 1];
        if (beatsOf(row.startTime) < beatsOf(previous.endTime)) {
          row.startTime = previous.endTime.slice();
          if (beatsOf(row.endTime) <= beatsOf(row.startTime)) continue;
        }
      }
      out.push(row);
    }
    return out;
  }
  function sanitizeChart(chartData) {
    const endBeat = chartData.judgeLineList.reduce((top, line) => {
      let local = top;
      for (const note of line.notes || []) {
        local = Math.max(local, beatsOf(note.endTime));
      }
      for (const layer of line.eventLayers || []) {
        for (const chain of Object.values(layer)) {
          if (Array.isArray(chain)) {
            for (const row of chain) local = Math.max(local, beatsOf(row.endTime));
          }
        }
      }
      return local;
    }, 0);
    for (const line of chartData.judgeLineList) {
      for (const layer of line.eventLayers || []) {
        for (const [key, chain] of Object.entries(layer)) {
          if (Array.isArray(chain)) layer[key] = compactChain(chain);
        }
      }
      for (const [key, chain] of Object.entries(line.extended || {})) {
        if (Array.isArray(chain)) line.extended[key] = compactChain(chain);
      }
      fillDefaults(line, endBeat);
    }
    return chartData;
  }
  function constantEvent(value, endBeat) {
    return {
      startTime: [-1e6, 0, 1],
      endTime: [Math.ceil(endBeat) + 4, 0, 1],
      start: value,
      end: value,
      easingType: 1
    };
  }
  function fillDefaults(line, endBeat) {
    const layer = line.eventLayers?.[0];
    if (!layer) return;
    const defaults = {
      moveXEvents: 0,
      moveYEvents: 0,
      rotateEvents: 0,
      alphaEvents: 255,
      speedEvents: 1
    };
    for (const [key, value] of Object.entries(defaults)) {
      const chain = layer[key];
      if (!Array.isArray(chain) || chain.length === 0) layer[key] = [constantEvent(value, endBeat)];
    }
  }
  async function mount({ canvas, chartUrl, onReady }) {
    canvas.width = CANVAS_W;
    canvas.height = CANVAS_H;
    await Images.loadAndOptimize({
      anchor: `${SKIN_DIR}/Anchor.png`,
      below: `${SKIN_DIR}/Below.png`
    });
    const respack = await loadSkin();
    respack.HIT_FX = buildHitFx();
    respack.spawnHitDrawer();
    const chartData = await (await fetch(chartUrl)).json();
    if (!chartData.judgeLineList) throw new Error("\u8FD9\u4E0D\u662F RPE \u683C\u5F0F\u7684\u8C31\u9762 json");
    const groups = Array.isArray(chartData.judgeLineGroup) ? chartData.judgeLineGroup.slice() : [];
    const maxGroup = chartData.judgeLineList.reduce(
      (top, line) => Math.max(top, Number(line.Group) || 0),
      0
    );
    chartData.judgeLineGroup = Array.from(
      { length: maxGroup + 1 },
      (_, index) => groups[index] || `Group ${index}`
    );
    const duration = Number(chartData.chartTime) || 60;
    sanitizeChart(chartData);
    const chart = Chart.fromRPEJSON(chartData, duration);
    const audioContext = new AudioContext();
    const processor = new AudioProcessor();
    await processor.init({
      tap: silentWav(0.03),
      drag: silentWav(0.03),
      flick: silentWav(0.03)
    });
    processor.volume = 0;
    const track = new Audio(URL.createObjectURL(silentWav(duration + 3)));
    track.preload = "auto";
    track.muted = true;
    const background = await createImageBitmap(await placeholderBackground());
    const player = new Player(canvas, processor, track, background, respack);
    player.greenLine = -1;
    Object.assign(player, {
      showsInfo: false,
      showsRenderingBaseline: false,
      showsLineID: false,
      showsLineCurve: false
    });
    const rawFillText = player.context.fillText.bind(player.context);
    player.context.fillText = ((text, x, y, maxWidth) => {
      if (/avg \d|^[0-9.]+s [0-9.]+b$/.test(String(text))) return;
      rawFillText(text, x, y, maxWidth);
    });
    player.receive(chart, async () => void 0);
    player.render();
    const noteCount = chartData.judgeLineList.reduce(
      (total, line) => total + (line.notes?.length || 0),
      0
    );
    onReady?.({
      duration,
      notes: noteCount,
      lines: chartData.judgeLineList.length
    });
    async function play() {
      if (audioContext.state === "suspended") await audioContext.resume();
      await track.play();
      player.play();
    }
    function pause() {
      player.pause();
    }
    function seekBeat(beat) {
      player.renderingBeats = Math.max(0, Math.min(beat, chart.getEffectiveBeats()));
      player.render();
    }
    function seekSeconds(seconds) {
      seekBeat(chart.timeCalculator.secondsToBeats(Math.max(0, seconds)));
    }
    function restart() {
      track.currentTime = 0;
      player.pause();
      seekBeat(0);
    }
    function setRate(rate) {
      track.defaultPlaybackRate = rate;
      track.playbackRate = rate;
    }
    function getState() {
      return {
        time: Math.max(0, player.time),
        duration,
        playing: !track.paused
      };
    }
    const noteTimes = [];
    for (const line of chartData.judgeLineList) {
      for (const note of line.notes ?? []) {
        const [bar, numerator, denominator] = note.startTime;
        noteTimes.push(chart.timeCalculator.toSeconds(bar + numerator / denominator));
      }
    }
    noteTimes.sort((left, right) => left - right);
    return { play, pause, seekBeat, seekSeconds, restart, setRate, getState, player, chart, noteTimes, chartData };
  }
  window.PhiLPlayer = { mount, canvasWidth: CANVAS_W, canvasHeight: CANVAS_H };
})();
