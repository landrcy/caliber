// 8 mathematically verified 1761 Marine Chronometer gear-train commissions + Free Horology Sandbox.
// Movement plate grid: 19 x 13 ruby jewel arbors (gx: 0..18, gy: 0..12).
// Exact gear pitch radius in grid units: r(z) = z / 8
//   8T  -> r = 1.0 grid unit
//   12T -> r = 1.5 grid units
//   16T -> r = 2.0 grid units
//   24T -> r = 3.0 grid units
// Two gears on the SAME layer mesh cleanly iff dist(a, b) == r(za) + r(zb).
// Two gears on DIFFERENT layers on the SAME arbor (gx, gy) are coaxially locked (same RPM & direction!).

export const PLATE_COLS = 19;
export const PLATE_ROWS = 13;

export function gearRadiusUnits(teeth) {
  return teeth / 8;
}

export const LEVELS = [
  {
    id: 'cal-1',
    num: 'I',
    name: 'I. Reverser Idler',
    sub: 'Match spin direction (CW)',
    brief: 'Drive the right Escapement at +60 RPM CW using an idler gear to reverse spin.',
    par: 1,
    mainspring: { gx: 5, gy: 6, teeth: 16, layer: 0, rpm: 60 },
    targets: [
      { gx: 13, gy: 6, teeth: 16, layer: 0, targetRpm: 60, label: 'SECONDS' },
    ],
  },
  {
    id: 'cal-2',
    num: 'II',
    name: 'II. Half-Time Wheel',
    sub: '2:1 speed reduction',
    brief: 'Reduce the 60 RPM Mainspring down to +30 RPM CW on the right Escapement.',
    par: 1,
    mainspring: { gx: 5, gy: 6, teeth: 8, layer: 0, rpm: 60 },
    targets: [
      { gx: 12, gy: 6, teeth: 16, layer: 0, targetRpm: 30, label: 'HALF-BEAT' },
    ],
  },
  {
    id: 'cal-3',
    num: 'III',
    name: 'III. High-Beat Sweep',
    sub: '3:1 overdrive acceleration',
    brief: 'Step UP a steady 30 RPM Mainspring to drive a brisk -90 RPM CCW escapement.',
    par: 2,
    mainspring: { gx: 5, gy: 6, teeth: 24, layer: 0, rpm: 30 },
    targets: [
      { gx: 13, gy: 6, teeth: 8, layer: 0, targetRpm: -90, label: 'BALANCE' },
    ],
  },
  {
    id: 'cal-4',
    num: 'IV',
    name: 'IV. Silver Bridge',
    sub: 'First coaxial compound shaft',
    brief: 'Mesh on Lower Brass, then stack a Silver Upper wheel on the SAME ruby arbor to cross plates!',
    par: 2,
    mainspring: { gx: 5, gy: 6, teeth: 8, layer: 0, rpm: 60 },
    targets: [
      { gx: 12, gy: 6, teeth: 24, layer: 1, targetRpm: 10, label: 'MINUTE' },
    ],
  },
  {
    id: 'cal-5',
    num: 'V',
    name: 'V. Twin Hands',
    sub: 'Split one barrel to two dials',
    brief: 'Split one 60 RPM barrel to drive Upper (-30 CCW) and Right (+20 CW) simultaneously!',
    par: 2,
    mainspring: { gx: 5, gy: 7, teeth: 8, layer: 0, rpm: 60 },
    targets: [
      { gx: 12, gy: 3, teeth: 16, layer: 0, targetRpm: -30, label: 'UPPER' },
      { gx: 13, gy: 7, teeth: 24, layer: 0, targetRpm: 20, label: 'RIGHT' },
    ],
  },
  {
    id: 'cal-6',
    num: 'VI',
    name: 'VI. Compound 9:1',
    sub: 'Dual 3:1 watchmaker reduction',
    brief: 'Reduce 72 RPM down to +8 RPM CW using a stacked 24T/8T coaxial reduction shaft.',
    par: 2,
    mainspring: { gx: 5, gy: 6, teeth: 8, layer: 0, rpm: 72 },
    targets: [
      { gx: 13, gy: 6, teeth: 24, layer: 1, targetRpm: 8, label: 'HOUR' },
    ],
  },
  {
    id: 'cal-7',
    num: 'VII',
    name: 'VII. Crossed Bridges',
    sub: '4× overdrive + 3:1 reduction',
    brief: 'From a 36 RPM barrel, drive Left Escape (+144 CW) AND Right Hour Dial (+12 CW) across both plates!',
    par: 4,
    mainspring: { gx: 9, gy: 7, teeth: 16, layer: 0, rpm: 36 },
    targets: [
      { gx: 3, gy: 7, teeth: 8, layer: 1, targetRpm: 144, label: 'ESCAPE' },
      { gx: 14, gy: 4, teeth: 16, layer: 1, targetRpm: 12, label: 'HOURS' },
    ],
  },
  {
    id: 'cal-8',
    num: 'VIII',
    name: 'VIII. Harrison H4',
    sub: '3-dial Marine Chronometer',
    brief: 'Harrison\'s 1761 H4: lock Seconds (+144 CW), Minutes (-24 CCW), and Hours (+12 CW) across both plates!',
    par: 4,
    mainspring: { gx: 9, gy: 6, teeth: 16, layer: 0, rpm: 72 },
    targets: [
      { gx: 9, gy: 11, teeth: 8, layer: 0, targetRpm: 144, label: 'SECONDS' },
      { gx: 5, gy: 6, teeth: 24, layer: 1, targetRpm: -24, label: 'MINUTES' },
      { gx: 16, gy: 6, teeth: 16, layer: 0, targetRpm: 12, label: 'HOURS' },
    ],
  },
];
