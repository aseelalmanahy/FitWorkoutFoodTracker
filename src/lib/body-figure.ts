/**
 * Exercise Explorer: the body map's drawing. An original anatomical figure, drawn for this app from hand-placed points; nothing is traced or imported.
 * One half is drawn and mirrored. The female figure uses the same muscles through its own proportions (`female` below),
 * so both figures always have exactly the same muscle IDs. x is the distance from the body's midline, y runs down.
 */
import { MUSCLE_IDS, type MuscleId } from "./muscles";

export type Sex = "male" | "female";
export type View = "front" | "back";
type P = readonly [number, number];
/** Both sides of the body, and the middle of the widest part of one: some muscles curve round their own centre. */
export type Shape = { muscle: MuscleId; sides: string[]; spot: { x: number; y: number; r: number } };
export const VIEWBOX = { width: 400, height: 880 };
const CX = 200;

/** Piecewise-linear lookup. */
const at = (stops: readonly P[], y: number) => {
  if (y <= stops[0][0]) return stops[0][1];
  for (let i = 1; i < stops.length; i++) if (y <= stops[i][0]) { const [a, b] = [stops[i - 1], stops[i]]; return a[1] + ((b[1] - a[1]) * (y - a[0])) / (b[0] - a[0]); }
  return stops[stops.length - 1][1];
};
// Female proportions: narrower shoulders, ribs and waist, wider hips, slimmer limbs.
const TORSO: P[] = [[0, 0.94], [125, 0.9], [150, 0.8], [190, 0.85], [235, 0.87], [290, 0.85], [345, 0.82], [385, 1.0], [425, 1.09], [480, 1.04], [560, 0.98], [640, 0.95], [720, 0.91], [800, 0.9], [860, 0.9]];
/** The middle of the arm at each height, so an arm is moved and thinned around itself. */
const ARM: P[] = [[170, 88], [215, 97], [260, 104], [345, 122], [400, 138], [445, 151], [520, 166]];
const inArm = (x: number, y: number) => y > 168 && y < 530 && x > at([[168, 70], [235, 80], [300, 92], [345, 100], [400, 112], [440, 122], [530, 130]], y);
function female([x, y]: P): P {
  if (inArm(x, y)) { const c = at(ARM, y); return [c * at([[170, 0.85], [235, 0.87], [345, 0.92], [445, 0.94], [530, 0.94]], y) + (x - c) * 0.82, y]; }
  return [x * at(TORSO, y), y];
}

/** A smooth closed curve through the points (Catmull-Rom as Béziers). `t` is how round the corners are. */
function curve(points: readonly P[], side: 1 | -1, t = 0.17, closed = true) {
  const p = points.map(([x, y]) => [CX + side * x, y] as const), n = p.length;
  const g = (i: number) => (closed ? p[(i + n) % n] : p[Math.max(0, Math.min(n - 1, i))]);
  const f = (v: number) => v.toFixed(1);
  let d = `M${f(p[0][0])} ${f(p[0][1])}`;
  for (let i = 0; i < (closed ? n : n - 1); i++) {
    const [a, b, c, e] = [g(i - 1), g(i), g(i + 1), g(i + 2)];
    d += `C${f(b[0] + (c[0] - a[0]) * t)} ${f(b[1] + (c[1] - a[1]) * t)} ${f(c[0] - (e[0] - b[0]) * t)} ${f(c[1] - (e[1] - b[1]) * t)} ${f(c[0])} ${f(c[1])}`;
  }
  return closed ? d + "Z" : d;
}

/** The point furthest inside a shape, and its distance from the edge. */
function spotOf(ps: readonly P[]) {
  const [xs, ys] = [ps.map((p) => p[0]), ps.map((p) => p[1])];
  let best = { x: 0, y: 0, r: 0 };
  for (let y = Math.min(...ys); y <= Math.max(...ys); y += 1.5) for (let x = Math.min(...xs); x <= Math.max(...xs); x += 1.5) {
    let inside = false, r = Infinity;
    ps.forEach(([ax, ay], i) => {
      const [bx, by] = ps[(i + 1) % ps.length];
      if (ay > y !== by > y && x < ((bx - ax) * (y - ay)) / (by - ay) + ax) inside = !inside;
      const t = Math.max(0, Math.min(1, ((x - ax) * (bx - ax) + (y - ay) * (by - ay)) / ((bx - ax) ** 2 + (by - ay) ** 2)));
      r = Math.min(r, Math.hypot(x - ax - t * (bx - ax), y - ay - t * (by - ay)));
    });
    if (inside && r > best.r) best = { x: CX + x, y, r };
  }
  return best;
}

