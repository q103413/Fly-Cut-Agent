/*! OpenReel, Augustus Otu and Contributors (2024-2026), MIT. See OPENREEL-LICENSE */
var __getOwnPropNames = Object.getOwnPropertyNames;
var __esm = (fn, res) => function __init() {
  return fn && (res = (0, fn[__getOwnPropNames(fn)[0]])(fn = 0)), res;
};

// sources/OpenReel/packages/core/src/vr/vr-layout.ts
var init_vr_layout = __esm({
  "sources/OpenReel/packages/core/src/vr/vr-layout.ts"() {
  }
});

// sources/OpenReel/packages/core/src/video/vr-image-effect-specs.ts
var VR_IMAGE_EFFECT_TYPES, SET, VR_IMAGE_TIME_DRIVEN, VR_GLOW_MAX_DEGREES, VR_GLITCH_DEFAULT_RATE, num4, layoutParam, acting, angle, RAW_SPECS, VR_IMAGE_EFFECT_SPECS;
var init_vr_image_effect_specs = __esm({
  "sources/OpenReel/packages/core/src/video/vr-image-effect-specs.ts"() {
    init_vr_layout();
    VR_IMAGE_EFFECT_TYPES = [
      "vr-sharpen",
      "vr-glow",
      "vr-chromatic-aberrations",
      "vr-digital-glitch",
      "vr-de-noise"
    ];
    SET = new Set(VR_IMAGE_EFFECT_TYPES);
    VR_IMAGE_TIME_DRIVEN = ["vr-digital-glitch"];
    VR_GLOW_MAX_DEGREES = 12;
    VR_GLITCH_DEFAULT_RATE = 12;
    num4 = (key, label, min, max, step, def, neutral, unit, keyframable = true, wrap) => ({
      key,
      label,
      kind: "number",
      min,
      max,
      step,
      unit,
      default: def,
      neutral,
      keyframable,
      ...wrap ? { wrap } : {}
    });
    layoutParam = () => ({
      key: "layout",
      label: "Frame layout",
      kind: "select",
      default: "mono",
      neutral: "mono",
      options: [
        { value: "mono", label: "Monoscopic" },
        { value: "over-under", label: "Stereo over/under" },
        { value: "side-by-side", label: "Stereo side by side" }
      ]
    });
    acting = (p, value) => ({ ...p, acting: value });
    angle = (key, label) => num4(key, label, -360, 360, 0.1, 0, 0, "\xB0", true, 360);
    RAW_SPECS = {
      "vr-sharpen": {
        type: "vr-sharpen",
        label: "VR Sharpen",
        description: "Seam-aware unsharp mask for a 360 picture: the radius is an angle, so detail is sharpened equally at every latitude, across the 0/360 seam and over the poles. Stereo eyes are sharpened separately",
        category: "Immersive Video",
        params: [layoutParam(), acting(num4("amount", "Sharpen amount", 0, 100, 0.1, 0, 0, "%"), 50), num4("radius", "Radius", 0.05, 3, 0.05, 0.4, 0.4, "\xB0")]
      },
      "vr-glow": {
        type: "vr-glow",
        label: "VR Glow",
        description: "Bloom for a 360 picture: pixels above the luminance threshold bleed light over an angular radius that wraps across the 0/360 seam and folds over the poles, tinted and added to the picture",
        category: "Immersive Video",
        params: [
          layoutParam(),
          num4("threshold", "Luminance threshold", 0, 100, 0.5, 60, 60, "%"),
          num4("radius", "Glow radius", 0.1, VR_GLOW_MAX_DEGREES, 0.1, 3, 3, "\xB0"),
          acting(num4("brightness", "Glow brightness", 0, 400, 1, 0, 0, "%"), 150),
          num4("tintR", "Tint R", 0, 255, 1, 255, 255, void 0, false),
          num4("tintG", "Tint G", 0, 255, 1, 255, 255, void 0, false),
          num4("tintB", "Tint B", 0, 255, 1, 255, 255, void 0, false)
        ]
      },
      "vr-chromatic-aberrations": {
        type: "vr-chromatic-aberrations",
        label: "VR Chromatic Aberrations",
        description: "Radial colour fringing defined on the sphere: red and blue are sampled at a slightly larger and smaller angle from the aberration centre (pan / tilt), so the fringes grow towards the edge of a reframed view and stay correct at the seam and the poles",
        category: "Immersive Video",
        params: [layoutParam(), acting(num4("amount", "Amount", 0, 100, 0.1, 0, 0, "%"), 25), angle("pan", "Centre pan"), angle("tilt", "Centre tilt")]
      },
      "vr-digital-glitch": {
        type: "vr-digital-glitch",
        label: "VR Digital Glitch",
        description: "Digital glitch for a 360 picture: bands of latitude slip around the sphere (a rotation, so the seam never tears), fine jitter rows and red / blue splits. Deterministic for a seed and time, so preview and export match; both stereo eyes glitch together",
        category: "Immersive Video",
        params: [
          layoutParam(),
          acting(num4("intensity", "Intensity", 0, 100, 0.1, 0, 0, "%"), 40),
          num4("seed", "Seed", 0, 9999, 1, 1, 1, void 0, false),
          num4("rate", "Changes per second", 1, 24, 1, VR_GLITCH_DEFAULT_RATE, VR_GLITCH_DEFAULT_RATE, "fps", false),
          num4("time", "Time offset", 0, 3600, 0.1, 0, 0, "s", false)
        ]
      },
      "vr-de-noise": {
        type: "vr-de-noise",
        label: "VR De-Noise",
        description: "Edge-preserving noise reduction for a 360 picture: a bilateral filter over an angular radius that wraps across the 0/360 seam and folds over the poles, so noise is cleaned equally at every latitude. Spatial only (no temporal averaging)",
        category: "Immersive Video",
        params: [layoutParam(), acting(num4("amount", "Noise level", 0, 100, 0.1, 0, 0, "%"), 40), acting(num4("radius", "Radius", 0.1, 3, 0.05, 0.5, 0.5, "\xB0"), 3)]
      }
    };
    VR_IMAGE_EFFECT_SPECS = Object.fromEntries(
      Object.keys(RAW_SPECS).map((type) => [
        type,
        { ...RAW_SPECS[type], params: RAW_SPECS[type].params.map((p) => p.acting === void 0 ? { ...p, acting: p.default } : p) }
      ])
    );
  }
});

// sources/OpenReel/packages/core/src/video/vr-effect-specs.ts
var VR_PRO_EFFECT_TYPES, VR_SET, VR_EFFECTS_WRITING_ALPHA, VR_BLUR_MAX_DEGREES, num5, select2, toggle2, layoutParam2, angle2, VR_PRO_EFFECT_SPECS;
var init_vr_effect_specs = __esm({
  "sources/OpenReel/packages/core/src/video/vr-effect-specs.ts"() {
    init_vr_layout();
    init_vr_image_effect_specs();
    VR_PRO_EFFECT_TYPES = [
      "vr-rotate-sphere",
      "vr-projection",
      "vr-blur",
      "vr-plane-to-sphere"
    ];
    VR_SET = new Set(VR_PRO_EFFECT_TYPES);
    VR_EFFECTS_WRITING_ALPHA = ["vr-projection", "vr-plane-to-sphere"];
    VR_BLUR_MAX_DEGREES = 15;
    num5 = (key, label, min, max, step, def, neutral, unit, keyframable = true, wrap) => ({
      key,
      label,
      kind: "number",
      min,
      max,
      step,
      unit,
      default: def,
      neutral,
      keyframable,
      ...wrap ? { wrap } : {}
    });
    select2 = (key, label, def, neutral, options) => ({
      key,
      label,
      kind: "select",
      default: def,
      neutral,
      options: options.map(([value, text]) => ({ value, label: text }))
    });
    toggle2 = (key, label, def, neutral) => ({
      key,
      label,
      kind: "toggle",
      default: def,
      neutral
    });
    layoutParam2 = () => select2("layout", "Frame layout", "mono", "mono", [
      ["mono", "Monoscopic"],
      ["over-under", "Stereo over/under"],
      ["side-by-side", "Stereo side by side"]
    ]);
    angle2 = (key, label, def = 0) => num5(key, label, -360, 360, 0.1, def, 0, "\xB0", true, 360);
    VR_PRO_EFFECT_SPECS = {
      "vr-rotate-sphere": {
        type: "vr-rotate-sphere",
        label: "VR Rotate Sphere",
        description: "Rotate a 360 picture: pan turns it about the vertical axis, tilt raises or lowers the horizon, roll turns it clockwise. The seam wraps and stereo eyes rotate together",
        category: "Immersive Video",
        params: [layoutParam2(), angle2("tilt", "Tilt"), angle2("pan", "Pan"), angle2("roll", "Roll")]
      },
      "vr-projection": {
        type: "vr-projection",
        label: "VR Projection",
        description: "Reframe 360 to flat: render a rectilinear view (or little planet / fisheye) of an equirectangular picture with keyframable pan, tilt, roll and field of view. The view is drawn in the largest rectangle of the chosen aspect that fits the clip, so scale the clip up to fill a flat sequence",
        category: "Immersive Video",
        params: [
          select2("mode", "Projection", "none", "none", [
            ["none", "None"],
            ["rectilinear", "Reframe to flat"],
            ["stereographic", "Little planet"],
            ["fisheye", "Fisheye"]
          ]),
          layoutParam2(),
          num5("fov", "Field of view", 10, 360, 0.1, 90, 90, "\xB0"),
          angle2("pan", "Pan"),
          angle2("tilt", "Tilt"),
          angle2("roll", "Roll"),
          num5("aspect", "View aspect (w/h)", 0.25, 4, 0.01, 16 / 9, 16 / 9, void 0, false)
        ]
      },
      "vr-blur": {
        type: "vr-blur",
        label: "VR Blur",
        description: "Seam-aware blur of a 360 picture: the radius is an angle, so it looks the same at every latitude, wraps across the 0/360 seam and folds over the poles",
        category: "Immersive Video",
        params: [layoutParam2(), num5("radius", "Blur radius", 0, VR_BLUR_MAX_DEGREES, 0.1, 0, 0, "\xB0")]
      },
      "vr-plane-to-sphere": {
        type: "vr-plane-to-sphere",
        label: "VR Plane to Sphere",
        description: "Place a flat clip (title, graphic, lower third) onto the sphere without distortion at a yaw/pitch with an angular width; the rest of the frame is transparent so it composites over the 360 footage below",
        category: "Immersive Video",
        params: [
          num5("width", "Angular width", 5, 179, 0.1, 60, 60, "\xB0"),
          angle2("pan", "Pan (yaw)"),
          angle2("tilt", "Tilt (pitch)"),
          angle2("roll", "Roll"),
          toggle2("enabled", "Place on sphere", false, false)
        ]
      }
    };
  }
});

// sources/OpenReel/packages/core/src/video/vr-runtime-loader.ts
var init_vr_runtime_loader = __esm({
  "sources/OpenReel/packages/core/src/video/vr-runtime-loader.ts"() {
    init_vr_effect_specs();
    init_vr_image_effect_specs();
  }
});

// sources/OpenReel/packages/core/src/video/effect-parameter-units.ts
var percentageParameters = {
  brightness: "value",
  sharpen: "amount",
  vignette: "amount",
  grain: "amount"
};
function convert(type, params, exponent) {
  const key = percentageParameters[type];
  const value = key ? params[key] : void 0;
  if (typeof value !== "number" || !Number.isFinite(value)) return { ...params };
  const [coefficient, power = "0"] = String(value).split("e");
  return { ...params, [key]: Number(`${coefficient}e${Number(power) + exponent}`) };
}
function toRuntimeVideoEffectParams(type, normalized) {
  return convert(type, normalized, 2);
}
function toNormalizedVideoEffectParams(type, runtime) {
  return convert(type, runtime, -2);
}

// sources/OpenReel/packages/core/src/types/effects.ts
var AUDIO_EFFECT_TYPES = [
  "gain",
  "pan",
  "eq",
  "compressor",
  "reverb",
  "delay",
  "noiseReduction",
  "deHum",
  "deClick",
  "deClip",
  "deEss",
  "deReverb",
  "gate",
  "brickwallLimiter",
  "lowPass",
  "spectralRepair",
  "enhanceSpeech",
  "reduceReverb",
  "fadeIn",
  "fadeOut",
  "chorus",
  "flanger",
  "phaser",
  "distortion",
  "stereoWidth",
  "invertPolarity",
  "channelMap"
];
var TRANSITION_TYPES = [
  "crossfade",
  "dipToBlack",
  "dipToWhite",
  "wipe",
  "slide",
  "zoom",
  "push",
  "circleReveal",
  "blur",
  "whipPan",
  "radialWipe",
  "pixelate",
  "glitch",
  "blinds",
  "diamondReveal",
  "spin",
  "flip",
  "splitReveal",
  "flash",
  "filmBurn",
  "mosaic",
  "ripple",
  "pageTurn",
  "colorSplit",
  "irisRound",
  "irisBox",
  "irisCross",
  "irisDiamond",
  "bandWipe",
  "barnDoor",
  "clockWipe",
  "gradientWipe",
  "filmDissolve",
  "additiveDissolve",
  "cubeSpin",
  "crossZoom",
  "pagePeel",
  "checkerboard",
  "checkerWipe",
  "inset",
  "split",
  "wedgeWipe",
  "randomBlocks",
  "randomWipe",
  "flipOver",
  "morphCut"
];

// sources/OpenReel/packages/core/src/video/transition-luma-limits.ts
var LUMA_MAX_SIDE = 256;
var LUMA_MAX_ENCODED_LENGTH = Math.ceil(LUMA_MAX_SIDE * LUMA_MAX_SIDE / 3) * 4;

// sources/OpenReel/packages/core/src/types/timeline.ts
var EASING_TYPES = [
  "linear",
  "ease",
  "ease-in",
  "ease-out",
  "ease-in-out",
  "hold",
  "bezier",
  "smoothstep",
  "smootherstep",
  "snappy",
  "smooth",
  "easeInQuad",
  "easeOutQuad",
  "easeInOutQuad",
  "easeInCubic",
  "easeOutCubic",
  "easeInOutCubic",
  "easeInQuart",
  "easeOutQuart",
  "easeInOutQuart",
  "easeInQuint",
  "easeOutQuint",
  "easeInOutQuint",
  "easeInSine",
  "easeOutSine",
  "easeInOutSine",
  "easeInExpo",
  "easeOutExpo",
  "easeInOutExpo",
  "easeInCirc",
  "easeOutCirc",
  "easeInOutCirc",
  "easeInBack",
  "easeOutBack",
  "easeInOutBack",
  "easeInBackStrong",
  "easeOutBackStrong",
  "easeInOutBackStrong",
  "easeInElastic",
  "easeOutElastic",
  "easeInOutElastic",
  "easeInElasticSoft",
  "easeOutElasticSoft",
  "easeInOutElasticSoft",
  "easeInBounce",
  "easeOutBounce",
  "easeInOutBounce",
  "easeInBounceSmall",
  "easeOutBounceSmall",
  "easeInOutBounceSmall"
];

