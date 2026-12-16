import { Resvg } from '@resvg/resvg-js';
import { mkdirSync, writeFileSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { Brain } from 'lucide-react';

const glyph = renderToStaticMarkup(createElement(Brain, { color: 'white', size: 610, strokeWidth: 1.65 }));
const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1024 1024" width="1024" height="1024">
<defs><linearGradient id="brand" x2="1" y2="1"><stop stop-color="#4338ca"/><stop offset="1" stop-color="#8b5cf6"/></linearGradient></defs>
<rect x="76" y="76" width="872" height="872" rx="206" fill="url(#brand)"/>
<g transform="translate(207 207)">${glyph}</g></svg>`;
const png = (width) => new Resvg(svg, { fitTo: { mode: 'width', value: width } }).render().asPng();
mkdirSync('desktop/build', { recursive: true });
writeFileSync('desktop/app/renderer/desktop.png', png(512));
if (process.platform === 'darwin') {
  const folder = 'desktop/build/MediAI.iconset';
  mkdirSync(folder, { recursive: true });
  for (const size of [16, 32, 128, 256, 512]) {
    writeFileSync(folder + '/icon_' + size + 'x' + size + '.png', png(size));
    writeFileSync(folder + '/icon_' + size + 'x' + size + '@2x.png', png(size * 2));
  }
  execFileSync('iconutil', ['-c', 'icns', folder]);
}
if (process.platform === 'win32') {
  const image = png(256);
  const header = Buffer.from([0, 0, 1, 0, 1, 0, 0, 0, 0, 0, 1, 0, 32, 0, 0, 0, 0, 0, 22, 0, 0, 0]);
  header.writeUInt32LE(image.length, 14);
  writeFileSync('desktop/build/MediAI.ico', Buffer.concat([header, image]));
}