// ── Outline ────────────────────────────────────────────────────────────────────────────────────────────────────────
const HEAD: P[] = [[0, 18], [20, 22], [32, 42], [34, 66], [30, 92], [20, 114], [8, 125], [0, 126]];
const BODY: P[] = [
  [0, 112], [19, 116], [20, 138], [26, 150], [48, 160], [74, 169], [95, 180], [108, 202], [112, 232], [116, 262], [122, 296], [131, 326], [140, 350], [151, 382], [158, 414], [162, 442], // outer arm
  [168, 462], [176, 484], [176, 508], [168, 526], [158, 524], [152, 508], [147, 486], [142, 462], [139, 444], // hand
  [130, 416], [118, 384], [108, 354], [101, 330], [94, 300], [87, 268], [81, 244], // inner arm
  [78, 262], [73, 296], [66, 328], [64, 352], [69, 382], [78, 410], [87, 446], [91, 484], [88, 530], [80, 576], [71, 612], [70, 640], [76, 676], [76, 708], [67, 748], [57, 788], [53, 816], [58, 836], [66, 852], [62, 864], [44, 866], [30, 860], [28, 842], [31, 820], // outer leg and foot
  [32, 790], [25, 750], [18, 712], [18, 676], [25, 642], [26, 614], [17, 570], [10, 520], [6, 472], [3, 438], [0, 434],
];

// ── Muscles ────────────────────────────────────────────────────────────────────────────────────────────────────────
type Drawn = readonly [MuscleId, readonly P[]];
const FRONT: Drawn[] = [
  ["trapezius", [[19, 138], [26, 149], [48, 159], [70, 167], [50, 170], [28, 168], [15, 158]]],
  ["latissimus_dorsi", [[80, 246], [79, 262], [74, 294], [67, 322], [66, 300], [71, 270]]],
  ["deltoid_lateral", [[84, 173], [98, 182], [109, 203], [112, 232], [114, 254], [107, 246], [103, 222], [97, 198]]],
  ["deltoid_anterior", [[62, 170], [80, 172], [94, 198], [101, 224], [104, 246], [94, 238], [84, 222], [74, 198]]],
  ["pectoralis_major", [[3, 176], [24, 171], [48, 171], [64, 178], [76, 202], [84, 226], [76, 240], [58, 251], [36, 254], [14, 248], [3, 240], [2, 206]]],
  ["serratus_anterior", [[76, 246], [77, 258], [70, 284], [62, 300], [54, 296], [56, 272], [62, 254]]],
  ["rectus_abdominis", [[2, 252], [16, 255], [30, 259], [35, 282], [34, 320], [33, 352], [29, 372], [2, 374]]],
  ["obliques", [[52, 262], [52, 296], [62, 305], [66, 324], [62, 350], [67, 380], [56, 384], [38, 374], [38, 340], [39, 290], [36, 262]]],
  ["transverse_abdominis", [[2, 379], [28, 378], [36, 384], [26, 406], [12, 424], [2, 430]]],
  ["hip_flexors", [[42, 381], [58, 389], [70, 388], [75, 406], [64, 414], [50, 432], [34, 446], [18, 440], [8, 434], [28, 408]]],
  ["hip_adductors", [[7, 442], [20, 446], [33, 452], [32, 486], [26, 526], [22, 560], [14, 528], [9, 484]]],
  ["quadriceps", [[78, 414], [86, 450], [88, 486], [85, 530], [77, 576], [68, 606], [58, 594], [48, 600], [38, 612], [28, 602], [25, 570], [31, 526], [37, 486], [40, 454], [56, 434], [68, 418]]],
  ["biceps_brachii", [[85, 236], [95, 244], [104, 254], [112, 284], [116, 314], [114, 332], [106, 326], [98, 296], [90, 266]]],
  ["brachialis", [[112, 258], [117, 276], [123, 302], [130, 324], [124, 336], [118, 330], [118, 304], [114, 280]]],
  ["brachioradialis", [[131, 330], [140, 352], [150, 384], [156, 418], [148, 412], [138, 386], [128, 360], [122, 342]]],
  ["forearm_flexors", [[105, 338], [118, 344], [126, 364], [137, 392], [148, 420], [154, 440], [142, 440], [132, 412], [120, 380], [110, 354]]],
  ["gastrocnemius", [[25, 648], [30, 672], [30, 706], [32, 734], [25, 734], [20, 708], [20, 676]]],
  ["tibialis_anterior", [[52, 640], [62, 646], [66, 676], [64, 712], [56, 752], [48, 790], [44, 804], [42, 780], [46, 736], [47, 690]]],
  ["soleus", [[69, 650], [74, 678], [74, 708], [66, 746], [57, 782], [56, 762], [66, 714], [69, 680]]],
];
const BACK: Drawn[] = [
  ["trapezius", [[2, 118], [14, 122], [18, 140], [28, 152], [50, 161], [74, 169], [66, 178], [46, 184], [33, 196], [26, 222], [16, 258], [2, 296]]],
  ["rhomboids", [[26, 208], [34, 198], [44, 194], [47, 216], [44, 238], [26, 248], [21, 246]]],
  ["deltoid_posterior", [[60, 180], [78, 172], [90, 184], [99, 210], [102, 240], [92, 232], [78, 212], [62, 196]]],
  ["deltoid_lateral", [[86, 174], [98, 182], [109, 203], [112, 232], [114, 254], [107, 246], [103, 214], [95, 188]]],
  ["rotator_cuff", [[50, 190], [62, 200], [78, 216], [86, 230], [72, 232], [56, 230], [50, 214]]],
  ["teres_major", [[50, 235], [70, 236], [84, 236], [80, 250], [64, 252], [48, 246]]],
  ["latissimus_dorsi", [[45, 244], [62, 256], [79, 254], [77, 276], [71, 304], [62, 330], [48, 352], [30, 364], [22, 340], [14, 300], [22, 262], [28, 252]]],
  ["erector_spinae", [[2, 302], [11, 302], [18, 340], [27, 368], [30, 388], [18, 398], [2, 402]]],
  ["obliques", [[65, 328], [63, 352], [68, 380], [54, 378], [36, 368], [52, 352]]],
  ["gluteus_medius_minimus", [[34, 384], [52, 380], [69, 385], [78, 410], [82, 430], [70, 420], [52, 404], [32, 398]]],
  ["gluteus_maximus", [[3, 406], [28, 402], [50, 408], [70, 424], [82, 438], [84, 460], [72, 482], [48, 492], [22, 490], [6, 478], [3, 444]]],
  ["hip_adductors", [[7, 490], [20, 496], [24, 528], [22, 562], [14, 532]]],
  ["hamstrings", [[26, 496], [50, 498], [74, 488], [87, 474], [88, 510], [82, 560], [71, 606], [62, 618], [56, 596], [48, 584], [40, 598], [32, 618], [26, 606], [28, 560], [30, 528]]],
  ["triceps_brachii", [[84, 238], [95, 240], [106, 252], [114, 262], [121, 296], [128, 322], [120, 336], [108, 330], [98, 300], [89, 266]]],
  ["brachioradialis", [[131, 330], [140, 350], [148, 372], [142, 376], [133, 358], [126, 342]]],
  ["forearm_extensors", [[106, 340], [120, 344], [132, 364], [144, 384], [152, 412], [156, 440], [142, 440], [131, 412], [119, 380], [110, 356]]],
  ["gastrocnemius", [[30, 630], [44, 622], [50, 634], [58, 622], [68, 634], [75, 676], [74, 704], [63, 726], [50, 712], [38, 734], [24, 718], [20, 688], [23, 654]]],
  ["soleus", [[26, 726], [38, 741], [50, 720], [63, 733], [70, 722], [62, 764], [54, 792], [48, 800], [38, 798], [32, 776]]],
];