// sources/OpenReel/packages/core/src/animation/easing-functions.ts
var PI = Math.PI;
var c1 = 1.70158;
var c2 = c1 * 1.525;
var c3 = c1 + 1;
var c4 = 2 * PI / 3;
var c5 = 2 * PI / 4.5;
var bounceOut = (t) => {
  const n1 = 7.5625;
  const d1 = 2.75;
  if (t < 1 / d1) {
    return n1 * t * t;
  } else if (t < 2 / d1) {
    return n1 * (t -= 1.5 / d1) * t + 0.75;
  } else if (t < 2.5 / d1) {
    return n1 * (t -= 2.25 / d1) * t + 0.9375;
  } else {
    return n1 * (t -= 2.625 / d1) * t + 0.984375;
  }
};
var elasticIn = (t) => t === 0 ? 0 : t === 1 ? 1 : -Math.pow(2, 10 * t - 10) * Math.sin((t * 10 - 10.75) * c4);
var elasticOut = (t) => t === 0 ? 0 : t === 1 ? 1 : Math.pow(2, -10 * t) * Math.sin((t * 10 - 0.75) * c4) + 1;
var elasticInOut = (t) => t === 0 ? 0 : t === 1 ? 1 : t < 0.5 ? -(Math.pow(2, 20 * t - 10) * Math.sin((20 * t - 11.125) * c5)) / 2 : Math.pow(2, -20 * t + 10) * Math.sin((20 * t - 11.125) * c5) / 2 + 1;
var EASING_FUNCTIONS = {
  linear: (t) => t,
  ease: cubicBezier(0.25, 0.1, 0.25, 1),
  "ease-in": (t) => t * t,
  "ease-out": (t) => 1 - (1 - t) * (1 - t),
  "ease-in-out": (t) => t < 0.5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2,
  hold: (t) => t >= 1 ? 1 : 0,
  bezier: cubicBezier(0.25, 0.1, 0.25, 1),
  smoothstep: (t) => t * t * (3 - 2 * t),
  smootherstep: (t) => t * t * t * (t * (t * 6 - 15) + 10),
  snappy: cubicBezier(0.19, 1, 0.22, 1),
  smooth: cubicBezier(0.4, 0, 0.2, 1),
  easeInQuad: (t) => t * t,
  easeOutQuad: (t) => 1 - (1 - t) * (1 - t),
  easeInOutQuad: (t) => t < 0.5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2,
  easeInCubic: (t) => t * t * t,
  easeOutCubic: (t) => 1 - Math.pow(1 - t, 3),
  easeInOutCubic: (t) => t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2,
  easeInQuart: (t) => t * t * t * t,
  easeOutQuart: (t) => 1 - Math.pow(1 - t, 4),
  easeInOutQuart: (t) => t < 0.5 ? 8 * t * t * t * t : 1 - Math.pow(-2 * t + 2, 4) / 2,
  easeInQuint: (t) => t * t * t * t * t,
  easeOutQuint: (t) => 1 - Math.pow(1 - t, 5),
  easeInOutQuint: (t) => t < 0.5 ? 16 * t * t * t * t * t : 1 - Math.pow(-2 * t + 2, 5) / 2,
  easeInSine: (t) => 1 - Math.cos(t * PI / 2),
  easeOutSine: (t) => Math.sin(t * PI / 2),
  easeInOutSine: (t) => -(Math.cos(PI * t) - 1) / 2,
  easeInExpo: (t) => t === 0 ? 0 : Math.pow(2, 10 * t - 10),
  easeOutExpo: (t) => t === 1 ? 1 : 1 - Math.pow(2, -10 * t),
  easeInOutExpo: (t) => t === 0 ? 0 : t === 1 ? 1 : t < 0.5 ? Math.pow(2, 20 * t - 10) / 2 : (2 - Math.pow(2, -20 * t + 10)) / 2,
  easeInCirc: (t) => 1 - Math.sqrt(1 - Math.pow(t, 2)),
  easeOutCirc: (t) => Math.sqrt(1 - Math.pow(t - 1, 2)),
  easeInOutCirc: (t) => t < 0.5 ? (1 - Math.sqrt(1 - Math.pow(2 * t, 2))) / 2 : (Math.sqrt(1 - Math.pow(-2 * t + 2, 2)) + 1) / 2,
  easeInBack: (t) => c3 * t * t * t - c1 * t * t,
  easeOutBack: (t) => 1 + c3 * Math.pow(t - 1, 3) + c1 * Math.pow(t - 1, 2),
  easeInOutBack: (t) => t < 0.5 ? Math.pow(2 * t, 2) * ((c2 + 1) * 2 * t - c2) / 2 : (Math.pow(2 * t - 2, 2) * ((c2 + 1) * (t * 2 - 2) + c2) + 2) / 2,
  easeInBackStrong: (t) => {
    const overshoot = 2.70158;
    return (overshoot + 1) * t * t * t - overshoot * t * t;
  },
  easeOutBackStrong: (t) => {
    const overshoot = 2.70158;
    return 1 + (overshoot + 1) * Math.pow(t - 1, 3) + overshoot * Math.pow(t - 1, 2);
  },
  easeInOutBackStrong: (t) => {
    const overshoot = 2.70158 * 1.525;
    return t < 0.5 ? Math.pow(2 * t, 2) * ((overshoot + 1) * 2 * t - overshoot) / 2 : (Math.pow(2 * t - 2, 2) * ((overshoot + 1) * (t * 2 - 2) + overshoot) + 2) / 2;
  },
  easeInElastic: elasticIn,
  easeOutElastic: elasticOut,
  easeInOutElastic: elasticInOut,
  easeInElasticSoft: (t) => t + (elasticIn(t) - t) * 0.65,
  easeOutElasticSoft: (t) => t + (elasticOut(t) - t) * 0.65,
  easeInOutElasticSoft: (t) => t + (elasticInOut(t) - t) * 0.65,
  easeInBounce: (t) => 1 - bounceOut(1 - t),
  easeOutBounce: bounceOut,
  easeInOutBounce: (t) => t < 0.5 ? (1 - bounceOut(1 - 2 * t)) / 2 : (1 + bounceOut(2 * t - 1)) / 2,
  easeInBounceSmall: (t) => t + (1 - bounceOut(1 - t) - t) * 0.82,
  easeOutBounceSmall: (t) => t + (bounceOut(t) - t) * 0.82,
  easeInOutBounceSmall: (t) => {
    const bounced = t < 0.5 ? (1 - bounceOut(1 - 2 * t)) / 2 : (1 + bounceOut(2 * t - 1)) / 2;
    return t + (bounced - t) * 0.82;
  }
};
function cubicBezier(x1, y1, x2, y2) {
  const cx = 3 * x1;
  const bx = 3 * (x2 - x1) - cx;
  const ax = 1 - cx - bx;
  const cy = 3 * y1;
  const by = 3 * (y2 - y1) - cy;
  const ay = 1 - cy - by;
  const sampleCurveX = (t) => ((ax * t + bx) * t + cx) * t;
  const sampleCurveY = (t) => ((ay * t + by) * t + cy) * t;
  const sampleCurveDerivativeX = (t) => (3 * ax * t + 2 * bx) * t + cx;
  const solveCurveX = (x) => {
    let t2 = x;
    for (let i = 0; i < 8; i++) {
      const x22 = sampleCurveX(t2) - x;
      if (Math.abs(x22) < 1e-6) return t2;
      const d2 = sampleCurveDerivativeX(t2);
      if (Math.abs(d2) < 1e-6) break;
      t2 = t2 - x22 / d2;
    }
    let t0 = 0;
    let t1 = 1;
    t2 = x;
    while (t0 < t1) {
      const x22 = sampleCurveX(t2);
      if (Math.abs(x22 - x) < 1e-6) return t2;
      if (x > x22)
        t0 = t2;
      else t1 = t2;
      t2 = (t1 - t0) * 0.5 + t0;
    }
    return t2;
  };
  return (t) => sampleCurveY(solveCurveX(t));
}

// sources/OpenReel/packages/core/src/animation/keyframe-bezier.ts
var BEZIER_Y_MIN = -2;
var BEZIER_Y_MAX = 3;
var DEFAULT_BEZIER_HANDLES = {
  in: { x: 0.25, y: 0.1 },
  out: { x: 0.25, y: 1 }
};
var LINEAR_BEZIER_HANDLES = {
  in: { x: 1 / 3, y: 1 / 3 },
  out: { x: 2 / 3, y: 2 / 3 }
};
var clamp = (value, min, max) => Math.min(max, Math.max(min, value));
var finiteOr = (value, fallback) => Number.isFinite(value) ? value : fallback;
function solveBezierEase(t, x1, y1, x2, y2) {
  if (!(t > 0)) return 0;
  if (t >= 1) return 1;
  const cx1 = clamp(finiteOr(x1, 0), 0, 1);
  const cx2 = clamp(finiteOr(x2, 1), 0, 1);
  const cy1 = clamp(finiteOr(y1, 0), BEZIER_Y_MIN, BEZIER_Y_MAX);
  const cy2 = clamp(finiteOr(y2, 1), BEZIER_Y_MIN, BEZIER_Y_MAX);
  const ax = 3 * cx1 - 3 * cx2 + 1, bx = 3 * cx2 - 6 * cx1, cx = 3 * cx1;
  const ay = 3 * cy1 - 3 * cy2 + 1, by = 3 * cy2 - 6 * cy1, cy = 3 * cy1;
  const sx = (u2) => ((ax * u2 + bx) * u2 + cx) * u2;
  const sy = (u2) => ((ay * u2 + by) * u2 + cy) * u2;
  const dx = (u2) => (3 * ax * u2 + 2 * bx) * u2 + cx;
  let u = t;
  for (let i = 0; i < 8; i++) {
    const err = sx(u) - t;
    if (Math.abs(err) < 1e-9) return sy(u);
    const slope = dx(u);
    if (Math.abs(slope) < 1e-6) break;
    u -= err / slope;
  }
  let lo = 0, hi = 1;
  u = t;
  for (let i = 0; i < 40; i++) {
    const err = sx(u) - t;
    if (Math.abs(err) < 1e-9) break;
    if (err > 0) hi = u;
    else lo = u;
    u = (lo + hi) / 2;
  }
  return sy(u);
}

// sources/OpenReel/packages/core/src/video/animation-engine.ts
var AnimationEngine = class {
  getValueAtTime(keyframes, time) {
    if (keyframes.length === 0) {
      return {
        value: void 0,
        keyframeA: null,
        keyframeB: null,
        progress: 0
      };
    }
    const sorted = [...keyframes].sort((a, b) => a.time - b.time);
    if (time <= sorted[0].time) {
      return {
        value: sorted[0].value,
        keyframeA: sorted[0],
        keyframeB: null,
        progress: 0
      };
    }
    if (time >= sorted[sorted.length - 1].time) {
      return {
        value: sorted[sorted.length - 1].value,
        keyframeA: sorted[sorted.length - 1],
        keyframeB: null,
        progress: 1
      };
    }
    let keyframeA = null;
    let keyframeB = null;
    for (let i = 0; i < sorted.length - 1; i++) {
      if (time >= sorted[i].time && time <= sorted[i + 1].time) {
        keyframeA = sorted[i];
        keyframeB = sorted[i + 1];
        break;
      }
    }
    if (!keyframeA || !keyframeB) {
      return {
        value: sorted[sorted.length - 1].value,
        keyframeA: sorted[sorted.length - 1],
        keyframeB: null,
        progress: 1
      };
    }
    const duration = keyframeB.time - keyframeA.time;
    const elapsed = time - keyframeA.time;
    const linearProgress = duration > 0 ? elapsed / duration : 0;
    const easedProgress = this.applyKeyframeEasing(linearProgress, keyframeA);
    const value = this.interpolateValue(
      keyframeA.value,
      keyframeB.value,
      easedProgress
    );
    return {
      value,
      keyframeA,
      keyframeB,
      progress: easedProgress
    };
  }
  interpolate(kf1, kf2, time) {
    const [keyframeA, keyframeB] = kf1.time <= kf2.time ? [kf1, kf2] : [kf2, kf1];
    const clampedTime = Math.max(
      keyframeA.time,
      Math.min(keyframeB.time, time)
    );
    const duration = keyframeB.time - keyframeA.time;
    const elapsed = clampedTime - keyframeA.time;
    const linearProgress = duration > 0 ? elapsed / duration : 0;
    const easedProgress = this.applyKeyframeEasing(linearProgress, keyframeA);
    return this.interpolateValue(
      keyframeA.value,
      keyframeB.value,
      easedProgress
    );
  }
  /** Easing for the segment leaving `keyframe`, honouring its saved Bezier handles. */
  applyKeyframeEasing(t, keyframe) {
    const handles = keyframe.bezierHandles;
    if (keyframe.easing === "bezier" && handles) {
      return this.applyEasing(t, "bezier", {
        x1: handles.in.x,
        y1: handles.in.y,
        x2: handles.out.x,
        y2: handles.out.y
      });
    }
    return this.applyEasing(t, keyframe.easing);
  }
  applyEasing(t, easing, bezierPoints) {
    const clampedT = Math.max(0, Math.min(1, t));
    if (easing === "bezier") {
      if (bezierPoints) {
        return this.cubicBezier(
          clampedT,
          bezierPoints.x1,
          bezierPoints.y1,
          bezierPoints.x2,
          bezierPoints.y2
        );
      }
      return this.cubicBezier(clampedT, 0.25, 0.1, 0.25, 1);
    }
    if (easing === "ease-in") {
      return EASING_FUNCTIONS.easeInQuad(clampedT);
    }
    if (easing === "ease-out") {
      return EASING_FUNCTIONS.easeOutQuad(clampedT);
    }
    if (easing === "ease-in-out") {
      return EASING_FUNCTIONS.easeInOutQuad(clampedT);
    }
    const easingFn = EASING_FUNCTIONS[easing];
    if (easingFn) {
      return easingFn(clampedT);
    }
    return clampedT;
  }
  cubicBezier(t, x1, y1, x2, y2) {
    return solveBezierEase(t, x1, y1, x2, y2);
  }
  interpolateValue(valueA, valueB, progress) {
    if (typeof valueA === "number" && typeof valueB === "number") {
      return valueA + (valueB - valueA) * progress;
    }
    if (typeof valueA === "object" && typeof valueB === "object" && valueA !== null && valueB !== null) {
      const result = {};
      const objA = valueA;
      const objB = valueB;
      for (const key of Object.keys(objA)) {
        if (key in objB) {
          result[key] = this.interpolateValue(objA[key], objB[key], progress);
        } else {
          result[key] = objA[key];
        }
      }
      return result;
    }
    return progress < 0.5 ? valueA : valueB;
  }
  // Keyframe CRUD Operations
  addKeyframe(keyframes, keyframe) {
    const existingIndex = keyframes.findIndex(
      (kf) => kf.time === keyframe.time && kf.property === keyframe.property
    );
    if (existingIndex >= 0) {
      const result = [...keyframes];
      result[existingIndex] = keyframe;
      return result;
    }
    return [...keyframes, keyframe].sort((a, b) => a.time - b.time);
  }
  removeKeyframe(keyframes, keyframeId) {
    return keyframes.filter((kf) => kf.id !== keyframeId);
  }
  updateKeyframe(keyframes, keyframeId, updates) {
    const result = keyframes.map((kf) => {
      if (kf.id === keyframeId) {
        return { ...kf, ...updates };
      }
      return kf;
    });
    if (updates.time !== void 0) {
      result.sort((a, b) => a.time - b.time);
    }
    return result;
  }
  getKeyframesForProperty(keyframes, property) {
    return keyframes.filter((kf) => kf.property === property).sort((a, b) => a.time - b.time);
  }
  findKeyframeAtTime(keyframes, property, time, tolerance = 1e-3) {
    return keyframes.find(
      (kf) => kf.property === property && Math.abs(kf.time - time) <= tolerance
    ) || null;
  }
  clearCache() {
  }
};

