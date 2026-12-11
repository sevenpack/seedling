// Simple vector drawings of the collectable animals. The same drawing is used for the puzzle picture
// (with background) and for the little animal that lives in the tree (without).
import { ANIMAL_BY_ID, type AnimalId } from '../core/content/animals';

type Ctx = CanvasRenderingContext2D;

function ell(c: Ctx, x: number, y: number, rx: number, ry: number, color: string, rot = 0) {
  c.fillStyle = color;
  c.beginPath();
  c.ellipse(x, y, rx, ry, rot, 0, Math.PI * 2);
  c.fill();
}

function circ(c: Ctx, x: number, y: number, r: number, color: string) {
  ell(c, x, y, r, r, color);
}

function poly(c: Ctx, pts: number[], color: string) {
  c.fillStyle = color;
  c.beginPath();
  c.moveTo(pts[0], pts[1]);
  for (let i = 2; i < pts.length; i += 2) c.lineTo(pts[i], pts[i + 1]);
  c.closePath();
  c.fill();
}

function line(c: Ctx, pts: number[], color: string, width: number) {
  c.strokeStyle = color;
  c.lineWidth = width;
  c.lineCap = 'round';
  c.lineJoin = 'round';
  c.beginPath();
  c.moveTo(pts[0], pts[1]);
  for (let i = 2; i < pts.length; i += 2) c.lineTo(pts[i], pts[i + 1]);
  c.stroke();
}

function eye(c: Ctx, x: number, y: number, r: number) {
  circ(c, x, y, r, '#1d1a17');
  circ(c, x - r * 0.35, y - r * 0.35, r * 0.35, '#ffffff');
}

function branch(c: Ctx, y0: number, y1: number, w: number) {
  line(c, [0, y0, w, y1], '#7a5638', 14);
  line(c, [w * 0.7, y0 + (y1 - y0) * 0.7, w * 0.82, y0 + (y1 - y0) * 0.7 + 18], '#7a5638', 6);
  ell(c, w * 0.86, y0 + (y1 - y0) * 0.7 + 24, 12, 6, '#6aa84f', 0.6);
}

