// Custom ledger/claim-sheet icon for tw-traffic-settle.
import { deflateSync, crc32 } from 'node:zlib';
import { mkdirSync, writeFileSync } from 'node:fs';

function number(n) {
  const b = Buffer.alloc(4);
  b.writeUInt32BE(n);
  return b;
}

function chunk(type, data) {
  const input = Buffer.concat([Buffer.from(type), data]);
  return Buffer.concat([number(data.length), input, number(crc32(input))]);
}

function insideRoundedRect(x, y, left, top, right, bottom, r) {
  if (x < left || x > right || y < top || y > bottom) return false;
  const cx = Math.max(left + r, Math.min(right - r, x));
  const cy = Math.max(top + r, Math.min(bottom - r, y));
  const dx = x - cx;
  const dy = y - cy;
  return dx * dx + dy * dy <= r * r;
}

mkdirSync('icons', { recursive: true });
for (const n of [180, 192, 512]) {
  const data = Buffer.alloc((n * 3 + 1) * n);
  const bg = 0x345747;
  const paper = 0xf5f3ec;
  const ink = 0x345747;
  const fold = 0xd9d5c7;

  const docL = n * 0.25;
  const docR = n * 0.75;
  const docT = n * 0.17;
  const docB = n * 0.83;
  const r = n * 0.055;
  const foldSize = n * 0.14;

  for (let y = 0; y < n; y++) {
    for (let x = 0; x < n; x++) {
      const px = x + 0.5;
      const py = y + 0.5;
      let color = bg;

      const inDoc = insideRoundedRect(px, py, docL, docT, docR, docB, r);
      const inCornerCut = px > docR - foldSize && py < docT + foldSize && (px - (docR - foldSize)) > (py - docT);

      if (inDoc && !inCornerCut) {
        color = paper;
        // Folded corner triangle
        if (px >= docR - foldSize && py <= docT + foldSize) {
          color = fold;
        }
        // Ledger lines
        const line1 = Math.abs(py - n * 0.38) < n * 0.022 && px >= n * 0.33 && px <= n * 0.58;
        const line2 = Math.abs(py - n * 0.49) < n * 0.022 && px >= n * 0.33 && px <= n * 0.67;
        const line3 = Math.abs(py - n * 0.60) < n * 0.022 && px >= n * 0.33 && px <= n * 0.67;
        // Total summary bar at bottom of sheet
        const totalLine = Math.abs(py - n * 0.72) < n * 0.028 && px >= n * 0.46 && px <= n * 0.67;
        // Small check mark / seal dot on bottom left
        const sealDx = px - n * 0.37;
        const sealDy = py - n * 0.72;
        const seal = sealDx * sealDx + sealDy * sealDy <= (n * 0.036) * (n * 0.036);

        if (line1 || line2 || line3 || totalLine || seal) {
          color = ink;
        }
      }
      data.writeUIntBE(color, y * (n * 3 + 1) + 1 + x * 3, 3);
    }
  }

  const png = Buffer.concat([
    Buffer.from('89504e470d0a1a0a', 'hex'),
    chunk('IHDR', Buffer.concat([number(n), number(n), Buffer.from([8, 2, 0, 0, 0])])),
    chunk('IDAT', deflateSync(data)),
    chunk('IEND', Buffer.alloc(0))
  ]);
  writeFileSync('icons/app-' + n + '.png', png);
}