// sources/OpenReel/packages/core/src/animation/spatial-path.ts
var SPATIAL_SAME_TIME = 1e-6;
var ARC_STEPS = 128;
var EPS = 1e-12;
var ZERO = { x: 0, y: 0 };
var isNum = (key) => typeof key.value === "number" && Number.isFinite(key.value) && Number.isFinite(key.time);
var sub = (a, b) => ({ x: a.x - b.x, y: a.y - b.y });
var add = (a, b) => ({ x: a.x + b.x, y: a.y + b.y });
var scale = (a, k) => ({ x: a.x * k, y: a.y * k });
var len = (a) => Math.hypot(a.x, a.y);
var finiteVec = (v) => v && Number.isFinite(v.x) && Number.isFinite(v.y) ? { x: v.x, y: v.y } : ZERO;
function pairPositionKeys(keys) {
  const xs = keys.filter((k) => k.property === "position.x").sort((a, b) => a.time - b.time);
  const ys = keys.filter((k) => k.property === "position.y").sort((a, b) => a.time - b.time);
  if (xs.length < 2 || xs.length !== ys.length) return null;
  const pairs = [];
  for (let i = 0; i < xs.length; i++) {
    const x = xs[i], y = ys[i];
    if (!isNum(x) || !isNum(y) || Math.abs(x.time - y.time) > SPATIAL_SAME_TIME) return null;
    if (i > 0 && x.time - xs[i - 1].time <= SPATIAL_SAME_TIME) return null;
    pairs.push({ x, y });
  }
  return pairs;
}
function autoSpatialTangents(points, k) {
  const prev = points[k - 1], next = points[k + 1];
  if (!prev || !next) return { in: ZERO, out: ZERO };
  const chord = sub(next, prev);
  const chordLen = len(chord);
  if (chordLen < EPS) return { in: ZERO, out: ZERO };
  const dir = scale(chord, 1 / chordLen);
  const here = points[k];
  return {
    out: scale(dir, len(sub(next, here)) / 3),
    in: scale(dir, -len(sub(here, prev)) / 3)
  };
}
function resolveSpatialVertices(keys) {
  const pairs = pairPositionKeys(keys);
  if (!pairs) return null;
  const points = pairs.map((p) => ({ x: p.x.value, y: p.y.value }));
  return pairs.map((pair2, i) => {
    const mode = pair2.x.spatialMode ?? "linear";
    let tangentIn = ZERO, tangentOut = ZERO;
    if (mode === "auto-bezier") {
      const auto = autoSpatialTangents(points, i);
      tangentIn = auto.in;
      tangentOut = auto.out;
    } else if (mode === "bezier" || mode === "continuous-bezier") {
      tangentIn = finiteVec(pair2.x.spatialIn);
      tangentOut = finiteVec(pair2.x.spatialOut);
    }
    return { index: i, time: pair2.x.time, xKeyId: pair2.x.id, yKeyId: pair2.y.id, point: points[i], mode, tangentIn, tangentOut };
  });
}
function bezierPoint(seg, u) {
  const v = 1 - u;
  const a = v * v * v, b = 3 * v * v * u, c = 3 * v * u * u, d = u * u * u;
  return {
    x: a * seg.p0.x + b * seg.c1.x + c * seg.c2.x + d * seg.p3.x,
    y: a * seg.p0.y + b * seg.c1.y + c * seg.c2.y + d * seg.p3.y
  };
}
function bezierDerivative(seg, u) {
  const v = 1 - u;
  const a = 3 * v * v, b = 6 * v * u, c = 3 * u * u;
  const d1 = sub(seg.c1, seg.p0), d2 = sub(seg.c2, seg.c1), d3 = sub(seg.p3, seg.c2);
  return add(add(scale(d1, a), scale(d2, b)), scale(d3, c));
}
function arcLengthTable(seg, steps = ARC_STEPS) {
  const table = [0];
  let prev = seg.p0;
  for (let i = 1; i <= steps; i++) {
    const point = bezierPoint(seg, i / steps);
    table.push(table[i - 1] + len(sub(point, prev)));
    prev = point;
  }
  return table;
}
var isStraight = (seg) => len(sub(seg.c1, seg.p0)) < EPS && len(sub(seg.c2, seg.p3)) < EPS;
function pointAtArcFraction(seg, fraction) {
  if (isStraight(seg)) return add(seg.p0, scale(sub(seg.p3, seg.p0), fraction));
  const table = arcLengthTable(seg);
  const total = table[table.length - 1];
  if (!(total > EPS)) return seg.p0;
  if (fraction <= 0 || fraction >= 1) {
    const atEnd = fraction >= 1;
    const d = bezierDerivative(seg, atEnd ? 1 : 0);
    const dl = len(d);
    const dir = dl > EPS ? scale(d, 1 / dl) : scale(sub(seg.p3, seg.p0), 1 / total);
    const overshoot = (atEnd ? fraction - 1 : fraction) * total;
    return add(atEnd ? seg.p3 : seg.p0, scale(dir, overshoot));
  }
  const target = fraction * total;
  let lo = 0, hi = table.length - 1;
  while (hi - lo > 1) {
    const mid = lo + hi >> 1;
    if (table[mid] <= target) lo = mid;
    else hi = mid;
  }
  const span = table[hi] - table[lo];
  const frac = span > EPS ? (target - table[lo]) / span : 0;
  return bezierPoint(seg, (lo + frac) / (table.length - 1));
}
function spatialSegments(vertices) {
  const segments = [];
  for (let i = 0; i < vertices.length - 1; i++) {
    const a = vertices[i], b = vertices[i + 1];
    segments.push({ p0: a.point, c1: add(a.point, a.tangentOut), c2: add(b.point, b.tangentIn), p3: b.point });
  }
  return segments;
}
function samplePositionPath(keys, time, ease) {
  if (!keys || keys.length < 4) return null;
  if (!keys.some((k) => k.property === "position.x" && k.spatialMode && k.spatialMode !== "linear")) return null;
  const vertices = resolveSpatialVertices(keys);
  if (!vertices) return null;
  const first = vertices[0], last = vertices[vertices.length - 1];
  if (time <= first.time) return first.point;
  if (time >= last.time) return last.point;
  const xKeys = keys.filter((k) => k.property === "position.x").sort((a2, b2) => a2.time - b2.time);
  let i = 0;
  while (i < vertices.length - 2 && time > vertices[i + 1].time) i++;
  const a = vertices[i], b = vertices[i + 1];
  const dur = b.time - a.time;
  const t = dur > 0 ? (time - a.time) / dur : 0;
  const progress = ease(Math.max(0, Math.min(1, t)), xKeys[i]);
  if (!Number.isFinite(progress)) return null;
  return pointAtArcFraction(spatialSegments(vertices)[i], progress);
}

// sources/OpenReel/packages/core/src/animation/keyframe-easing.ts
var isNamedEasing = (easing) => easing in EASING_FUNCTIONS;
function easeKeyframeSegment(t, keyframe) {
  const clampedT = Math.max(0, Math.min(1, t));
  if (keyframe.bezierHandles && keyframe.easing === "bezier") {
    return solveBezierEase(clampedT, keyframe.bezierHandles.in.x, keyframe.bezierHandles.in.y, keyframe.bezierHandles.out.x, keyframe.bezierHandles.out.y);
  }
  switch (keyframe.easing) {
    case "linear":
      return clampedT;
    case "ease-in":
      return clampedT * clampedT;
    case "ease-out":
      return clampedT * (2 - clampedT);
    case "ease-in-out":
      return clampedT < 0.5 ? 2 * clampedT * clampedT : -1 + (4 - 2 * clampedT) * clampedT;
    case "bezier":
      return solveBezierEase(clampedT, DEFAULT_BEZIER_HANDLES.in.x, DEFAULT_BEZIER_HANDLES.in.y, DEFAULT_BEZIER_HANDLES.out.x, DEFAULT_BEZIER_HANDLES.out.y);
    default:
      if (isNamedEasing(keyframe.easing)) return EASING_FUNCTIONS[keyframe.easing](clampedT);
      return clampedT;
  }
}

// sources/OpenReel/packages/core/src/video/keyframe-engine.ts
function shortestDelta(a, b, period) {
  const d = b - a;
  return d - period * Math.round(d / period);
}
var KeyframeEngine = class {
  animationEngine;
  motionPaths = /* @__PURE__ */ new Map();
  clipboard = null;
  constructor(animationEngine) {
    this.animationEngine = animationEngine || new AnimationEngine();
  }
  // Keyframe CRUD Operations
  addKeyframe(_clipId, property, time, value, easing = "linear") {
    const keyframe = {
      id: this.generateKeyframeId(),
      time,
      property,
      value,
      easing: this.mapEasingPresetToType(easing),
      bezierHandles: easing === "linear" ? void 0 : this.getDefaultBezierHandles(easing)
    };
    return keyframe;
  }
  removeKeyframe(keyframes, keyframeId) {
    return keyframes.filter((kf) => kf.id !== keyframeId);
  }
  updateKeyframe(keyframes, keyframeId, updates) {
    const result = keyframes.map((kf) => {
      if (kf.id === keyframeId) {
        return { ...kf, ...updates };
      }
      return kf;
    });
    if (updates.time !== void 0) {
      result.sort((a, b) => a.time - b.time);
    }
    return result;
  }
  getKeyframe(keyframes, keyframeId) {
    return keyframes.find((kf) => kf.id === keyframeId) || null;
  }
  getKeyframesForProperty(keyframes, property) {
    return keyframes.filter((kf) => kf.property === property).sort((a, b) => a.time - b.time);
  }
  /**
   * Value of a keyframed property at `time`. `options.wrap` marks an angle with that period (degrees): numbers then
   * interpolate along the shorter arc, so 350 to 10 passes through 360 instead of 180.
   */
  getValueAtTime(keyframes, time, options) {
    if (keyframes.length === 0) {
      return {
        value: void 0,
        keyframeA: null,
        keyframeB: null,
        progress: 0,
        easedProgress: 0
      };
    }
    const sorted = [...keyframes].sort((a, b) => a.time - b.time);
    if (time <= sorted[0].time) {
      return {
        value: sorted[0].value,
        keyframeA: sorted[0],
        keyframeB: null,
        progress: 0,
        easedProgress: 0
      };
    }
    if (time >= sorted[sorted.length - 1].time) {
      return {
        value: sorted[sorted.length - 1].value,
        keyframeA: sorted[sorted.length - 1],
        keyframeB: null,
        progress: 1,
        easedProgress: 1
      };
    }
    let keyframeA = null;
    let keyframeB = null;
    for (let i = 0; i < sorted.length - 1; i++) {
      if (time >= sorted[i].time && time <= sorted[i + 1].time) {
        keyframeA = sorted[i];
        keyframeB = sorted[i + 1];
        break;
      }
    }
    if (!keyframeA || !keyframeB) {
      return {
        value: sorted[sorted.length - 1].value,
        keyframeA: sorted[sorted.length - 1],
        keyframeB: null,
        progress: 1,
        easedProgress: 1
      };
    }
    const duration = keyframeB.time - keyframeA.time;
    const elapsed = time - keyframeA.time;
    const linearProgress = duration > 0 ? elapsed / duration : 0;
    const easedProgress = this.applyEasing(linearProgress, keyframeA);
    const wrap = options?.wrap;
    const value = wrap && typeof keyframeA.value === "number" && typeof keyframeB.value === "number" ? keyframeA.value + shortestDelta(keyframeA.value, keyframeB.value, wrap) * easedProgress : this.interpolateValue(keyframeA.value, keyframeB.value, easedProgress);
    return {
      value,
      keyframeA,
      keyframeB,
      progress: linearProgress,
      easedProgress
    };
  }
  // Easing Presets
  getEasingPresets() {
    return [
      "linear",
      "ease-in",
      "ease-out",
      "ease-in-out",
      "bounce",
      "elastic",
      "spring"
    ];
  }
  setEasing(keyframes, keyframeId, easing) {
    return keyframes.map((kf) => {
      if (kf.id === keyframeId) {
        if (typeof easing === "string") {
          return {
            ...kf,
            easing: this.mapEasingPresetToType(easing),
            bezierHandles: this.getDefaultBezierHandles(easing)
          };
        } else {
          return {
            ...kf,
            easing: "bezier",
            bezierHandles: {
              in: { x: easing.controlPoints[0], y: easing.controlPoints[1] },
              out: { x: easing.controlPoints[2], y: easing.controlPoints[3] }
            }
          };
        }
      }
      return kf;
    });
  }
  /** Eased progress for the segment leaving `keyframe` (the single source of truth for graph, preview and export). */
  easeSegment(t, keyframe) {
    return this.applyEasing(t, keyframe);
  }
  applyEasing(t, keyframe) {
    return easeKeyframeSegment(t, keyframe);
  }
  applyEasingPreset(t, preset) {
    const clampedT = Math.max(0, Math.min(1, t));
    switch (preset) {
      case "linear":
        return clampedT;
      case "ease-in":
        return this.easeIn(clampedT);
      case "ease-out":
        return this.easeOut(clampedT);
      case "ease-in-out":
        return this.easeInOut(clampedT);
      case "bounce":
        return this.bounce(clampedT);
      case "elastic":
        return this.elastic(clampedT);
      case "spring":
        return this.spring(clampedT);
      default:
        return clampedT;
    }
  }
  easeIn(t) {
    return t * t;
  }
  easeOut(t) {
    return t * (2 - t);
  }
  easeInOut(t) {
    return t < 0.5 ? 2 * t * t : -1 + (4 - 2 * t) * t;
  }
  bounce(t) {
    if (t < 1 / 2.75) {
      return 7.5625 * t * t;
    } else if (t < 2 / 2.75) {
      const t2 = t - 1.5 / 2.75;
      return 7.5625 * t2 * t2 + 0.75;
    } else if (t < 2.5 / 2.75) {
      const t2 = t - 2.25 / 2.75;
      return 7.5625 * t2 * t2 + 0.9375;
    } else {
      const t2 = t - 2.625 / 2.75;
      return 7.5625 * t2 * t2 + 0.984375;
    }
  }
  elastic(t) {
    if (t === 0 || t === 1) return t;
    const p = 0.3;
    const s = p / 4;
    return Math.pow(2, -10 * t) * Math.sin((t - s) * (2 * Math.PI) / p) + 1;
  }
  spring(t) {
    if (t === 0 || t === 1) return t;
    const factor = 0.4;
    return 1 - Math.pow(Math.cos(t * Math.PI * 4.5), 3) * Math.pow(1 - t, 2.2) * factor - (1 - t);
  }
  // Bezier Curve Interpolation
  updateBezierHandles(keyframes, keyframeId, handles) {
    return keyframes.map((kf) => {
      if (kf.id === keyframeId) {
        return {
          ...kf,
          easing: "bezier",
          bezierHandles: handles
        };
      }
      return kf;
    });
  }
  getBezierControlPoints(keyframe) {
    if (!keyframe.bezierHandles) return null;
    return {
      x1: keyframe.bezierHandles.in.x,
      y1: keyframe.bezierHandles.in.y,
      x2: keyframe.bezierHandles.out.x,
      y2: keyframe.bezierHandles.out.y
    };
  }
  interpolateWithBezier(valueA, valueB, t, controlPoints) {
    const easedT = this.animationEngine.cubicBezier(
      t,
      controlPoints.x1,
      controlPoints.y1,
      controlPoints.x2,
      controlPoints.y2
    );
    return this.interpolateValue(valueA, valueB, easedT);
  }
  copyKeyframes(keyframes, sourceClipId, sourceProperty) {
    const clipboard = {
      keyframes: keyframes.map((kf) => ({ ...kf })),
      sourceClipId,
      sourceProperty,
      copiedAt: Date.now()
    };
    this.clipboard = clipboard;
    return clipboard;
  }
  pasteKeyframes(clipboard, _targetClipId, targetProperty, timeOffset = 0) {
    const minTime = Math.min(...clipboard.keyframes.map((kf) => kf.time));
    return clipboard.keyframes.map((kf) => ({
      ...kf,
      id: this.generateKeyframeId(),
      property: targetProperty,
      time: kf.time - minTime + timeOffset
      // Normalize to start at timeOffset
    }));
  }
  getClipboard() {
    return this.clipboard;
  }
  clearClipboard() {
    this.clipboard = null;
  }
  // Motion Path Visualization
  getMotionPath(clipId, keyframes, sampleCount = 100) {
    const xKeyframes = this.getKeyframesForProperty(keyframes, "position.x");
    const yKeyframes = this.getKeyframesForProperty(keyframes, "position.y");
    if (xKeyframes.length === 0 && yKeyframes.length === 0) {
      return { clipId, points: [], visible: false };
    }
    const allTimes = [...xKeyframes, ...yKeyframes].map((kf) => kf.time);
    const minTime = Math.min(...allTimes);
    const maxTime = Math.max(...allTimes);
    const duration = maxTime - minTime;
    const points = [];
    for (let i = 0; i <= sampleCount; i++) {
      const t = minTime + duration * i / sampleCount;
      const route = samplePositionPath(keyframes, t, (u, key) => this.applyEasing(u, key));
      if (route) {
        points.push({ time: t, x: route.x, y: route.y });
        continue;
      }
      const xResult = this.getValueAtTime(xKeyframes, t);
      const yResult = this.getValueAtTime(yKeyframes, t);
      points.push({
        time: t,
        x: typeof xResult.value === "number" ? xResult.value : 0,
        y: typeof yResult.value === "number" ? yResult.value : 0
      });
    }
    const path = { clipId, points, visible: true };
    this.motionPaths.set(clipId, path);
    return path;
  }
  setMotionPathVisible(clipId, visible) {
    const path = this.motionPaths.get(clipId);
    if (path) {
      path.visible = visible;
    }
  }
  generateKeyframeId() {
    return `kf-${Date.now()}-${Math.random().toString(36).slice(2, 11)}`;
  }
  mapEasingPresetToType(preset) {
    switch (preset) {
      case "bounce":
      case "elastic":
      case "spring":
        return "bezier";
      // These use custom bezier curves
      default:
        return preset;
    }
  }
  getDefaultBezierHandles(preset) {
    switch (preset) {
      case "ease-in":
        return { in: { x: 0.42, y: 0 }, out: { x: 1, y: 1 } };
      case "ease-out":
        return { in: { x: 0, y: 0 }, out: { x: 0.58, y: 1 } };
      case "ease-in-out":
        return { in: { x: 0.42, y: 0 }, out: { x: 0.58, y: 1 } };
      case "bounce":
        return { in: { x: 0.34, y: 1.56 }, out: { x: 0.64, y: 1 } };
      case "elastic":
        return { in: { x: 0.68, y: -0.55 }, out: { x: 0.27, y: 1.55 } };
      case "spring":
        return { in: { x: 0.5, y: 1.5 }, out: { x: 0.5, y: 1 } };
      default:
        return void 0;
    }
  }
  interpolateValue(valueA, valueB, progress) {
    if (typeof valueA === "number" && typeof valueB === "number") {
      return valueA + (valueB - valueA) * progress;
    }
    if (typeof valueA === "object" && typeof valueB === "object" && valueA !== null && valueB !== null) {
      const result = {};
      const objA = valueA;
      const objB = valueB;
      for (const key of Object.keys(objA)) {
        if (key in objB) {
          result[key] = this.interpolateValue(objA[key], objB[key], progress);
        } else {
          result[key] = objA[key];
        }
      }
      return result;
    }
    return progress < 0.5 ? valueA : valueB;
  }
};
var keyframeEngine = new KeyframeEngine();

