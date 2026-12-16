// Node 24, sharp 0.35.6. 원본 픽셀을 유지하고 빈 가장자리와 이웃 통만 분리한다.
import sharp from 'sharp';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { resolve } from 'node:path';

const root = import.meta.dirname;
const dest = resolve(root, 'sprites');
mkdirSync(dest, { recursive: true });
const hash = bytes => createHash('sha256').update(bytes).digest('hex');
const files = {}, sources = {};
// 각 칸의 실제 원화 경계에 투명 여백이 2~4픽셀 남도록 자른다.
const sheets = [
  ['counter', 'sticks skin chicken leek', [49, 493, 936, 1380], 115, 346, 670],
  ['pairs', 'pepper cartilage breast liver', [48, 492, 934, 1379], 113, 349, 670],
  ['wings', 'wing wingReverse', [92, 679], 95, 480, 977],
  ['wide', 'heart gizzard tender mince', [10, 545, 1080, 1615], 78, 514, 571],
  ['roll', 'neck tail shiso', [31, 745, 1460], 86, 686, 569],
  ['garden', 'onion-slim eggplant-slim chicken-slim okra-slim tomato-slim', [58, 401, 742, 1081, 1423], 112, 291, 663],
];

for (const [sheet, cuts, starts, top, width, height] of sheets) {
  const source = sheet + '.png';
  const input = readFileSync(resolve(root, 'source', source));
  const info = await sharp(input).metadata();
  sources[source] = { width: info.width, height: info.height, sha256: hash(input) };
  for (const [i, key] of cuts.split(' ').entries()) {
    const rect = { left: starts[i], top, width, height };
    const bytes = await sharp(input).extract(rect).png({ compressionLevel: 9 }).toBuffer();
    const file = 'bin-' + key + '-r1-b1.png';
    const { data, info } = await sharp(bytes).raw().toBuffer({ resolveWithObject: true });
    if (info.channels !== 4 || info.depth !== 'uchar') throw Error(file);
    let x0 = width, x1 = -1, y0 = height, y1 = -1;
    for (let y = 0; y < height; y++) {
      for (let x = 0; x < width; x++) {
        if (data[(y * width + x) * 4 + 3] < 64) continue;
        x0 = Math.min(x0, x); x1 = Math.max(x1, x);
        y0 = Math.min(y0, y); y1 = Math.max(y1, y);
      }
    }
    if (x0 >= x1 || y0 >= y1 || !x0 || !y0 || x1 === width - 1 || y1 === height - 1) throw Error(file);
    files[file] = { source, ...rect, bounds: [x0, y0, x1, y1], sha256: hash(bytes) };
    writeFileSync(resolve(dest, file), bytes);
  }
}
const index = { status: 'review', format: 'sRGB RGBA8', anchor: [0.5, 0.87], sources, files };
writeFileSync(resolve(root, 'index.json'), JSON.stringify(index, null, 2) + '\n');
console.log(Object.keys(files).length + '개 재료통 분리 완료');