/** Lines that only help the eye: they aren't regions and can't be chosen. */
const DETAIL: Record<View, (readonly P[])[]> = {
  front: [
    [[0, 178], [0, 250]], [[0, 256], [0, 374]], [[3, 284], [18, 281], [33, 284]], [[3, 314], [18, 311], [34, 314]], [[3, 344], [18, 342], [33, 344]],
    [[10, 158], [26, 163], [52, 167], [70, 169]], [[58, 440], [60, 500], [56, 560]], [[38, 612], [48, 606], [58, 612], [58, 630], [48, 638], [38, 630], [38, 612]],
    [[62, 268], [70, 274]], [[58, 280], [66, 286]], [[19, 200], [44, 204], [66, 214]],
  ],
  back: [[[0, 120], [0, 400]], [[0, 406], [0, 488]], [[50, 500], [50, 580]], [[49, 636], [49, 712]], [[104, 262], [112, 300], [116, 326]]],
};
/** The sides each muscle is drawn on. The same for both figures, as both are drawn from the same list. */
export const VIEWS_OF = Object.fromEntries(MUSCLE_IDS.map((m) => [m, ([["front", FRONT], ["back", BACK]] as const).filter(([, drawn]) => drawn.some(([x]) => x === m)).map(([v]) => v)])) as Record<MuscleId, View[]>;

const FEMALE_CHEST: P[] = [[12, 236], [24, 250], [44, 254], [64, 247], [74, 230]];

export type Figure = { outline: string[]; head: string[]; shapes: Shape[]; detail: string[] };
export function figure(sex: Sex, view: View): Figure {
  const w = (ps: readonly P[]) => (sex === "female" ? ps.map(female) : ps);
  const both = (ps: readonly P[], t?: number, closed = true) => [curve(w(ps), 1, t, closed), curve(w(ps), -1, t, closed)];
  return {
    outline: both(BODY),
    // One closed shape, so the crown is round.
    head: [curve([...w(HEAD), ...w(HEAD).slice(1, -1).reverse().map(([x, y]): P => [-x, y])], 1)],
    shapes: (view === "front" ? FRONT : BACK).map(([muscle, ps]) => ({ muscle, sides: both(ps), spot: spotOf(w(ps)) })),
    detail: [...DETAIL[view], ...(sex === "female" && view === "front" ? [FEMALE_CHEST] : [])].map((ps) => both(ps, 0.17, false).join("")),
  };
}