// sources/OpenReel/packages/core/src/video/ultra-key.ts
var KB = 0.564;
var KR = 0.713;
var CORE_MAX = 0.7;
var BAND_MAX = 0.45;
var Y_FLOOR = 0.15;
var LUMA_RESTORE = 0.35;
var clamp2 = (v, lo, hi) => v < lo ? lo : v > hi ? hi : v;
function ultraKeyKernelCount(radius, max) {
  return Math.min(max, Math.max(6, Math.ceil(radius * 2) + 4));
}
var OUTPUT_INDEX = { composite: 0, alpha: 1, color: 2, source: 3 };
function prepareUltraKey(p, height) {
  const kr = clamp2(p.keyR, 0, 255) / 255;
  const kg = clamp2(p.keyG, 0, 255) / 255;
  const kb = clamp2(p.keyB, 0, 255) / 255;
  const ky = 0.299 * kr + 0.587 * kg + 0.114 * kb;
  const rawCb = (kb - ky) * KB;
  const rawCr = (kr - ky) * KR;
  const kMag = Math.hypot(rawCb, rawCr);
  const ks = Math.max(ky, Y_FLOOR);
  const kCb = rawCb / ks;
  const kCr = rawCr / ks;
  const core = clamp2(p.tolerance, 0, 100) / 100 * CORE_MAX;
  const band = clamp2(p.transparency, 0, 100) / 100 * BAND_MAX;
  const scale2 = Math.max(1, height) / 1080;
  const chokeRadius = clamp2(p.choke, 0, 100) / 100 * 10 * scale2;
  const softenRadius = clamp2(p.soften, 0, 100) / 100 * 10 * scale2;
  const range = clamp2(p.range, 0, 100);
  const halfAngle = range / 100 * (Math.PI / 2);
  const spill = clamp2(p.spill, 0, 100) / 100;
  const desaturate = clamp2(p.desaturate, 0, 100) / 100;
  const hueRad = clamp2(p.hue, -180, 180) * Math.PI / 180;
  const satGain = clamp2(p.saturation, 0, 200) / 100;
  const lumGain = clamp2(p.luminance, 0, 200) / 100;
  const luma = clamp2(p.luma, 0, 100) / 100;
  const spillActive = kMag > 1e-4 && range > 0 && (spill > 0 || desaturate > 0);
  const colorActive = spillActive || satGain !== 1 || hueRad !== 0 || lumGain !== 1;
  return {
    kCb,
    kCr,
    kLuma: ks,
    core,
    band,
    hasKey: core > 0 || band > 0,
    highlight: clamp2(p.highlight, 0, 100) / 100,
    shadow: clamp2(p.shadow, 0, 100) / 100,
    pedestal: Math.min(clamp2(p.pedestal, 0, 100) / 100, 0.999),
    chokeRadius,
    chokeCount: ultraKeyKernelCount(chokeRadius, 12),
    softenRadius,
    softenCount: ultraKeyKernelCount(softenRadius, 16),
    contrastGain: 1 + clamp2(p.contrast, 0, 100) / 100 * 7,
    midPoint: clamp2(p.midPoint, 0, 100) / 100,
    uCb: kMag > 1e-4 ? rawCb / kMag : 0,
    uCr: kMag > 1e-4 ? rawCr / kMag : 0,
    spill,
    desaturate,
    cosIn: Math.cos(halfAngle * 0.5),
    cosOut: Math.cos(halfAngle),
    rangeOn: spillActive,
    luma,
    satGain,
    hueCos: Math.cos(hueRad),
    hueSin: Math.sin(hueRad),
    lumGain,
    colorActive,
    output: OUTPUT_INDEX[String(p.output)] ?? 0
  };
}
function ultraKeyGpuUniforms(p) {
  const u = prepareUltraKey(p, 1080);
  return {
    kCb: u.kCb,
    kCr: u.kCr,
    kLuma: u.kLuma,
    core: u.core,
    band: u.band,
    hasKey: u.hasKey ? 1 : 0,
    highlight: u.highlight,
    shadow: u.shadow,
    pedestal: u.pedestal,
    // Radii at 1080p; the shader scales them by its own frame height.
    chokeRadius: u.hasKey ? u.chokeRadius : 0,
    softenRadius: u.hasKey ? u.softenRadius : 0,
    contrastGain: u.contrastGain,
    midPoint: u.midPoint,
    uCb: u.uCb,
    uCr: u.uCr,
    spill: u.spill,
    desaturate: u.desaturate,
    cosIn: u.cosIn,
    cosOut: u.cosOut,
    rangeOn: u.rangeOn ? 1 : 0,
    lumaRestore: u.luma * LUMA_RESTORE,
    satGain: u.satGain,
    hueCos: u.hueCos,
    hueSin: u.hueSin,
    lumGain: u.lumGain,
    colorActive: u.colorActive ? 1 : 0,
    output: u.output
  };
}
var ULTRA_KEY_UNIFORM_NAMES = Object.keys(
  ultraKeyGpuUniforms(
    {
      keyR: 0,
      keyG: 255,
      keyB: 0,
      transparency: 0,
      highlight: 0,
      shadow: 0,
      tolerance: 0,
      pedestal: 0,
      choke: 0,
      soften: 0,
      contrast: 0,
      midPoint: 50,
      desaturate: 0,
      range: 0,
      spill: 0,
      luma: 0,
      saturation: 100,
      hue: 0,
      luminance: 100,
      output: "composite"
    }
  )
);

// sources/OpenReel/packages/core/src/video/pro-effects-extra.ts
var EXTRA_PRO_EFFECT_TYPES = [
  "camera-blur",
  "channel-blur",
  "tilt-shift",
  "luma-key",
  "color-key",
  "ultra-key",
  "alpha-adjust",
  "leave-color",
  "change-to-color",
  "solarize",
  "levels",
  "channel-mixer",
  "tint-map",
  "spherize",
  "twirl",
  "ripple",
  "turbulent-displace",
  "offset",
  "corner-pin",
  "polar-coordinates",
  "replicate",
  "color-emboss",
  "noise",
  "bevel-alpha",
  "four-color-gradient",
  "lens-flare",
  "strobe-light",
  "grid"
];
var EXTRA_SET = new Set(EXTRA_PRO_EFFECT_TYPES);
var EXTRA_EFFECTS_WRITING_ALPHA = [
  "luma-key",
  "color-key",
  "ultra-key",
  "alpha-adjust",
  "corner-pin"
];
var EXTRA_TIME_DRIVEN = [
  "ripple",
  "noise",
  "strobe-light"
];
var num = (key, label, min, max, step, def, neutral, unit, keyframable = true) => ({
  key,
  label,
  kind: "number",
  min,
  max,
  step,
  unit,
  default: def,
  neutral,
  keyframable
});
var toggle = (key, label, def, neutral) => ({ key, label, kind: "toggle", default: def, neutral });
var select = (key, label, def, neutral, options) => ({
  key,
  label,
  kind: "select",
  default: def,
  neutral,
  options: options.map(([value, text]) => ({ value, label: text }))
});
var rgb = (prefix, label, def, neutral = def) => ["r", "g", "b"].map(
  (ch, i) => num(
    `${prefix}${ch.toUpperCase()}`,
    `${label} ${ch.toUpperCase()}`,
    0,
    255,
    1,
    def[i],
    neutral[i]
  )
);
var timeParam = num("time", "Time offset", 0, 3600, 0.1, 0, 0, "s", false);
var seedParam = () => num("seed", "Seed", 0, 9999, 1, 1, 1, void 0, false);
var spec = (type, label, description, category, params) => ({ type, label, description, category, params });
var PIN_NEUTRAL = [0, 0, 100, 0, 100, 100, 0, 100];
var PIN_DEFAULT = [10, 8, 92, 0, 100, 100, 0, 92];
var PIN_NAMES = ["Top left", "Top right", "Bottom right", "Bottom left"];
var pinParams = () => PIN_NAMES.flatMap((name, i) => [
  num(`x${i}`, `${name} X`, -100, 200, 0.5, PIN_DEFAULT[i * 2], PIN_NEUTRAL[i * 2], "%"),
  num(`y${i}`, `${name} Y`, -100, 200, 0.5, PIN_DEFAULT[i * 2 + 1], PIN_NEUTRAL[i * 2 + 1], "%")
]);
var mixerParams = () => {
  const rows = [
    ["r", "Red", [50, 0, 50], [100, 0, 0]],
    ["g", "Green", [0, 100, 0], [0, 100, 0]],
    ["b", "Blue", [50, 0, 50], [0, 0, 100]]
  ];
  return rows.flatMap(
    ([row, name, def, neutral]) => ["r", "g", "b"].map(
      (src, i) => num(`${row}${src}`, `${name} from ${src.toUpperCase()}`, -200, 200, 1, def[i], neutral[i], "%")
    )
  );
};
var EXTRA_PRO_EFFECT_SPECS = {
  "camera-blur": spec(
    "camera-blur",
    "Camera Blur",
    "Lens-style disc blur with a round bokeh kernel",
    "Blur",
    [num("radius", "Radius", 0, 60, 0.5, 12, 0, "px")]
  ),
  "channel-blur": spec(
    "channel-blur",
    "Channel Blur",
    "Blur the red, green, blue and alpha channels independently",
    "Blur",
    [
      num("red", "Red", 0, 60, 0.5, 10, 0, "px"),
      num("green", "Green", 0, 60, 0.5, 0, 0, "px"),
      num("blue", "Blue", 0, 60, 0.5, 0, 0, "px"),
      num("alpha", "Alpha", 0, 60, 0.5, 0, 0, "px")
    ]
  ),
  "tilt-shift": spec(
    "tilt-shift",
    "Tilt-Shift Blur",
    "Miniature-style blur that grows away from a sharp focus band",
    "Blur",
    [
      num("blur", "Blur", 0, 40, 0.5, 14, 0, "px"),
      num("angle", "Angle", 0, 360, 1, 0, 0, "\xB0"),
      num("center", "Focus position", 0, 100, 1, 50, 50, "%"),
      num("focus", "Focus band", 0, 100, 1, 20, 20, "%"),
      num("falloff", "Falloff", 1, 100, 1, 30, 30, "%")
    ]
  ),
  "luma-key": spec(
    "luma-key",
    "Luma Key",
    "Key out the darkest or brightest parts of the picture",
    "Keying",
    [
      select("mode", "Key out", "darker", "none", [
        ["none", "Off"],
        ["darker", "Darker"],
        ["brighter", "Brighter"]
      ]),
      num("threshold", "Threshold", 0, 100, 1, 20, 0, "%"),
      num("softness", "Softness", 0, 100, 1, 10, 0, "%")
    ]
  ),
  "color-key": spec(
    "color-key",
    "Color Key",
    "Make a chosen colour transparent with tolerance and soft edges",
    "Keying",
    [
      ...rgb("key", "Key", [0, 255, 0]),
      num("tolerance", "Tolerance", 0, 100, 1, 40, 0, "%"),
      num("softness", "Edge softness", 0, 100, 1, 10, 0, "%"),
      toggle("invert", "Keep key colour", false, false)
    ]
  ),
  "ultra-key": spec(
    "ultra-key",
    "Ultra Key",
    "Premiere-style chroma keyer: matte, cleanup, spill suppression and colour correction",
    "Keying",
    [
      ...rgb("key", "Key", [0, 255, 0]),
      num("transparency", "Transparency", 0, 100, 1, 45, 0, "%"),
      num("highlight", "Highlight", 0, 100, 1, 10, 0, "%"),
      num("shadow", "Shadow", 0, 100, 1, 50, 0, "%"),
      num("tolerance", "Tolerance", 0, 100, 1, 50, 0, "%"),
      num("pedestal", "Pedestal", 0, 100, 1, 0, 0, "%"),
      num("choke", "Choke", 0, 100, 1, 0, 0),
      num("soften", "Soften", 0, 100, 1, 0, 0),
      num("contrast", "Contrast", 0, 100, 1, 0, 0),
      num("midPoint", "Mid point", 0, 100, 1, 50, 50, "%"),
      num("desaturate", "Desaturate", 0, 100, 1, 15, 0, "%"),
      num("range", "Range", 0, 100, 1, 50, 0, "%"),
      num("spill", "Spill", 0, 100, 1, 50, 0, "%"),
      num("luma", "Luma", 0, 100, 1, 50, 0, "%"),
      num("saturation", "Saturation", 0, 200, 1, 100, 100, "%"),
      num("hue", "Hue", -180, 180, 1, 0, 0, "\xB0"),
      num("luminance", "Luminance", 0, 200, 1, 100, 100, "%"),
      select("output", "Output", "composite", "composite", [
        ["composite", "Composite"],
        ["alpha", "Alpha channel"],
        ["color", "Color channel"],
        ["source", "Source (key picker)"]
      ])
    ]
  ),
  "alpha-adjust": spec(
    "alpha-adjust",
    "Alpha Adjust",
    "Opacity, ignore alpha, invert alpha or show the matte",
    "Keying",
    [
      num("opacity", "Opacity", 0, 100, 1, 60, 100, "%"),
      toggle("ignore", "Ignore alpha", false, false),
      toggle("invert", "Invert alpha", false, false),
      toggle("matte", "Matte only", false, false)
    ]
  ),
  "leave-color": spec(
    "leave-color",
    "Leave Color",
    "Desaturate everything except a chosen colour",
    "Color",
    [
      ...rgb("key", "Colour", [255, 0, 0]),
      num("amount", "Amount to decolour", 0, 100, 1, 100, 0, "%"),
      num("tolerance", "Tolerance", 0, 100, 1, 30, 30, "%"),
      num("softness", "Softness", 0, 100, 1, 20, 20, "%")
    ]
  ),
  "change-to-color": spec(
    "change-to-color",
    "Change to Color",
    "Shift one colour range to another while keeping its detail",
    "Color",
    [
      ...rgb("from", "From", [0, 200, 0], [0, 200, 0]),
      ...rgb("to", "To", [255, 0, 160], [0, 200, 0]),
      num("tolerance", "Tolerance", 0, 100, 1, 45, 0, "%"),
      num("softness", "Softness", 0, 100, 1, 25, 0, "%")
    ]
  ),
  solarize: spec(
    "solarize",
    "Solarize",
    "Invert every channel value above a threshold",
    "Color",
    [num("threshold", "Threshold", 0, 100, 1, 50, 100, "%")]
  ),
  levels: spec(
    "levels",
    "Levels",
    "Input black and white points, gamma and output range",
    "Color",
    [
      num("inBlack", "Input black", 0, 254, 1, 24, 0),
      num("inWhite", "Input white", 1, 255, 1, 225, 255),
      num("gamma", "Gamma", 0.1, 10, 0.01, 1.15, 1),
      num("outBlack", "Output black", 0, 255, 1, 0, 0),
      num("outWhite", "Output white", 0, 255, 1, 255, 255)
    ]
  ),
  "channel-mixer": spec(
    "channel-mixer",
    "Channel Mixer",
    "Rebuild each output channel from the input red, green and blue",
    "Color",
    [...mixerParams(), toggle("mono", "Monochrome", false, false)]
  ),
  "tint-map": spec(
    "tint-map",
    "Tint (Map Black/White)",
    "Map black and white to two colours",
    "Color",
    [
      ...rgb("black", "Black to", [10, 20, 60], [0, 0, 0]),
      ...rgb("white", "White to", [255, 230, 190], [255, 255, 255]),
      num("amount", "Amount", 0, 100, 1, 100, 0, "%")
    ]
  ),
  spherize: spec(
    "spherize",
    "Spherize",
    "Bulge or pinch the picture around a point",
    "Distort",
    [
      num("amount", "Amount", -100, 100, 1, 60, 0),
      num("radius", "Radius", 1, 200, 1, 100, 100, "%"),
      num("centerX", "Center X", 0, 100, 0.5, 50, 50, "%"),
      num("centerY", "Center Y", 0, 100, 0.5, 50, 50, "%")
    ]
  ),
  twirl: spec(
    "twirl",
    "Twirl",
    "Swirl the picture around a point",
    "Distort",
    [
      num("angle", "Angle", -720, 720, 1, 120, 0, "\xB0"),
      num("radius", "Radius", 1, 200, 1, 80, 80, "%"),
      num("centerX", "Center X", 0, 100, 0.5, 50, 50, "%"),
      num("centerY", "Center Y", 0, 100, 0.5, 50, 50, "%")
    ]
  ),
  ripple: spec(
    "ripple",
    "Wave Ripple",
    "Sine wave displacement with adjustable direction, length and speed",
    "Distort",
    [
      num("amplitude", "Amplitude", 0, 200, 0.5, 15, 0, "px"),
      num("wavelength", "Wavelength", 4, 1e3, 1, 80, 80, "px"),
      num("angle", "Wave direction", 0, 360, 1, 0, 0, "\xB0"),
      num("phase", "Phase", 0, 360, 1, 0, 0, "\xB0"),
      num("speed", "Speed", -10, 10, 0.1, 0, 0, " cyc/s"),
      timeParam
    ]
  ),
  "turbulent-displace": spec(
    "turbulent-displace",
    "Turbulent Displace",
    "Organic noise-driven warp that can evolve over time",
    "Distort",
    [
      num("amount", "Amount", 0, 300, 0.5, 40, 0, "px"),
      num("size", "Size", 4, 1e3, 1, 120, 120, "px"),
      num("complexity", "Complexity", 1, 4, 1, 2, 2),
      num("evolution", "Evolution", 0, 1e3, 0.1, 0, 0),
      seedParam()
    ]
  ),
  offset: spec(
    "offset",
    "Offset",
    "Shift the picture; wrap around, repeat the edge or leave a gap",
    "Distort",
    [
      num("shiftX", "Shift X", -100, 100, 0.5, 20, 0, "%"),
      num("shiftY", "Shift Y", -100, 100, 0.5, 0, 0, "%"),
      select("edge", "Edges", "wrap", "wrap", [
        ["wrap", "Wrap around"],
        ["clamp", "Repeat edge"],
        ["transparent", "Transparent"]
      ])
    ]
  ),
  "corner-pin": spec(
    "corner-pin",
    "Corner Pin",
    "Pull the four corners for perspective and keystone corrections",
    "Distort",
    pinParams()
  ),
  "polar-coordinates": spec(
    "polar-coordinates",
    "Polar Coordinates",
    "Convert between rectangular and polar space",
    "Distort",
    [
      select("mode", "Conversion", "rect-to-polar", "rect-to-polar", [
        ["rect-to-polar", "Rect to polar"],
        ["polar-to-rect", "Polar to rect"]
      ]),
      num("amount", "Interpolation", 0, 100, 1, 100, 0, "%")
    ]
  ),
  replicate: spec(
    "replicate",
    "Replicate",
    "Tile the picture into a grid of copies",
    "Distort",
    [num("count", "Tiles per side", 1, 16, 1, 2, 1)]
  ),
  "color-emboss": spec(
    "color-emboss",
    "Color Emboss",
    "Relief that keeps the original colours",
    "Stylize",
    [
      num("amount", "Blend", 0, 100, 1, 100, 0, "%"),
      num("angle", "Light angle", 0, 360, 1, 135, 135, "\xB0"),
      num("relief", "Relief", 0, 10, 0.1, 1, 1)
    ]
  ),
  noise: spec(
    "noise",
    "Noise",
    "Add animated mono or colour noise",
    "Stylize",
    [
      num("amount", "Amount", 0, 100, 1, 25, 0, "%"),
      num("size", "Grain size", 1, 32, 1, 1, 1, "px"),
      toggle("mono", "Monochrome", false, false),
      timeParam,
      seedParam()
    ]
  ),
  "bevel-alpha": spec(
    "bevel-alpha",
    "Bevel Alpha",
    "Light and shade the edges of the alpha channel for a raised look",
    "Stylize",
    [
      num("thickness", "Edge thickness", 1, 50, 1, 12, 12, "px"),
      num("angle", "Light angle", 0, 360, 1, 135, 135, "\xB0"),
      num("intensity", "Intensity", 0, 100, 1, 70, 0, "%")
    ]
  ),
  "four-color-gradient": spec(
    "four-color-gradient",
    "4-Color Gradient",
    "Blend a four-corner colour gradient over the picture",
    "Generate",
    [
      ...rgb("c1", "Top left", [255, 60, 90]),
      ...rgb("c2", "Top right", [255, 200, 40]),
      ...rgb("c3", "Bottom left", [40, 120, 255]),
      ...rgb("c4", "Bottom right", [120, 40, 200]),
      num("opacity", "Opacity", 0, 100, 1, 50, 0, "%"),
      select("blend", "Blend", "normal", "normal", [
        ["normal", "Normal"],
        ["multiply", "Multiply"],
        ["screen", "Screen"],
        ["add", "Add"]
      ])
    ]
  ),
  "lens-flare": spec(
    "lens-flare",
    "Lens Flare",
    "Bright light source with halo, ring and ghost reflections",
    "Generate",
    [
      num("centerX", "Light X", 0, 100, 0.5, 70, 70, "%"),
      num("centerY", "Light Y", 0, 100, 0.5, 30, 30, "%"),
      num("brightness", "Brightness", 0, 200, 1, 100, 0, "%"),
      num("size", "Size", 1, 200, 1, 100, 100, "%")
    ]
  ),
  "strobe-light": spec(
    "strobe-light",
    "Strobe Light",
    "Periodic colour flash",
    "Generate",
    [
      ...rgb("flash", "Flash", [255, 255, 255]),
      num("opacity", "Opacity", 0, 100, 1, 80, 0, "%"),
      num("period", "Period", 0.05, 10, 0.05, 0.5, 0.5, "s"),
      num("duration", "Flash length", 0, 10, 0.01, 0.1, 0.1, "s"),
      num("phase", "Phase", -10, 10, 0.01, 0.05, 0.05, "s"),
      select("blend", "Blend", "normal", "normal", [
        ["normal", "Normal"],
        ["add", "Add"]
      ]),
      timeParam
    ]
  ),
  grid: spec(
    "grid",
    "Grid",
    "Overlay a line grid for alignment or a graphic look",
    "Generate",
    [
      num("size", "Cell size", 4, 500, 1, 64, 64, "px"),
      num("border", "Line width", 1, 50, 1, 2, 2, "px"),
      ...rgb("line", "Line", [255, 255, 255]),
      num("opacity", "Opacity", 0, 100, 1, 60, 0, "%")
    ]
  )
};