// Each artwork is drawn in its animal's `art` box (200×200, 300×200 or 300×300 units).
const ART: Record<AnimalId, (c: Ctx, bg: boolean) => void> = {
  ladybug(c, bg) {
    if (bg) {
      ell(c, 100, 105, 92, 62, '#7cbf5a', -0.5);
      line(c, [30, 150, 170, 60], '#5f9e45', 4);
    }
    for (const s of [-1, 1]) for (const k of [0, 1, 2]) line(c, [100 + s * 40, 90 + k * 26, 100 + s * 68, 82 + k * 30], '#1d1a17', 5);
    circ(c, 100, 50, 28, '#1d1a17');
    line(c, [88, 30, 76, 10], '#1d1a17', 3);
    line(c, [112, 30, 124, 10], '#1d1a17', 3);
    circ(c, 90, 45, 5, '#ffffff');
    circ(c, 110, 45, 5, '#ffffff');
    ell(c, 100, 112, 56, 62, '#d8342c');
    line(c, [100, 54, 100, 172], '#1d1a17', 4);
    for (const [x, y, r] of [[75, 90, 10], [125, 90, 10], [70, 130, 12], [130, 130, 12], [88, 158, 8], [112, 158, 8]]) circ(c, x, y, r, '#1d1a17');
    ell(c, 80, 78, 12, 7, 'rgba(255,255,255,0.45)', -0.6);
  },
  robin(c, bg) {
    if (bg) branch(c, 182, 160, 200);
    line(c, [92, 150, 88, 172], '#b0703a', 4);
    line(c, [112, 150, 116, 170], '#b0703a', 4);
    poly(c, [140, 112, 196, 88, 190, 128, 146, 134], '#6e5238');
    ell(c, 104, 112, 60, 48, '#8a6a4a');
    ell(c, 82, 120, 36, 34, '#e8763a');
    circ(c, 72, 72, 32, '#8a6a4a');
    ell(c, 62, 84, 22, 18, '#e8763a');
    ell(c, 124, 106, 34, 22, '#6e5238', 0.3);
    poly(c, [44, 70, 22, 78, 44, 84], '#e0a23a');
    eye(c, 64, 64, 6);
  },
  butterfly(c, bg) {
    if (bg) {
      for (const [x, y] of [[40, 170], [262, 30], [270, 175]]) {
        circ(c, x, y, 10, '#f5d4e3');
        circ(c, x, y, 4, '#f2c94c');
      }
    }
    for (const s of [-1, 1]) {
      ell(c, 150 + s * 56, 72, 64, 46, '#1d1a17', s * -0.45);
      ell(c, 150 + s * 56, 72, 58, 40, '#f29a3c', s * -0.45);
      ell(c, 150 + s * 46, 142, 44, 36, '#1d1a17', s * 0.35);
      ell(c, 150 + s * 46, 142, 38, 30, '#f2b35c', s * 0.35);
      circ(c, 150 + s * 70, 66, 14, '#5aa6d8');
      circ(c, 150 + s * 50, 146, 10, '#5aa6d8');
      for (const k of [0, 1, 2]) circ(c, 150 + s * (92 + k * 10), 46 + k * 18, 4, '#ffffff');
    }
    ell(c, 150, 104, 8, 56, '#3a2c24');
    circ(c, 150, 50, 10, '#3a2c24');
    line(c, [146, 44, 128, 14], '#3a2c24', 3);
    line(c, [154, 44, 172, 14], '#3a2c24', 3);
    circ(c, 128, 14, 4, '#3a2c24');
    circ(c, 172, 14, 4, '#3a2c24');
  },
  hedgehog(c, bg) {
    if (bg) {
      c.fillStyle = '#9cc57a';
      c.fillRect(0, 176, 300, 24);
      for (let x = 6; x < 300; x += 14) line(c, [x, 180, x + 4, 166], '#7fae5c', 3);
    }
    // Spines around the back.
    c.fillStyle = '#4e3826';
    c.beginPath();
    for (let i = 0; i <= 26; i++) {
      const a = Math.PI + (i / 26) * Math.PI;
      const r1 = 1.0;
      const r2 = i % 2 ? 1.22 : 1.0;
      c.lineTo(170 + Math.cos(a) * 100 * (i % 2 ? r2 : r1), 140 + Math.sin(a) * 74 * (i % 2 ? r2 : r1));
    }
    c.closePath();
    c.fill();
    ell(c, 170, 140, 100, 64, '#6b4f3a');
    for (let i = 0; i < 18; i++) {
      const a = Math.PI * 1.05 + (i / 18) * Math.PI * 0.9;
      line(c, [170 + Math.cos(a) * 50, 140 + Math.sin(a) * 34, 170 + Math.cos(a) * 92, 140 + Math.sin(a) * 60], '#3f2d1f', 3);
    }
    ell(c, 82, 146, 54, 36, '#d9b98c', 0.15);
    ell(c, 140, 176, 14, 8, '#4e3826');
    ell(c, 210, 178, 14, 8, '#4e3826');
    circ(c, 30, 152, 9, '#1d1a17');
    eye(c, 70, 134, 6);
    circ(c, 96, 112, 9, '#b8946a');
  },
  squirrel(c, bg) {
    if (bg) branch(c, 192, 186, 300);
    ell(c, 222, 92, 54, 84, '#b8582a', 0.35);
    ell(c, 214, 96, 34, 62, '#d98a4e', 0.35);
    ell(c, 146, 132, 56, 48, '#d27a3a');
    ell(c, 124, 142, 28, 32, '#f3dcb8');
    ell(c, 170, 170, 26, 12, '#b8582a');
    circ(c, 100, 82, 34, '#d27a3a');
    poly(c, [86, 54, 92, 26, 106, 50], '#b8582a');
    poly(c, [112, 52, 124, 26, 130, 56], '#b8582a');
    ell(c, 82, 96, 16, 12, '#f3dcb8');
    circ(c, 68, 92, 5, '#1d1a17');
    eye(c, 96, 76, 6);
    ell(c, 98, 132, 15, 18, '#9a6a3a');
    ell(c, 98, 118, 17, 9, '#6e4a2a');
    ell(c, 86, 140, 10, 7, '#d27a3a');
  },
  owl(c, bg) {
    if (bg) {
      circ(c, 250, 52, 26, '#f6f1d8');
      branch(c, 270, 262, 300);
    }
    ell(c, 150, 170, 86, 104, '#8b6b4e');
    poly(c, [86, 96, 92, 46, 122, 82], '#6e523a');
    poly(c, [214, 96, 208, 46, 178, 82], '#6e523a');
    ell(c, 76, 182, 26, 64, '#6e523a', 0.15);
    ell(c, 224, 182, 26, 64, '#6e523a', -0.15);
    ell(c, 150, 200, 54, 66, '#d8c3a0');
    for (let r = 0; r < 3; r++) for (let k = -1; k <= 1; k++) line(c, [142 + k * 24, 178 + r * 24, 150 + k * 24, 186 + r * 24, 158 + k * 24, 178 + r * 24], '#a88c64', 3);
    circ(c, 116, 124, 38, '#e9dcc0');
    circ(c, 184, 124, 38, '#e9dcc0');
    circ(c, 116, 124, 24, '#f2c230');
    circ(c, 184, 124, 24, '#f2c230');
    eye(c, 116, 124, 12);
    eye(c, 184, 124, 12);
    poly(c, [140, 146, 160, 146, 150, 166], '#d08a2a');
    for (const x of [126, 174]) for (const k of [-1, 0, 1]) line(c, [x, 262, x + k * 8, 276], '#d08a2a', 4);
  },
  bat(c, bg) {
    if (bg) {
      circ(c, 150, 120, 96, '#f3efd9');
      for (const [x, y] of [[30, 40], [270, 60], [40, 250], [262, 240], [210, 22]]) circ(c, x, y, 3, '#ffffff');
    }
    for (const s of [-1, 1]) {
      c.fillStyle = '#3d3550';
      c.beginPath();
      c.moveTo(150, 132);
      c.lineTo(150 + s * 60, 92);
      c.lineTo(150 + s * 140, 112);
      c.quadraticCurveTo(150 + s * 118, 150, 150 + s * 124, 196);
      c.quadraticCurveTo(150 + s * 98, 172, 150 + s * 84, 206);
      c.quadraticCurveTo(150 + s * 60, 178, 150 + s * 40, 210);
      c.quadraticCurveTo(150 + s * 28, 186, 150, 200);
      c.closePath();
      c.fill();
      line(c, [150 + s * 60, 92, 150 + s * 124, 196], '#2c2640', 3);
      line(c, [150 + s * 60, 92, 150 + s * 84, 204], '#2c2640', 3);
    }
    ell(c, 150, 166, 30, 46, '#4a4060');
    poly(c, [128, 104, 124, 64, 146, 92], '#4a4060');
    poly(c, [172, 104, 176, 64, 154, 92], '#4a4060');
    circ(c, 150, 114, 28, '#4a4060');
    circ(c, 140, 110, 6, '#ffffff');
    circ(c, 160, 110, 6, '#ffffff');
    circ(c, 140, 111, 3, '#1d1a17');
    circ(c, 160, 111, 3, '#1d1a17');
    poly(c, [143, 126, 147, 126, 145, 133], '#ffffff');
    poly(c, [153, 126, 157, 126, 155, 133], '#ffffff');
  },
  mouse(c, bg) {
    if (bg) {
      c.fillStyle = '#9cc57a';
      c.fillRect(0, 168, 200, 32);
      for (let x = 4; x < 200; x += 12) line(c, [x, 172, x + 3, 160], '#7fae5c', 3);
      circ(c, 160, 152, 20, '#d9452b');
      line(c, [160, 132, 164, 122], '#6e4a2a', 3);
      ell(c, 172, 126, 8, 4, '#6aa84f', -0.4);
    }
    // Tail curling behind.
    c.strokeStyle = '#c99a8a';
    c.lineWidth = 4;
    c.lineCap = 'round';
    c.beginPath();
    c.moveTo(118, 150);
    c.bezierCurveTo(160, 160, 190, 120, 168, 92);
    c.stroke();
    ell(c, 90, 130, 46, 34, '#9a8a7a');
    ell(c, 84, 144, 30, 18, '#e8ddd0');
    circ(c, 52, 104, 26, '#9a8a7a');
    circ(c, 44, 74, 17, '#9a8a7a');
    circ(c, 44, 74, 10, '#e8b0b0');
    circ(c, 72, 76, 15, '#9a8a7a');
    circ(c, 72, 76, 9, '#e8b0b0');
    circ(c, 28, 112, 5, '#d9788a');
    eye(c, 46, 100, 6);
    line(c, [26, 114, 8, 110], '#6b5e52', 1.5);
    line(c, [26, 116, 8, 120], '#6b5e52', 1.5);
    ell(c, 66, 162, 10, 6, '#c99a8a');
    ell(c, 112, 162, 10, 6, '#c99a8a');
  },
  bullfinch(c, bg) {
    if (bg) {
      branch(c, 184, 176, 300);
      for (const [x, y] of [[40, 40], [250, 50], [270, 140]]) {
        for (let k = 0; k < 5; k++) circ(c, x + Math.cos(k * 1.26) * 8, y + Math.sin(k * 1.26) * 8, 7, '#f6a5c6');
        circ(c, x, y, 4, '#f5c842');
      }
    }
    line(c, [138, 150, 134, 176], '#4a3a30', 4);
    line(c, [160, 150, 164, 176], '#4a3a30', 4);
    poly(c, [200, 100, 268, 84, 262, 116, 206, 126], '#2a2a2e');
    ell(c, 150, 112, 66, 50, '#8c8a90');
    ell(c, 128, 126, 48, 40, '#e57373');
    ell(c, 176, 104, 46, 26, '#2a2a2e', 0.2);
    line(c, [150, 112, 206, 106], '#f0f0f0', 6);
    circ(c, 100, 74, 34, '#8c8a90');
    ell(c, 104, 56, 32, 20, '#1d1a1e');
    ell(c, 92, 92, 22, 16, '#e57373');
    poly(c, [70, 72, 52, 80, 70, 88], '#2a2a2e');
    eye(c, 88, 70, 6);
  },
  stagbeetle(c, bg) {
    if (bg) {
      ell(c, 100, 110, 86, 70, '#8fb46a', 0.3);
      for (const [x, y] of [[30, 60], [170, 70], [40, 160], [165, 160]]) circ(c, x, y, 18, '#8fb46a');
    }
    for (const s of [-1, 1]) {
      for (const k of [0, 1, 2]) line(c, [100 + s * 24, 104 + k * 22, 100 + s * 56, 96 + k * 30, 100 + s * 66, 112 + k * 30], '#2a1a12', 5);
      // Antler-like jaws.
      line(c, [100 + s * 10, 52, 100 + s * 30, 28, 100 + s * 22, 6], '#7a3a1e', 8);
      line(c, [100 + s * 26, 24, 100 + s * 12, 18], '#7a3a1e', 5);
      line(c, [100 + s * 18, 56, 100 + s * 44, 50], '#2a1a12', 3);
    }
    ell(c, 100, 66, 30, 20, '#3a2418');
    ell(c, 100, 88, 34, 16, '#2a1a12');
    ell(c, 100, 136, 40, 50, '#7a3a1e');
    line(c, [100, 90, 100, 184], '#3a2418', 3);
    ell(c, 84, 116, 10, 20, 'rgba(255,220,190,0.3)', 0.2);
  },
  frog(c, bg) {
    if (bg) {
      c.fillStyle = '#9fc7dd';
      c.fillRect(0, 150, 200, 50);
      ell(c, 100, 168, 90, 22, '#6aa84f');
      poly(c, [100, 168, 190, 150, 190, 186], '#9fc7dd');
    }
    // A bright tree frog with a dark outline, so it stands out from the grass.
    const shapes = (grow: number, leg: string, body: string, belly: string | null) => {
      for (const s of [-1, 1]) {
        ell(c, 100 + s * 52, 150, 30 + grow, 16 + grow, leg, s * 0.3);
        ell(c, 100 + s * 74, 162, 16 + grow, 6 + grow, leg);
      }
      ell(c, 100, 120, 62 + grow, 48 + grow, body);
      for (const s of [-1, 1]) {
        ell(c, 100 + s * 30, 158, 9 + grow, 16 + grow, leg);
        circ(c, 100 + s * 32, 78, 20 + grow, body);
      }
      if (belly) ell(c, 100, 140, 40, 24, belly);
    };
    shapes(6, '#1f4a17', '#1f4a17', null);
    shapes(0, '#62b832', '#86d94a', '#f6f7c9');
    for (const s of [-1, 1]) {
      circ(c, 100 + s * 32, 76, 13, '#ffe066');
      eye(c, 100 + s * 32, 76, 8);
      // Orange toe pads.
      circ(c, 100 + s * 86, 164, 5, '#f29a3a');
      circ(c, 100 + s * 36, 172, 5, '#f29a3a');
    }
    c.strokeStyle = '#2f6a1f';
    c.lineWidth = 4;
    c.beginPath();
    c.arc(100, 100, 34, 0.25 * Math.PI, 0.75 * Math.PI);
    c.stroke();
    circ(c, 70, 122, 5, '#5aa82e');
    circ(c, 128, 112, 6, '#5aa82e');
  },
  woodpecker(c, bg) {
    if (bg) {
      c.fillStyle = '#7a4a34';
      c.fillRect(190, 0, 70, 200);
      for (let y = 10; y < 200; y += 26) line(c, [196, y, 214, y + 10, 232, y + 4, 254, y + 14], '#5e3826', 3);
    }
    // Clinging upright to the trunk on the right, tail braced against it.
    poly(c, [176, 150, 200, 198, 186, 198, 164, 156], '#1d1a1e');
    ell(c, 150, 110, 40, 62, '#1d1a1e', 0.15);
    ell(c, 136, 116, 24, 46, '#f3efe6', 0.15);
    ell(c, 150, 162, 16, 12, '#d8343a');
    for (const k of [0, 1, 2]) ell(c, 164 + k * 4, 96 + k * 22, 8, 5, '#f3efe6', 0.4);
    circ(c, 134, 52, 28, '#1d1a1e');
    ell(c, 126, 58, 18, 14, '#f3efe6');
    ell(c, 154, 40, 12, 10, '#d8343a');
    poly(c, [110, 48, 64, 56, 110, 60], '#3a3a3e');
    eye(c, 126, 46, 5);
    line(c, [170, 140, 194, 146], '#4a4a4e', 4);
    line(c, [168, 84, 194, 80], '#4a4a4e', 4);
  },
  ringdove(c, bg) {
    if (bg) {
      // An olive branch with slender silver-green leaves and a few dark olives.
      line(c, [0, 176, 300, 166], '#857b6c', 13);
      line(c, [230, 168, 268, 140], '#857b6c', 5);
      for (const [x, y, a] of [[20, 160, -0.5], [56, 186, 0.4], [250, 132, -0.8], [276, 150, 0.3], [212, 186, 0.5], [286, 182, -0.3]]) {
        ell(c, x, y, 22, 6, '#8f9c7c', a);
        ell(c, x + 2, y + 2, 18, 3, '#c9d0bb', a);
      }
      for (const [x, y] of [[238, 188], [252, 192], [70, 192]]) ell(c, x, y, 6, 8, '#3f3046');
    }
    // Perched facing left, tail out to the right.
    line(c, [142, 150, 136, 172], '#c98a8a', 4);
    line(c, [166, 150, 170, 170], '#c98a8a', 4);
    poly(c, [206, 104, 284, 94, 282, 122, 208, 128], '#a59d94');
    line(c, [270, 98, 272, 120], '#f1eee8', 5);
    ell(c, 156, 114, 68, 44, '#bdb5ac');
    ell(c, 128, 120, 44, 34, '#d8c3c0');
    ell(c, 178, 104, 50, 24, '#a59d94', 0.15);
    for (const k of [0, 1, 2]) ell(c, 186 + k * 14, 112 + k * 2, 8, 4, '#6f6860', 0.2);
    circ(c, 98, 72, 28, '#c8c0b8');
    // The black half-ring around the neck that gives it its name.
    c.strokeStyle = '#1d1a17';
    c.lineWidth = 5;
    c.lineCap = 'round';
    c.beginPath();
    c.arc(102, 78, 24, 0.15 * Math.PI, 0.55 * Math.PI);
    c.stroke();
    poly(c, [72, 70, 56, 76, 72, 80], '#4a4a4e');
    circ(c, 88, 66, 7.5, '#c7524a');
    eye(c, 88, 66, 5);
  },
  hummingbird(c, bg) {
    if (bg) {
      // Feathery mimosa leaves and pink powder-puff flowers.
      line(c, [10, 190, 120, 150], '#6d8a4a', 3);
      for (let k = 1; k < 10; k++) {
        const x = 10 + k * 11;
        const y = 190 - k * 4;
        ell(c, x, y - 6, 2.5, 6, '#7fae55', 0.3);
        ell(c, x, y + 6, 2.5, 6, '#7fae55', -0.3);
      }
      for (const [x, y, r] of [[52, 56, 26], [160, 168, 22], [176, 40, 16]]) {
        for (let k = 0; k < 28; k++) {
          const a = (k / 28) * Math.PI * 2;
          line(c, [x, y, x + Math.cos(a) * r, y + Math.sin(a) * r], '#f28cb8', 2);
          circ(c, x + Math.cos(a) * r, y + Math.sin(a) * r, 2.2, '#fbd0e2');
        }
        circ(c, x, y, r * 0.3, '#e86fa3');
      }
    }
    // Hovering, beak to the flower on the left, wings a blur above the back.
    ell(c, 128, 70, 46, 18, 'rgba(220,235,240,0.75)', -0.9);
    ell(c, 140, 76, 40, 14, 'rgba(200,220,230,0.6)', -0.6);
    poly(c, [150, 130, 186, 170, 170, 176, 140, 140], '#3f6b4a');
    ell(c, 128, 110, 34, 22, '#4f9a5e', 0.6);
    ell(c, 118, 122, 22, 13, '#e9eee0', 0.6);
    circ(c, 98, 86, 17, '#4f9a5e');
    ell(c, 102, 102, 13, 9, '#d8344a', 0.3);
    line(c, [86, 84, 44, 72], '#2a2a2e', 3);
    eye(c, 94, 82, 4);
  },
};

/** Draw an animal into a w×h area at the origin of `c`. */
export function drawAnimal(c: Ctx, id: AnimalId, w: number, h: number, background: boolean) {
  const a = ANIMAL_BY_ID[id];
  c.save();
  if (background) {
    c.fillStyle = a.bg;
    c.fillRect(0, 0, w, h);
  }
  c.scale(w / a.art[0], h / a.art[1]);
  ART[id](c, background);
  c.restore();
}

/** A rendered picture of the animal, `w` CSS pixels wide. */
export function animalCanvas(id: AnimalId, w: number, background: boolean, dpr = Math.min(window.devicePixelRatio || 1, 2.5)): HTMLCanvasElement {
  const a = ANIMAL_BY_ID[id];
  const h = (w * a.art[1]) / a.art[0];
  const cv = document.createElement('canvas');
  cv.width = Math.round(w * dpr);
  cv.height = Math.round(h * dpr);
  const c = cv.getContext('2d')!;
  c.scale(dpr, dpr);
  drawAnimal(c, id, w, h, background);
  return cv;
}