// sources/OpenReel/packages/core/src/video/creative-effects.ts
var CREATIVE_PRO_EFFECT_TYPES = ["lumetri-creative", "lens-correction"];
var CREATIVE_SET = new Set(CREATIVE_PRO_EFFECT_TYPES);
var CREATIVE_EFFECTS_WRITING_ALPHA = ["lens-correction"];
var num2 = (key, label, min, max, step, def, neutral, unit, wrap) => ({
  key,
  label,
  kind: "number",
  min,
  max,
  step,
  unit,
  default: def,
  neutral,
  keyframable: true,
  ...wrap ? { wrap } : {}
});
var LENS_PROFILES = [
  { id: "gopro-wide", label: "GoPro Hero (Wide)", k1: -0.28, k2: 0.06, p1: 0, p2: 0, basis: "typical Wide FOV barrel" },
  { id: "gopro-superview", label: "GoPro Hero (SuperView)", k1: -0.34, k2: 0.08, p1: 0, p2: 0, basis: "typical SuperView barrel (stretched wide)" },
  { id: "dji-action", label: "DJI Osmo Action (Wide)", k1: -0.2, k2: 0.04, p1: 0, p2: 0, basis: "typical action camera wide mode" },
  { id: "dji-drone-wide", label: "DJI Mavic / Mini (24 mm)", k1: -0.09, k2: 0.02, p1: 0, p2: 0, basis: "typical drone 24 mm equivalent" },
  { id: "dji-drone-ultrawide", label: "DJI Air / Avata (Ultra-wide)", k1: -0.18, k2: 0.04, p1: 0, p2: 0, basis: "typical drone ultra-wide mode" },
  { id: "iphone-wide", label: "iPhone Wide (26 mm)", k1: -0.02, k2: 0, p1: 0, p2: 0, basis: "main phone camera, slight residual barrel" },
  { id: "iphone-ultrawide", label: "iPhone Ultra Wide (13 mm)", k1: -0.1, k2: 0.02, p1: 0, p2: 0, basis: "typical phone ultra-wide barrel" }
];
var PROFILE_BY_ID = new Map(LENS_PROFILES.map((p) => [p.id, p]));
var lensProfileSelect = {
  key: "profile",
  label: "Profile",
  kind: "select",
  default: "manual",
  neutral: "manual",
  options: [
    { value: "manual", label: "Manual" },
    ...LENS_PROFILES.map((p) => ({ value: p.id, label: p.label }))
  ]
};
var CREATIVE_PRO_EFFECT_SPECS = {
  "lumetri-creative": {
    type: "lumetri-creative",
    label: "Lumetri Creative",
    description: "Faded Film, skin-protecting Vibrance, Sharpen, and Shadow / Highlight Tint with Tint Balance",
    category: "Color",
    params: [
      num2("fadedFilm", "Faded Film", 0, 100, 1, 25, 0, "%"),
      num2("sharpen", "Sharpen", 0, 100, 1, 0, 0, "%"),
      num2("vibrance", "Vibrance", -100, 100, 1, 30, 0, "%"),
      num2("shadowTintHue", "Shadow Tint hue", 0, 360, 1, 210, 210, "deg", 360),
      num2("shadowTintAmount", "Shadow Tint amount", 0, 100, 1, 0, 0, "%"),
      num2("highlightTintHue", "Highlight Tint hue", 0, 360, 1, 40, 40, "deg", 360),
      num2("highlightTintAmount", "Highlight Tint amount", 0, 100, 1, 0, 0, "%"),
      num2("tintBalance", "Tint Balance", -100, 100, 1, 0, 0, "%")
    ]
  },
  "lens-correction": {
    type: "lens-correction",
    label: "Lens Correction",
    description: "Remove lens distortion (camera profiles or manual), chromatic aberration and vignetting",
    category: "Repair",
    params: [
      lensProfileSelect,
      num2("strength", "Profile strength", 0, 150, 1, 100, 100, "%"),
      num2("distortion", "Distortion (manual)", -100, 100, 1, 25, 0, "%"),
      num2("curvature", "Curvature (manual)", -100, 100, 1, 0, 0, "%"),
      num2("tangentialX", "Tangential X (manual)", -100, 100, 1, 0, 0, "%"),
      num2("tangentialY", "Tangential Y (manual)", -100, 100, 1, 0, 0, "%"),
      num2("scale", "Scale", 50, 150, 1, 100, 100, "%"),
      num2("caRed", "Red/Cyan fringe", -100, 100, 1, 0, 0, "%"),
      num2("caBlue", "Blue/Yellow fringe", -100, 100, 1, 0, 0, "%"),
      num2("vignette", "Vignette compensation", -100, 100, 1, 0, 0, "%")
    ]
  }
};
var CREATIVE_PRESETS = [
  { id: "creative-faded-film", type: "lumetri-creative", label: "Faded Film", description: "Lifted blacks and a soft, muted look", params: { fadedFilm: 45, vibrance: -10, sharpen: 0, shadowTintAmount: 0, highlightTintAmount: 0 } },
  { id: "creative-vibrance-boost", type: "lumetri-creative", label: "Vibrance Boost", description: "Richer colour that leaves skin tones alone", params: { fadedFilm: 0, vibrance: 60, sharpen: 0, shadowTintAmount: 0, highlightTintAmount: 0 } },
  { id: "creative-teal-orange", type: "lumetri-creative", label: "Teal and Orange Tint", description: "Teal shadows, warm highlights", params: { fadedFilm: 10, vibrance: 15, sharpen: 0, shadowTintHue: 190, shadowTintAmount: 45, highlightTintHue: 35, highlightTintAmount: 40, tintBalance: 0 } },
  { id: "creative-crisp", type: "lumetri-creative", label: "Crisp Sharpen", description: "Subtle detail sharpening", params: { fadedFilm: 0, vibrance: 0, sharpen: 35, shadowTintAmount: 0, highlightTintAmount: 0 } },
  ...LENS_PROFILES.map((profile) => ({
    id: `lens-${profile.id}`,
    type: "lens-correction",
    label: `Lens: ${profile.label}`,
    description: `Corrects the ${profile.basis}`,
    params: { profile: profile.id, strength: 100 }
  })),
  { id: "lens-manual-barrel", type: "lens-correction", label: "Lens: Manual Barrel Fix", description: "Manual distortion, curvature and tangential sliders", params: { profile: "manual", distortion: 25 } },
  { id: "lens-fringe-vignette", type: "lens-correction", label: "Lens: Fringe and Vignette", description: "Chromatic aberration and edge falloff only", params: { profile: "manual", distortion: 0, caRed: 30, caBlue: -30, vignette: 30 } }
];

// sources/OpenReel/packages/core/src/video/repair-effects.ts
var REPAIR_PRO_EFFECT_TYPES = ["dehaze", "deflicker", "deband"];
var REPAIR_SET = new Set(REPAIR_PRO_EFFECT_TYPES);
var REPAIR_EFFECTS_WRITING_ALPHA = [];
var num3 = (key, label, min, max, step, def, neutral, unit) => ({
  key,
  label,
  kind: "number",
  min,
  max,
  step,
  unit,
  default: def,
  neutral,
  keyframable: true
});
var REPAIR_PRO_EFFECT_SPECS = {
  dehaze: {
    type: "dehaze",
    label: "Dehaze",
    description: "Remove haze and fog with a dark channel prior; protects the sky",
    category: "Repair",
    params: [
      num3("amount", "Amount", -100, 100, 1, 50, 0, "%"),
      num3("radius", "Patch size", 1, 40, 1, 8, 8, "px"),
      num3("skyProtection", "Sky protection", 0, 100, 1, 60, 60, "%")
    ]
  },
  deflicker: {
    type: "deflicker",
    label: "Deflicker",
    description: "Even out brightness and colour flicker over neighbouring frames, without smoothing scene cuts",
    category: "Repair",
    params: [
      num3("window", "Window", 3, 31, 2, 15, 15, "frames"),
      num3("luma", "Luma correction", 0, 100, 1, 100, 0, "%"),
      num3("color", "Colour correction", 0, 100, 1, 40, 0, "%"),
      num3("sensitivity", "Scene cut sensitivity", 0, 100, 1, 50, 50, "%"),
      num3("limit", "Max correction", 0, 100, 1, 40, 40, "%")
    ]
  },
  deband: {
    type: "deband",
    label: "Deband",
    description: "Smooth banding in gradients while keeping edges, then dither",
    category: "Repair",
    params: [
      num3("threshold", "Threshold", 0, 32, 0.5, 6, 0, "lv"),
      num3("radius", "Radius", 1, 64, 1, 16, 16, "px"),
      num3("iterations", "Iterations", 1, 4, 1, 2, 2),
      num3("dither", "Dither", 0, 100, 1, 50, 0, "%")
    ]
  }
};

// sources/OpenReel/packages/core/src/video/pro-effects.ts
init_vr_effect_specs();
init_vr_image_effect_specs();
init_vr_runtime_loader();

// sources/OpenReel/packages/core/src/video/temporal-effects.ts
var TEMPORAL_PRO_EFFECT_TYPES = ["echo", "posterize-time"];
var TEMPORAL_SET = new Set(TEMPORAL_PRO_EFFECT_TYPES);
var TEMPORAL_EFFECTS_WRITING_ALPHA = [
  "echo"
];
var MAX_ECHOES = 32;
var MAX_ECHO_TIME = 2;
var MAX_POSTERIZE_FPS = 120;
var num6 = (key, label, min, max, step, def, neutral, unit) => ({
  key,
  label,
  kind: "number",
  min,
  max,
  step,
  unit,
  default: def,
  neutral,
  keyframable: true
});
var TIME_CATEGORY = "Time";
var TEMPORAL_PRO_EFFECT_SPECS = {
  echo: {
    type: "echo",
    label: "Echo",
    description: "Combine frames from other moments of the clip into trails",
    category: TIME_CATEGORY,
    params: [
      num6("echoTime", "Echo time", -MAX_ECHO_TIME, MAX_ECHO_TIME, 1e-3, 0.033, 0, "s"),
      num6("echoes", "Number of echoes", 0, MAX_ECHOES, 1, 2, 0),
      num6("startIntensity", "Starting intensity", 0, 1, 0.01, 1, 1),
      num6("decay", "Decay", 0, 1, 0.01, 0.5, 0.5),
      {
        key: "operator",
        label: "Echo operator",
        kind: "select",
        default: "add",
        neutral: "add",
        options: [
          { value: "add", label: "Add" },
          { value: "maximum", label: "Maximum" },
          { value: "minimum", label: "Minimum" },
          { value: "screen", label: "Screen" },
          { value: "composite-back", label: "Composite in Back" },
          { value: "composite-front", label: "Composite in Front" }
        ]
      }
    ]
  },
  "posterize-time": {
    type: "posterize-time",
    label: "Posterize Time",
    description: "Hold frames to play the clip at a lower, steady frame rate",
    category: TIME_CATEGORY,
    params: [
      // 0 is "off": the clip keeps its own frame rate, which makes the neutral value an exact no-op.
      num6("frameRate", "Frame rate", 0, MAX_POSTERIZE_FPS, 1, 1, 0, "fps")
    ]
  }
};

// sources/OpenReel/packages/core/src/video/pro-effects.ts
var BASE_PRO_EFFECT_TYPES = [
  "mosaic",
  "posterize",
  "mirror",
  "lens-distortion",
  "directional-blur",
  "find-edges",
  "emboss",
  "exposure",
  "threshold",
  "halftone",
  "vhs-glitch",
  "unsharp-mask",
  "gaussian-blur",
  "crop",
  "vibrance",
  "skew",
  "hsl-secondary"
];
var PRO_EFFECT_TYPES = [
  ...BASE_PRO_EFFECT_TYPES,
  ...EXTRA_PRO_EFFECT_TYPES,
  ...REPAIR_PRO_EFFECT_TYPES,
  ...CREATIVE_PRO_EFFECT_TYPES,
  ...TEMPORAL_PRO_EFFECT_TYPES,
  ...VR_PRO_EFFECT_TYPES,
  ...VR_IMAGE_EFFECT_TYPES
];
var PRO_EFFECTS_WRITING_ALPHA = [
  "crop",
  "skew",
  ...EXTRA_EFFECTS_WRITING_ALPHA,
  ...REPAIR_EFFECTS_WRITING_ALPHA,
  ...CREATIVE_EFFECTS_WRITING_ALPHA,
  ...TEMPORAL_EFFECTS_WRITING_ALPHA,
  ...VR_EFFECTS_WRITING_ALPHA
];
var num7 = (key, label, min, max, step, def, neutral, unit, keyframable = true) => ({
  key,
  label,
  kind: "number",
  min,
  max,
  step,
  unit,
  default: def,
  neutral,
  keyframable
});
var toggle3 = (key, label, def, neutral) => ({ key, label, kind: "toggle", default: def, neutral });
var PRO_EFFECT_SPECS = {
  ...EXTRA_PRO_EFFECT_SPECS,
  ...REPAIR_PRO_EFFECT_SPECS,
  ...CREATIVE_PRO_EFFECT_SPECS,
  ...TEMPORAL_PRO_EFFECT_SPECS,
  ...VR_PRO_EFFECT_SPECS,
  ...VR_IMAGE_EFFECT_SPECS,
  mosaic: {
    type: "mosaic",
    label: "Mosaic",
    description: "Pixelate into solid colour blocks",
    category: "Stylize",
    params: [num7("size", "Block size", 1, 200, 1, 12, 1, "px")]
  },
  posterize: {
    type: "posterize",
    label: "Posterize",
    description: "Reduce to a few tonal levels",
    category: "Stylize",
    params: [num7("levels", "Levels", 2, 256, 1, 6, 256)]
  },
  mirror: {
    type: "mirror",
    label: "Mirror",
    description: "Reflect horizontally, vertically or in quads",
    category: "Creative",
    params: [
      {
        key: "mode",
        label: "Mode",
        kind: "select",
        default: "horizontal",
        neutral: "none",
        options: [
          { value: "none", label: "Off" },
          { value: "horizontal", label: "Horizontal" },
          { value: "vertical", label: "Vertical" },
          { value: "quad", label: "Quad" }
        ]
      },
      num7("center", "Center", 0, 100, 1, 50, 50, "%")
    ]
  },
  "lens-distortion": {
    type: "lens-distortion",
    label: "Lens Distortion",
    description: "Barrel or pincushion warp with zoom compensation",
    category: "Creative",
    params: [
      num7("amount", "Curvature", -100, 100, 1, 40, 0),
      num7("zoom", "Zoom", 10, 400, 1, 100, 100, "%"),
      toggle3("compensate", "Fill frame", true, true)
    ]
  },
  "directional-blur": {
    type: "directional-blur",
    label: "Directional Blur",
    description: "Blur along an angle and length",
    category: "Blur",
    params: [
      num7("angle", "Angle", 0, 360, 1, 0, 0, "\xB0"),
      num7("length", "Length", 0, 200, 1, 20, 0, "px")
    ]
  },
  "find-edges": {
    type: "find-edges",
    label: "Find Edges",
    description: "Sketch-style edge detection",
    category: "Stylize",
    params: [
      num7("amount", "Blend", 0, 100, 1, 100, 0, "%"),
      toggle3("invert", "Invert", false, false)
    ]
  },
  emboss: {
    type: "emboss",
    label: "Emboss",
    description: "Raised relief lit from an angle",
    category: "Stylize",
    params: [
      num7("amount", "Blend", 0, 100, 1, 100, 0, "%"),
      num7("angle", "Light angle", 0, 360, 1, 135, 135, "\xB0"),
      num7("relief", "Relief", 0, 10, 0.1, 1, 1)
    ]
  },
  exposure: {
    type: "exposure",
    label: "Exposure",
    description: "Exposure in stops (linear light), offset and gamma",
    category: "Color",
    params: [
      num7("exposure", "Exposure", -5, 5, 0.05, 0.5, 0, " EV"),
      num7("offset", "Offset", -0.5, 0.5, 0.01, 0, 0),
      num7("gamma", "Gamma", 0.2, 3, 0.01, 1, 1)
    ]
  },
  threshold: {
    type: "threshold",
    label: "Threshold",
    description: "Pure black and white at a luma level",
    category: "Stylize",
    params: [
      num7("level", "Level", 0, 255, 1, 128, 128),
      num7("mix", "Blend", 0, 100, 1, 100, 0, "%")
    ]
  },
  halftone: {
    type: "halftone",
    label: "Halftone",
    description: "Print-style dot screen",
    category: "Stylize",
    params: [
      num7("dotSize", "Dot size", 2, 100, 1, 8, 8, "px"),
      num7("angle", "Angle", 0, 360, 1, 45, 45, "\xB0"),
      num7("amount", "Blend", 0, 100, 1, 100, 0, "%"),
      toggle3("invert", "Invert", false, false)
    ]
  },
  "vhs-glitch": {
    type: "vhs-glitch",
    label: "VHS / Glitch",
    description: "Scanlines, RGB split, tracking jitter and noise",
    category: "Stylize",
    params: [
      num7("scanlines", "Scanlines", 0, 100, 1, 35, 0, "%"),
      num7("rgbSplit", "RGB split", 0, 100, 1, 4, 0, "px"),
      num7("jitter", "Jitter", 0, 200, 1, 6, 0, "px"),
      num7("noise", "Noise", 0, 100, 1, 10, 0, "%"),
      num7("time", "Time offset", 0, 3600, 0.1, 0, 0, "s", false),
      num7("seed", "Seed", 0, 9999, 1, 1, 1, void 0, false)
    ]
  },
  "unsharp-mask": {
    type: "unsharp-mask",
    label: "Unsharp Mask",
    description: "Amount, radius and threshold sharpening",
    category: "Creative",
    params: [
      num7("amount", "Amount", 0, 500, 1, 100, 0, "%"),
      num7("radius", "Radius", 0.1, 50, 0.1, 2, 2, "px"),
      num7("threshold", "Threshold", 0, 255, 1, 0, 0)
    ]
  },
  "gaussian-blur": {
    type: "gaussian-blur",
    label: "Gaussian Blur (H/V)",
    description: "Gaussian blur with separate horizontal and vertical amounts",
    category: "Blur",
    params: [
      num7("blurX", "Horizontal", 0, 100, 1, 10, 0, "px"),
      num7("blurY", "Vertical", 0, 100, 1, 10, 0, "px")
    ]
  },
  crop: {
    type: "crop",
    label: "Crop (Feather)",
    description: "Trim the frame edges with a feathered, transparent border",
    category: "Creative",
    params: [
      num7("left", "Left", 0, 100, 0.5, 10, 0, "%"),
      num7("top", "Top", 0, 100, 0.5, 10, 0, "%"),
      num7("right", "Right", 0, 100, 0.5, 10, 0, "%"),
      num7("bottom", "Bottom", 0, 100, 0.5, 10, 0, "%"),
      num7("feather", "Edge feather", 0, 100, 1, 12, 0, "px")
    ]
  },
  vibrance: {
    type: "vibrance",
    label: "Vibrance",
    description: "Boost muted colours more than already-saturated ones",
    category: "Color",
    params: [
      num7("vibrance", "Vibrance", -100, 100, 1, 50, 0),
      num7("saturation", "Saturation", -100, 100, 1, 0, 0)
    ]
  },
  skew: {
    type: "skew",
    label: "Skew",
    description: "Shear the frame horizontally and vertically about its centre",
    category: "Creative",
    params: [
      num7("skewX", "Skew X", -60, 60, 1, 20, 0, "\xB0"),
      num7("skewY", "Skew Y", -60, 60, 1, 0, 0, "\xB0")
    ]
  },
  "hsl-secondary": {
    type: "hsl-secondary",
    label: "HSL Secondary",
    description: "Key a colour range with H/S/L qualifiers and correct it only through the matte",
    category: "Color",
    params: [
      num7("hueMin", "Hue min", 0, 360, 1, 0, 0, "\xB0"),
      num7("hueMax", "Hue max", 0, 360, 1, 360, 360, "\xB0"),
      num7("hueSoft", "Hue softness", 0, 180, 1, 10, 10, "\xB0"),
      num7("satMin", "Saturation min", 0, 100, 1, 0, 0, "%"),
      num7("satMax", "Saturation max", 0, 100, 1, 100, 100, "%"),
      num7("satSoft", "Saturation softness", 0, 100, 1, 10, 10, "%"),
      num7("lumMin", "Luma min", 0, 100, 1, 0, 0, "%"),
      num7("lumMax", "Luma max", 0, 100, 1, 100, 100, "%"),
      num7("lumSoft", "Luma softness", 0, 100, 1, 10, 10, "%"),
      num7("denoise", "Denoise", 0, 100, 1, 0, 0, "%"),
      num7("blur", "Blur", 0, 20, 0.5, 0, 0, "px"),
      toggle3("invert", "Invert matte", false, false),
      num7("temperature", "Temperature", -100, 100, 1, 0, 0),
      num7("tint", "Tint", -100, 100, 1, 0, 0),
      num7("contrast", "Contrast", -100, 100, 1, 0, 0),
      num7("sharpen", "Sharpen", 0, 100, 1, 0, 0),
      num7("saturation", "Saturation", -100, 100, 1, -50, 0),
      num7("wheelX", "Wheel X", -1, 1, 0.01, 0, 0),
      num7("wheelY", "Wheel Y", -1, 1, 0.01, 0, 0),
      {
        key: "maskShape",
        label: "Limit to shape",
        kind: "select",
        default: "none",
        neutral: "none",
        options: [
          { value: "none", label: "None" },
          { value: "ellipse", label: "Ellipse" },
          { value: "rectangle", label: "Rectangle" }
        ]
      },
      num7("maskX", "Shape centre X", 0, 100, 0.5, 50, 50, "%"),
      num7("maskY", "Shape centre Y", 0, 100, 0.5, 50, 50, "%"),
      num7("maskW", "Shape width", 0, 100, 0.5, 50, 50, "%"),
      num7("maskH", "Shape height", 0, 100, 0.5, 50, 50, "%"),
      num7("maskFeather", "Shape feather", 0, 200, 1, 0, 0, "px"),
      toggle3("maskInvert", "Invert shape", false, false)
    ]
  }
};
function paramsOf(pick) {
  const out = {};
  for (const type of PRO_EFFECT_TYPES) {
    out[type] = Object.fromEntries(
      PRO_EFFECT_SPECS[type].params.map((p) => [p.key, p[pick]])
    );
  }
  return out;
}
var PRO_EFFECT_DEFAULTS = paramsOf("default");
var PRO_EFFECT_NEUTRAL_PARAMS = paramsOf("neutral");
function proEffectKeyframePropertyId(type, key) {
  return `effect.${type}.${key}`;
}
var PRO_EFFECT_KEYFRAME_PROPERTIES = PRO_EFFECT_TYPES.flatMap(
  (type) => PRO_EFFECT_SPECS[type].params.filter((p) => p.kind === "number" && p.keyframable).map((p) => ({
    id: proEffectKeyframePropertyId(type, p.key),
    ...p.wrap ? { wrap: p.wrap } : {},
    type,
    key: p.key,
    label: `${PRO_EFFECT_SPECS[type].label}: ${p.label}`,
    defaultValue: Number(p.neutral),
    min: p.min ?? 0,
    max: p.max ?? 100,
    step: p.step ?? 1
  }))
);
var KEYFRAME_PROPERTY_BY_ID = new Map(PRO_EFFECT_KEYFRAME_PROPERTIES.map((p) => [p.id, p]));
var TIME_DRIVEN_PRO_EFFECTS = ["vhs-glitch", ...EXTRA_TIME_DRIVEN, ...VR_IMAGE_TIME_DRIVEN];

// sources/OpenReel/packages/core/src/interchange/timecode.ts
var STANDARD_RATES = [
  { fps: 24e3 / 1001, timebase: 24, ntsc: true },
  { fps: 24, timebase: 24, ntsc: false },
  { fps: 25, timebase: 25, ntsc: false },
  { fps: 3e4 / 1001, timebase: 30, ntsc: true },
  { fps: 30, timebase: 30, ntsc: false },
  { fps: 50, timebase: 50, ntsc: false },
  { fps: 6e4 / 1001, timebase: 60, ntsc: true },
  { fps: 60, timebase: 60, ntsc: false }
];

// sources/OpenReel/packages/core/src/video/burn-in.ts
var BURN_IN_POSITIONS = [
  { value: "top-left", label: "Top left" },
  { value: "top-center", label: "Top center" },
  { value: "top-right", label: "Top right" },
  { value: "middle-left", label: "Middle left" },
  { value: "center", label: "Center" },
  { value: "middle-right", label: "Middle right" },
  { value: "bottom-left", label: "Bottom left" },
  { value: "bottom-center", label: "Bottom center" },
  { value: "bottom-right", label: "Bottom right" }
];
var layoutAndStyle = (position, size) => [
  { kind: "select", key: "position", label: "Position", group: "Layout", default: position, options: BURN_IN_POSITIONS },
  { kind: "number", key: "margin", label: "Margin", group: "Layout", min: 0, max: 30, step: 0.5, unit: "%", default: 3 },
  { kind: "number", key: "offsetX", label: "Offset X", group: "Layout", min: -50, max: 50, step: 0.5, unit: "%", default: 0 },
  { kind: "number", key: "offsetY", label: "Offset Y", group: "Layout", min: -50, max: 50, step: 0.5, unit: "%", default: 0 },
  { kind: "number", key: "size", label: "Size", group: "Text", min: 1, max: 30, step: 0.5, unit: "%", default: size },
  { kind: "number", key: "opacity", label: "Opacity", group: "Text", min: 0, max: 100, step: 1, unit: "%", default: 100 },
  { kind: "color", key: "textColor", label: "Text color", group: "Text", default: "#ffffff" },
  { kind: "toggle", key: "box", label: "Background box", group: "Background", default: true },
  { kind: "color", key: "boxColor", label: "Box color", group: "Background", default: "#000000" },
  { kind: "number", key: "boxOpacity", label: "Box opacity", group: "Background", min: 0, max: 100, step: 1, unit: "%", default: 65 },
  { kind: "number", key: "boxPadding", label: "Box padding", group: "Background", min: 0, max: 100, step: 1, unit: "%", default: 35 }
];
var BURN_IN_TIME_BASES = [
  { value: "auto", label: "Auto (source rate)" },
  { value: "23.976", label: "23.976 fps" },
  { value: "24", label: "24 fps" },
  { value: "25", label: "25 fps" },
  { value: "29.97-df", label: "29.97 fps drop-frame" },
  { value: "29.97-ndf", label: "29.97 fps non-drop" },
  { value: "30", label: "30 fps" },
  { value: "50", label: "50 fps" },
  { value: "59.94-df", label: "59.94 fps drop-frame" },
  { value: "59.94-ndf", label: "59.94 fps non-drop" },
  { value: "60", label: "60 fps" }
];
var BURN_IN_SPECS = {
  "burn-in-timecode": {
    type: "burn-in-timecode",
    label: "Timecode",
    description: "Burn in sequence, source or clip timecode (drop-frame aware)",
    params: [
      {
        kind: "select",
        key: "source",
        label: "Timecode source",
        group: "Source",
        default: "sequence",
        options: [
          { value: "sequence", label: "Sequence" },
          { value: "source", label: "Source file" },
          { value: "clip", label: "Clip (from 0)" }
        ]
      },
      { kind: "select", key: "timeBase", label: "Time display", group: "Source", default: "auto", options: BURN_IN_TIME_BASES },
      {
        kind: "select",
        key: "format",
        label: "Format",
        group: "Source",
        default: "timecode",
        options: [
          { value: "timecode", label: "Timecode" },
          { value: "frames", label: "Frames" },
          { value: "feet-16", label: "Feet + frames (16 mm)" },
          { value: "feet-35", label: "Feet + frames (35 mm)" }
        ]
      },
      { kind: "number", key: "offsetFrames", label: "Offset", group: "Source", min: -1e6, max: 1e6, step: 1, unit: " fr", default: 0 },
      {
        kind: "select",
        key: "field",
        label: "Field mark",
        group: "Source",
        default: "off",
        options: [
          { value: "off", label: "Off" },
          { value: "field-2", label: "Second field (. or ,)" }
        ]
      },
      { kind: "text", key: "label", label: "Label", group: "Source", default: "", placeholder: "e.g. CAM A", maxLength: 40 },
      ...layoutAndStyle("bottom-center", 5)
    ]
  },
  "burn-in-name": {
    type: "burn-in-name",
    label: "Clip Name",
    description: "Burn in the clip name, file name or sequence name",
    params: [
      {
        kind: "select",
        key: "nameSource",
        label: "Name source",
        group: "Source",
        default: "clip",
        options: [
          { value: "clip", label: "Clip name" },
          { value: "file", label: "File name" },
          { value: "sequence", label: "Sequence name" }
        ]
      },
      { kind: "toggle", key: "hideExtension", label: "Hide file extension", group: "Source", default: false },
      { kind: "text", key: "prefix", label: "Prefix", group: "Source", default: "", placeholder: "e.g. SCENE 4 - ", maxLength: 60 },
      ...layoutAndStyle("top-left", 4)
    ]
  }
};
var BURN_IN_DEFAULTS = {
  "burn-in-timecode": Object.freeze(Object.fromEntries(BURN_IN_SPECS["burn-in-timecode"].params.map((p) => [p.key, p.default]))),
  "burn-in-name": Object.freeze(Object.fromEntries(BURN_IN_SPECS["burn-in-name"].params.map((p) => [p.key, p.default])))
};

// sources/OpenReel/packages/core/src/video/effect-instance-keyframes.ts
var LEGACY_BINDINGS = new Map([
  ["blur", { effectType: "blur", param: "radius" }],
  ["effect.blur", { effectType: "blur", param: "radius" }],
  ["effect.brightness", { effectType: "brightness", param: "value" }],
  ["effect.contrast", { effectType: "contrast", param: "value" }],
  ["effect.saturation", { effectType: "saturation", param: "value" }],
  ["effect.temperature", { effectType: "temperature", param: "value" }],
  ...PRO_EFFECT_KEYFRAME_PROPERTIES.map(
    (property) => [
      property.id,
      { effectType: property.type, param: property.key }
    ]
  )
]);
var LEGACY_EFFECT_KEYFRAME_PROPERTIES = [...LEGACY_BINDINGS.keys()].filter(
  (property) => property !== "blur"
);
var EFFECT_KEYFRAME_INPUT_ALTERNATIVES = "fx:[a-zA-Z0-9_.:-]{1,200}:[A-Za-z0-9_]{1,64}|" + LEGACY_EFFECT_KEYFRAME_PROPERTIES.map((property) => property.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")).join("|");
var EFFECT_KEYFRAME_INPUT_PATTERN = `^(?:${EFFECT_KEYFRAME_INPUT_ALTERNATIVES})$`;

// sources/OpenReel/packages/core/src/editing/safe-json.ts
function validateEditJSON(value, schema, path = "$", depth = 0) {
  if (depth > 32) throw new Error(`${path}: document is too deeply nested`);
  if (schema.enum && !schema.enum.includes(value)) throw new Error(`${path}: unsupported value`);
  if (schema.type === "number") {
    if (typeof value !== "number" || !Number.isFinite(value)) throw new Error(`${path}: expected a finite number`);
    if (schema.minimum !== void 0 && value < schema.minimum || schema.maximum !== void 0 && value > schema.maximum) throw new Error(`${path}: number is outside the supported range`);
  } else if (schema.type === "string") {
    if (typeof value !== "string" || value.length > (schema.maxLength ?? 1e4)) throw new Error(`${path}: invalid string`);
    if (schema.pattern && !new RegExp(schema.pattern).test(value)) throw new Error(`${path}: unsupported string value`);
  } else if (schema.type === "boolean") {
    if (typeof value !== "boolean") throw new Error(`${path}: expected a boolean`);
  } else if (schema.type === "array") {
    if (!Array.isArray(value) || value.length > (schema.maxItems ?? 2e3)) throw new Error(`${path}: invalid or oversized array`);
    value.forEach((item, i) => validateEditJSON(item, schema.items ?? {}, `${path}[${i}]`, depth + 1));
  } else if (schema.type === "object") {
    if (!value || typeof value !== "object" || Array.isArray(value)) throw new Error(`${path}: expected an object`);
    const obj = value;
    for (const key of schema.required ?? []) if (!(key in obj)) throw new Error(`${path}.${key}: required`);
    for (const [key, item] of Object.entries(obj)) {
      if (["__proto__", "prototype", "constructor"].includes(key)) throw new Error(`${path}: forbidden property`);
      const child = schema.properties?.[key];
      if (child) validateEditJSON(item, child, `${path}.${key}`, depth + 1);
      else if (typeof schema.additionalProperties === "object") validateEditJSON(item, schema.additionalProperties, `${path}.${key}`, depth + 1);
      else if (schema.additionalProperties !== true) throw new Error(`${path}.${key}: unsupported property`);
    }
  }
}
var editString = { type: "string", maxLength: 1e4 };
var editId = { type: "string", pattern: "^[a-zA-Z0-9_.:-]{1,200}$" };
var editNumber = (minimum = -1e5, maximum = 1e5) => ({ type: "number", minimum, maximum });
var editTime = editNumber(0, 86400);
var editBoolean = { type: "boolean" };
var editEnum = (values) => ({ type: "string", enum: values });
var editObject = (properties, required = []) => ({ type: "object", properties, required, additionalProperties: false });
var editArray = (items, maxItems = 2e3) => ({ type: "array", items, maxItems });

// sources/OpenReel/packages/core/src/editing/portable-project.ts
var EDIT_FORMAT = "openreel-edit";
var EDIT_VERSION = 3;
var EDIT_FADE_ORIGIN_VERSION = 4;
var pair = editObject({ x: editNumber(), y: editNumber() }, ["x", "y"]);
var transformSchema = editObject({ position: pair, scale: pair, rotation: editNumber(), anchor: pair, opacity: editNumber(0, 1), fitMode: editEnum(["contain", "cover", "stretch", "none"]), borderRadius: editNumber(0, 1e4), crop: editObject({ x: editNumber(0, 1), y: editNumber(0, 1), width: editNumber(0, 1), height: editNumber(0, 1) }, ["x", "y", "width", "height"]) });
var numericParams = { type: "object", additionalProperties: editNumber(-1e5, 1e5) };
var PORTABLE_VIDEO_EFFECTS = ["brightness", "contrast", "saturation", "hue", "blur", "sharpen", "vignette", "grain", ...PRO_EFFECT_TYPES];
var videoEffects = PORTABLE_VIDEO_EFFECTS;
var proEffectEditSchemas = Object.fromEntries(PRO_EFFECT_TYPES.map((type) => [
  type,
  editObject(Object.fromEntries(PRO_EFFECT_SPECS[type].params.map((param) => [
    param.key,
    param.kind === "number" ? editNumber(param.min, param.max) : param.kind === "toggle" ? editBoolean : editEnum((param.options ?? []).map((option) => option.value))
  ])))
]));
var VIDEO_EDIT_PARAM_SCHEMAS = {
  brightness: editObject({ value: editNumber(-1, 1) }),
  contrast: editObject({ value: editNumber(0, 3) }),
  saturation: editObject({ value: editNumber(0, 3) }),
  hue: editObject({ rotation: editNumber(-360, 360) }),
  blur: editObject({ radius: editNumber(0, 100), type: editEnum(["gaussian", "box", "motion"]), angle: editNumber(0, 360) }),
  sharpen: editObject({ amount: editNumber(0, 5), radius: editNumber(0, 100), threshold: editNumber(0, 255) }),
  vignette: editObject({ amount: editNumber(0, 1), midpoint: editNumber(0, 1), roundness: editNumber(0, 1), feather: editNumber(0, 1) }),
  grain: editObject({ amount: editNumber(0, 1), size: editNumber(0, 10), roughness: editNumber(0, 1), colored: editBoolean }),
  ...proEffectEditSchemas
};
var fullTransformSchema = { ...transformSchema, required: ["position", "scale", "rotation", "anchor", "opacity"] };
var AUDIO_EDIT_PARAM_SCHEMAS = {
  gain: editObject({ value: editNumber(0, 4) }),
  pan: editObject({ value: editNumber(-1, 1) }),
  eq: editObject({ bands: editArray(editObject({ type: editEnum(["lowshelf", "highshelf", "peaking", "lowpass", "highpass", "notch"]), frequency: editNumber(20, 2e4), gain: editNumber(-24, 24), q: editNumber(0.1, 18) }, ["type", "frequency", "gain", "q"]), 32) }),
  compressor: editObject({ threshold: editNumber(-60, 0), ratio: editNumber(1, 20), attack: editNumber(1e-3, 1), release: editNumber(0.01, 3), knee: editNumber(0, 40), makeupGain: editNumber(0, 24) }),
  reverb: editObject({ roomSize: editNumber(0, 1), damping: editNumber(0, 1), wetLevel: editNumber(0, 1), dryLevel: editNumber(0, 1), preDelay: editNumber(0, 100) }),
  delay: editObject({ time: editNumber(0, 2), feedback: editNumber(0, 0.95), wetLevel: editNumber(0, 1), sync: editBoolean }),
  noiseReduction: editObject({ threshold: editNumber(-60, 0), reduction: editNumber(0, 1), attack: editNumber(0, 100), release: editNumber(0, 500), focus: editEnum(["balanced", "speech", "whiteNoise", "music", "heavy", "wind", "hum"]) }),
  deHum: editObject({ frequency: editNumber(20, 400), harmonics: editNumber(1, 12), q: editNumber(2, 200), depth: editNumber(0, 1) }),
  deClick: editObject({ sensitivity: editNumber(0, 1), maxWidth: editNumber(1, 64) }),
  deClip: editObject({ threshold: editNumber(-24, 0), maxRun: editNumber(4, 160) }),
  deEss: editObject({ frequency: editNumber(1e3, 24e3), bandwidthQ: editNumber(0.3, 8), threshold: editNumber(-80, 0), ratio: editNumber(1, 20), attack: editNumber(1e-4, 0.1), release: editNumber(5e-3, 1), listen: editNumber(0, 1) }),
  deReverb: editObject({ amount: editNumber(0, 1), rt60: editNumber(0.1, 5), floor: editNumber(-40, 0) }),
  gate: editObject({ threshold: editNumber(-90, 0), range: editNumber(-90, 0), attack: editNumber(2e-4, 0.5), hold: editNumber(0, 2), release: editNumber(5e-3, 3) }),
  brickwallLimiter: editObject({ ceiling: editNumber(-24, 0), release: editNumber(0.01, 1) }),
  lowPass: editObject({ frequency: editNumber(100, 2e4), slope: editNumber(12, 48) }),
  spectralRepair: editObject({ version: editNumber(1, 3), regions: editArray(editObject({
    id: editId,
    mode: editEnum(["attenuate", "remove", "heal"]),
    shape: editEnum(["rect", "lasso", "brush", "wand", "harmonic"]),
    channel: editEnum(["both", "left", "right"]),
    harmonic: editObject({ harmonics: editNumber(1, 64), maxHz: editNumber(0, 192e3), bandCents: editNumber(0, 400) }),
    wand: editObject({ version: editNumber(1, 1), seed: editObject({ t: editNumber(0, 86400), hz: editNumber(0, 192e3) }, ["t", "hz"]), toleranceDb: editNumber(0, 60), localContrast: editBoolean, sampleRate: editNumber(1e3, 384e3), fftSize: editNumber(64, 65536), hop: editNumber(1, 65536), m0: editNumber(-64, 1e8), k0: editNumber(0, 4e4), frames: editNumber(1, 4e6), bins: editNumber(1, 4e6), runs: editArray(editNumber(0, 4e6), 12e4) }, ["sampleRate", "fftSize", "hop", "m0", "k0", "frames", "bins", "runs"]),
    startTime: editNumber(0, 86400),
    endTime: editNumber(0, 86400),
    lowHz: editNumber(0, 192e3),
    highHz: editNumber(0, 192e3),
    gainDb: editNumber(-120, 0),
    enabled: editBoolean,
    points: editArray(editObject({ t: editNumber(0, 86400), hz: editNumber(0, 192e3) }, ["t", "hz"]), 512),
    brushSeconds: editNumber(1e-3, 5),
    brushOctaves: editNumber(5e-3, 4),
    feather: editNumber(0, 8)
  }, ["mode", "startTime", "endTime", "lowHz", "highHz"]), 256) }),
  enhanceSpeech: editObject({ mix: editNumber(0, 100), balance: editNumber(0, 100) }),
  reduceReverb: editObject({ amount: editNumber(0, 100), sensitivity: editNumber(0, 100) }),
  fadeIn: editObject({ duration: editTime, curve: editEnum(["linear", "exponential", "logarithmic", "s-curve"]) }),
  fadeOut: editObject({ duration: editTime, curve: editEnum(["linear", "exponential", "logarithmic", "s-curve"]) })
};
var audioParamsSchema = editObject(Object.fromEntries(Object.entries(Object.assign({}, ...Object.values(AUDIO_EDIT_PARAM_SCHEMAS).map((schema) => schema.properties))).map(([key, schema]) => [key, schema.type === "number" ? editNumber() : schema])));
var transitionParamsSchema = editObject({ direction: editEnum(["left", "right", "up", "down", "diagonal", "vertical", "horizontal"]), axis: editEnum(["x", "y"]), orientation: editEnum(["vertical", "horizontal"]), clockwise: editBoolean, center: pair, softness: editNumber(0, 1), intensity: editNumber(0, 10), blurIntensity: editNumber(0, 100), holdDuration: editNumber(0, 30), maxPixelSize: editNumber(1, 1e3), count: editNumber(1, 100), slices: editNumber(1, 100), rotations: editNumber(-20, 20), scale: editNumber(0.01, 100), startAngle: editNumber(-360, 360), warmth: editNumber(0, 1), pushOut: editBoolean, curve: editEnum(["linear", "ease", "ease-in", "ease-out", "ease-in-out"]), alignment: editEnum(["start", "center", "end"]), startPct: editNumber(0, 100), endPct: editNumber(0, 100), feather: editNumber(0, 1), borderWidth: editNumber(0, 100), borderColor: { ...editString, maxLength: 32 }, reverse: editBoolean, bands: editNumber(2, 64), gradient: editEnum(["linear", "radial", "diagonal", "checker", "noise", "spiral"]), lumaData: { ...editString, maxLength: LUMA_MAX_ENCODED_LENGTH }, lumaWidth: editNumber(2, 256), lumaHeight: editNumber(2, 256), corner: editEnum(["topLeft", "topRight", "bottomLeft", "bottomRight"]), tiles: editNumber(2, 64), seed: editNumber(0, 999999), shadow: editNumber(0, 1) });
var portableVideoParams = { ...numericParams, properties: { colored: editBoolean, type: editEnum(["gaussian", "box", "motion"]), mode: editEnum(["none", "horizontal", "vertical", "quad"]), compensate: editBoolean, invert: editBoolean } };
var filterPresetSourceSchema = editObject({ presetId: editId, applicationId: editId, index: editNumber(0, 99) }, ["presetId", "applicationId", "index"]);
var effectSchema = editObject({ id: editId, type: editEnum(videoEffects), params: portableVideoParams, enabled: editBoolean, metadata: editObject({ filterPreset: filterPresetSourceSchema }, ["filterPreset"]) }, ["id", "type", "params", "enabled"]);
var essentialTagSchema = editObject({ block: editEnum(["loudness", "repair", "clarity", "ducking"]), key: editString, sig: editString }, ["block", "key", "sig"]);
var audioEffectSchema = editObject({ id: editId, type: editEnum(AUDIO_EFFECT_TYPES), params: audioParamsSchema, enabled: editBoolean, metadata: editObject({ essentialSound: essentialTagSchema }, ["essentialSound"]) }, ["id", "type", "params", "enabled"]);
var keyframeSchema = editObject({ id: editId, time: editTime, property: { type: "string", maxLength: 300, pattern: `^(?:position\\.x|position\\.y|scale\\.x|scale\\.y|rotation|opacity|volume|${EFFECT_KEYFRAME_INPUT_ALTERNATIVES})$` }, value: editNumber(), easing: editEnum(EASING_TYPES) }, ["id", "time", "property", "value", "easing"]);
var textStyleSchema = editObject({ fontFamily: { ...editString, maxLength: 200, pattern: "^[a-zA-Z0-9 ,_-]+$" }, fontSize: editNumber(1, 1e3), fontWeight: { enum: [100, 200, 300, 400, 500, 600, 700, 800, 900, "normal", "bold"] }, fontStyle: editEnum(["normal", "italic"]), color: editString, backgroundColor: editString, strokeColor: editString, strokeWidth: editNumber(0, 100), shadowColor: editString, shadowBlur: editNumber(0, 100), shadowOffsetX: editNumber(), shadowOffsetY: editNumber(), textAlign: editEnum(["left", "center", "right", "justify"]), verticalAlign: editEnum(["top", "middle", "bottom"]), lineHeight: editNumber(0.1, 10), letterSpacing: editNumber(-100, 100), textDecoration: editEnum(["none", "underline", "line-through", "overline"]) });
var laneSchema = editArray(editObject({ time: editTime, value: editNumber(0, 4) }, ["time", "value"]));
var essentialStateSchema = editObject({
  options: editObject({ loudness: editBoolean, repair: editBoolean, clarity: editBoolean, ducking: editBoolean, reduceNoise: editBoolean, reduceRumble: editBoolean, clarityAmount: editNumber(0, 1), duckAmountDb: editNumber(0, 60), duckFadeMs: editNumber(0, 1e4), dialogueTargetLufs: editNumber(-60, 0) }, ["loudness", "repair", "clarity", "ducking", "reduceNoise", "reduceRumble", "clarityAmount", "duckAmountDb", "duckFadeMs", "dialogueTargetLufs"]),
  loudness: editObject({ targetLufs: editNumber(-60, 0), beforeLufs: editNumber(-200, 100), afterLufs: editNumber(-200, 100), clamped: editBoolean, previousVolume: editNumber(0, 4), previousVolumeLane: laneSchema, appliedVolume: editNumber(0, 4), appliedVolumeLane: laneSchema }, ["targetLufs", "clamped", "previousVolume", "appliedVolume"]),
  ducking: editObject({ live: editBoolean, previousVolumeLane: laneSchema, appliedVolumeLane: laneSchema })
}, ["options"]);
var liveDuckingSchema = editObject({ enabled: editBoolean, amountDb: editNumber(1, 40), attackMs: editNumber(10, 3e3), releaseMs: editNumber(10, 3e3), holdMs: editNumber(0, 3e3) }, ["enabled", "amountDb", "attackMs", "releaseMs", "holdMs"]);
var clipLinkMetadataSchema = editObject({ splitSourceClipId: editId, separatedFromClipId: editId, sourceAudioTrackIndex: editNumber(0, 63), essentialSound: essentialStateSchema, liveDucking: liveDuckingSchema });
var clipKeyframeSchema = { ...keyframeSchema, properties: { ...keyframeSchema.properties, time: editNumber(-86400, 86400), bezierHandles: editObject({ in: pair, out: pair }, ["in", "out"]), roving: editBoolean, interpolationIn: editEnum(["auto-bezier", "continuous-bezier"]), interpolationOut: editEnum(["auto-bezier", "continuous-bezier"]) } };
var automation = editObject({ volume: editArray(editObject({ time: editTime, value: editNumber(0, 4) }, ["time", "value"])), pan: editArray(editObject({ time: editTime, value: editNumber(-1, 1) }, ["time", "value"])) });
var clipSchema = editObject({ id: editId, mediaId: editId, trackId: editId, startTime: editTime, duration: editNumber(1e-3, 86400), inPoint: editTime, outPoint: editTime, effects: editArray(effectSchema, 100), audioEffects: editArray(audioEffectSchema, 100), transform: fullTransformSchema, volume: editNumber(0, 4), fade: editObject({ fadeIn: editTime, fadeOut: editTime, origin: editObject({ offset: editNumber(-86400, 86400), duration: editNumber(1e-6, 86400), fadeIn: editBoolean, fadeOut: editBoolean, out: editObject({ offset: editNumber(-86400, 86400), duration: editNumber(1e-6, 86400) }, ["offset", "duration"]) }, ["offset", "duration"]) }, ["fadeIn", "fadeOut"]), keyframes: editArray(clipKeyframeSchema), automation, speed: editNumber(-20, 20), reversed: editBoolean, smoothSlowMo: editBoolean, timeInterpolation: editEnum(["frameSampling", "frameBlending", "opticalFlow"]), interpolationQuality: editEnum(["low", "medium", "high"]), pitchCorrection: editBoolean, audioType: editEnum(["dialogue", "music", "sfx", "ambience"]), audioTrackIndex: editNumber(0, 63), metadata: clipLinkMetadataSchema }, ["id", "mediaId", "trackId", "startTime", "duration", "inPoint", "outPoint", "effects", "audioEffects", "transform", "volume", "keyframes"]);
var transitionSchema = editObject({ id: editId, type: editEnum(TRANSITION_TYPES), clipAId: editId, clipBId: editId, duration: editNumber(1e-3, 30), params: transitionParamsSchema, edge: editEnum(["in", "out"]) }, ["id", "type", "clipAId", "duration", "params"]);
var metadataSchema = editObject({ duration: editTime, width: editNumber(0, 8192), height: editNumber(0, 8192), frameRate: editNumber(0, 240), codec: editString, sampleRate: editNumber(0, 192e3), channels: editNumber(0, 8), fileSize: editNumber(0, 1e12), audioTrackCount: editNumber(0, 64), audioStreamChannels: editArray(editNumber(0, 64)), hasVideo: editBoolean, hasAudio: editBoolean }, ["duration", "width", "height", "frameRate", "codec", "sampleRate", "channels", "fileSize"]);
var sourceSchema = editObject({ name: editString, size: editNumber(0, 1e12), lastModified: editNumber(0, 1e15) }, ["name", "size", "lastModified"]);
var mediaSchema = editObject({ id: editId, name: editString, type: editEnum(["video", "audio", "image"]), metadata: metadataSchema, sourceFile: sourceSchema }, ["id", "name", "type", "metadata"]);
var settingsSchema = editObject({ width: editNumber(16, 8192), height: editNumber(16, 8192), frameRate: editNumber(1, 120), sampleRate: editNumber(8e3, 192e3), channels: editNumber(1, 8) }, ["width", "height", "frameRate", "sampleRate", "channels"]);
var subtitleStyle = editObject({ fontFamily: editString, fontSize: editNumber(1, 1e3), color: editString, backgroundColor: editString, position: editEnum(["top", "center", "bottom"]), highlightColor: editString, upcomingColor: editString });
var projectSchema = editObject({ id: editId, name: editString, settings: settingsSchema, media: editArray(mediaSchema), timeline: editObject({ tracks: editArray(editObject({ id: editId, name: editString, type: editEnum(["video", "audio", "image", "text", "graphics"]), mode: editEnum(["standard"]), role: editEnum(["general", "captions", "dialogue", "music", "effects", "ambience"]), groupId: editId, locked: editBoolean, syncLock: editBoolean, hidden: editBoolean, muted: editBoolean, solo: editBoolean, soloSafe: editBoolean, clips: editArray(clipSchema), transitions: editArray(transitionSchema) }, ["id", "name", "type", "locked", "hidden", "muted", "solo", "clips", "transitions"]), 100), subtitles: editArray(editObject({ id: editId, text: editString, startTime: editTime, endTime: editTime, style: subtitleStyle }, ["id", "text", "startTime", "endTime"])), markers: editArray(editObject({ id: editId, time: editTime, label: editString, color: editString, duration: editTime, comment: editString, kind: editEnum(["comment", "chapter", "segmentation", "web"]), author: editString, status: editEnum(["open", "resolved"]), createdAt: editNumber(0, 1e15), replies: editArray(editObject({ id: editId, author: editString, text: editString, createdAt: editNumber(0, 1e15) }, ["id", "author", "text", "createdAt"]), 1e3) }, ["id", "time", "label", "color"])), duration: editTime, backgroundFillMode: editEnum(["color", "blur"]), layoutBackgroundColor: editString }, ["tracks", "subtitles", "markers", "duration"]), textClips: editArray(editObject({ id: editId, trackId: editId, text: editString, startTime: editTime, duration: editNumber(1e-3, 86400), style: { ...textStyleSchema, required: ["fontFamily", "fontSize", "fontWeight", "fontStyle", "color", "textAlign", "verticalAlign", "lineHeight", "letterSpacing"] }, transform: fullTransformSchema, keyframes: editArray(keyframeSchema) }, ["id", "trackId", "text", "startTime", "duration", "style", "transform", "keyframes"])) }, ["id", "name", "settings", "media", "timeline", "textClips"]);
var portableEditSchema = editObject({ format: { enum: [EDIT_FORMAT] }, version: { enum: [EDIT_VERSION, EDIT_FADE_ORIGIN_VERSION] }, project: projectSchema }, ["format", "version", "project"]);
function validatePortableEdit(doc) {
  validateEditJSON(doc, portableEditSchema);
  const { project } = doc;
  const seen = /* @__PURE__ */ new Set();
  const unique = (value) => {
    if (seen.has(value)) throw new Error(`Duplicate element ID: ${value}`);
    seen.add(value);
  };
  const media = new Map(project.media.map((m) => [m.id, m]));
  project.media.forEach((m) => unique(m.id));
  const tracks = new Map(project.timeline.tracks.map((t) => [t.id, t]));
  for (const track of project.timeline.tracks) {
    unique(track.id);
    for (const clip of track.clips) {
      unique(clip.id);
      const asset = media.get(clip.mediaId);
      if (!asset || clip.trackId !== track.id) throw new Error(`Clip ${clip.id}: missing media or incorrect track reference`);
      if (track.mode !== "standard" && track.type !== asset.type && !(track.type === "video" && asset.type === "image")) throw new Error(`Clip ${clip.id}: incompatible media and track`);
      if (clip.outPoint <= clip.inPoint || asset.type !== "image" && clip.outPoint > asset.metadata.duration + 0.05) throw new Error(`Clip ${clip.id}: source range exceeds media duration`);
      if (clip.speed !== void 0 && Math.abs(clip.speed) < 0.1) throw new Error(`Clip ${clip.id}: playback speed is outside the supported range`);
      if (Math.abs(clip.duration - (clip.outPoint - clip.inPoint) / Math.abs(clip.speed ?? 1)) > 0.05) throw new Error(`Clip ${clip.id}: duration does not match source range and speed`);
      if ((clip.fade?.origin || clip.automation || clip.speed !== void 0 && (clip.speed < 0 || clip.speed > 16) || clip.keyframes.some((key) => key.time < 0 || key.bezierHandles || key.roving !== void 0 || key.interpolationIn !== void 0 || key.interpolationOut !== void 0)) && doc.version !== EDIT_FADE_ORIGIN_VERSION) throw new Error(`Clip ${clip.id}: retained clip clocks require portable edit version 4`);
      const origin = clip.fade?.origin;
      if (clip.fade && (clip.fade.fadeIn > (origin && origin.fadeIn !== false ? origin.duration : clip.duration) || clip.fade.fadeOut > (origin && origin.fadeOut !== false ? origin.out?.duration ?? origin.duration : clip.duration))) throw new Error(`Clip ${clip.id}: audio fade exceeds its authored duration`);
      [...clip.effects, ...clip.audioEffects, ...clip.keyframes].forEach((x) => unique(x.id));
      clip.effects.forEach((effect) => validateEditJSON(effect.params, VIDEO_EDIT_PARAM_SCHEMAS[effect.type], `effect ${effect.id}.params`));
      clip.audioEffects.forEach((effect) => validateEditJSON(effect.params, AUDIO_EDIT_PARAM_SCHEMAS[effect.type], `audio effect ${effect.id}.params`));
    }
    for (const transition of track.transitions) {
      unique(transition.id);
      const a = track.clips.find((c) => c.id === transition.clipAId);
      const b = track.clips.find((c) => c.id === transition.clipBId);
      if (!a || transition.clipBId && !b || transition.duration > a.duration || b && (transition.duration > b.duration || Math.abs(a.startTime + a.duration - b.startTime) > 0.01)) throw new Error(`Transition ${transition.id}: invalid clips, adjacency or duration`);
    }
  }
  for (const text of project.textClips) {
    unique(text.id);
    const track = tracks.get(text.trackId);
    if (!track || track.mode !== "standard" && track.type !== "text") throw new Error(`Text ${text.id}: missing text track`);
    text.keyframes.forEach((keyframe) => unique(keyframe.id));
  }
  for (const subtitle of project.timeline.subtitles) {
    unique(subtitle.id);
    if (subtitle.endTime <= subtitle.startTime) throw new Error(`Subtitle ${subtitle.id}: invalid time range`);
  }
  project.timeline.markers.forEach((m) => unique(m.id));
}
function mapTimelineEffectParams(timeline, convert2) {
  return { ...timeline, tracks: timeline.tracks.map((track) => ({
    ...track,
    clips: track.clips.map((clip) => ({ ...clip, effects: clip.effects.map((effect) => ({
      ...effect,
      params: convert2(effect.type, effect.params)
    })) }))
  })) };
}
function parsePortableEdit(json) {
  if (json.length > 5e6) throw new Error("Edit JSON exceeds the 5 MB limit");
  const doc = JSON.parse(json);
  if (doc?.format === EDIT_FORMAT && (doc.version === 1 || doc.version === 2)) {
    if (doc.version === 1 && doc.project?.assets) {
      doc.project.media = doc.project.assets;
      delete doc.project.assets;
    }
    validateEditJSON(doc, { ...portableEditSchema, properties: { ...portableEditSchema.properties, version: { enum: [1, 2] } } });
    const migrated = { ...doc, version: EDIT_VERSION, project: {
      ...doc.project,
      timeline: mapTimelineEffectParams(doc.project.timeline, toNormalizedVideoEffectParams)
    } };
    validatePortableEdit(migrated);
    return migrated;
  }
  validatePortableEdit(doc);
  return doc;
}
function portableMediaMetadata(metadata) {
  const result = { ...metadata };
  delete result.soundLibraryId;
  delete result.recordedTake;
  return result;
}
function createPortableEdit(project) {
  if ((project.sequences?.length ?? 0) > 1) throw new Error("Portable edits hold a single timeline; this project has several sequences. Use the ordinary project format to retain them");
  for (const key of ["shapeClips", "svgClips", "stickerClips", "adjustmentLayers", "masks", "particleEffects", "multicamGroups", "compoundClips", "nestedInstances", "motionCompositions", "motionInstances", "generatedShaders", "graphicInstances", "linkedCompositions"]) {
    if (project[key]?.length) throw new Error(`Portable edits do not yet support ${key}; use the ordinary project format to retain them`);
  }
  if (project.creation) throw new Error("Portable edits do not yet support creation scenes");
  const version = project.timeline.tracks.some((track) => track.clips.some((clip) => clip.fade?.origin || clip.automation || clip.speed !== void 0 && (clip.speed < 0 || clip.speed > 16) || clip.keyframes.some((key) => key.time < 0 || key.bezierHandles || key.roving !== void 0 || key.interpolationIn !== void 0 || key.interpolationOut !== void 0))) ? EDIT_FADE_ORIGIN_VERSION : EDIT_VERSION;
  const doc = JSON.parse(JSON.stringify({ format: EDIT_FORMAT, version, project: { id: project.id, name: project.name, settings: project.settings, timeline: project.timeline, textClips: project.textClips ?? [], media: project.mediaLibrary.items.map((m) => ({ id: m.id, name: m.name, type: m.type, metadata: portableMediaMetadata(m.metadata), ...m.sourceFile ? { sourceFile: { name: m.sourceFile.name, size: m.sourceFile.size, lastModified: m.sourceFile.lastModified } } : {} })) } }));
  const normalized = { ...doc, project: { ...doc.project, timeline: mapTimelineEffectParams(doc.project.timeline, toNormalizedVideoEffectParams) } };
  validatePortableEdit(normalized);
  return normalized;
}
function materializePortableEdit(doc, current) {
  validatePortableEdit(doc);
  const missing = [];
  const items = doc.project.media.map((ref) => {
    const candidates = current.mediaLibrary.items.filter((m) => m.type === ref.type && m.blob && (m.id === ref.id || ref.sourceFile && m.sourceFile?.name === ref.sourceFile.name && m.sourceFile.size === ref.sourceFile.size));
    const exact = candidates.find((m) => m.id === ref.id);
    const found = exact ?? (candidates.length === 1 ? candidates[0] : void 0);
    if (!found) missing.push(ref.id);
    return { ...ref, metadata: found?.metadata ?? ref.metadata, fileHandle: found?.fileHandle ?? null, blob: found?.blob ?? null, thumbnailUrl: found?.thumbnailUrl ?? null, waveformData: found?.waveformData ?? null, filmstripThumbnails: found?.filmstripThumbnails, thumbnailPixelAspect: found?.thumbnailPixelAspect, isPlaceholder: !found };
  });
  const duration = Math.max(0, ...doc.project.timeline.tracks.flatMap((t) => t.clips.map((c) => c.startTime + c.duration)), ...doc.project.textClips.map((c) => c.startTime + c.duration), ...doc.project.timeline.subtitles.map((s) => s.endTime));
  const project = { ...current, name: doc.project.name, settings: doc.project.settings, timeline: { ...mapTimelineEffectParams(doc.project.timeline, toRuntimeVideoEffectParams), duration }, textClips: doc.project.textClips, mediaLibrary: { items }, shapeClips: [], svgClips: [], stickerClips: [], adjustmentLayers: [], masks: [], particleEffects: [], multicamGroups: [], compoundClips: [], nestedInstances: [], motionCompositions: [], motionInstances: [], generatedShaders: [], creation: void 0 };
  createPortableEdit(project);
  return { project, missing };
}
var presetSchema = editObject({ format: { enum: ["openreel-preset"] }, version: { enum: [2] }, name: editString, effects: editArray(effectSchema, 100), transition: editObject({ type: editEnum(TRANSITION_TYPES), duration: editNumber(1e-3, 30), params: transitionParamsSchema }, ["type", "duration", "params"]) }, ["format", "version", "name", "effects"]);
function normalizeEditPreset(input) {
  validateEditJSON(input, { ...presetSchema, properties: { ...presetSchema.properties, version: { enum: [1, 2] } } });
  const source = input;
  const result = { ...source, version: 2, effects: source.effects.map((effect) => ({
    ...effect,
    params: source.version === 1 ? toNormalizedVideoEffectParams(effect.type, effect.params) : { ...effect.params }
  })) };
  validateEditJSON(result, presetSchema);
  result.effects.forEach((effect) => validateEditJSON(effect.params, VIDEO_EDIT_PARAM_SCHEMAS[effect.type]));
  if (!result.effects.length && !result.transition) throw new Error("A preset must contain an effect or transition");
  return result;
}
function createEditPreset(preset) {
  return normalizeEditPreset({
    ...preset,
    format: "openreel-preset",
    version: 2,
    effects: preset.effects.map((effect) => ({ ...effect, params: toNormalizedVideoEffectParams(effect.type, effect.params) }))
  });
}
function parseEditPreset(json) {
  if (json.length > 1e5) throw new Error("Preset exceeds 100 KB");
  return normalizeEditPreset(JSON.parse(json));
}
export {
  AUDIO_EDIT_PARAM_SCHEMAS,
  PORTABLE_VIDEO_EFFECTS,
  VIDEO_EDIT_PARAM_SCHEMAS,
  audioParamsSchema,
  createEditPreset,
  createPortableEdit,
  keyframeSchema,
  materializePortableEdit,
  normalizeEditPreset,
  numericParams,
  parseEditPreset,
  parsePortableEdit,
  presetSchema,
  settingsSchema,
  textStyleSchema,
  transformSchema,
  transitionParamsSchema
};
