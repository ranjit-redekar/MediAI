import { packager } from '@electron/packager';
import { readFileSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { resolve } from 'node:path';
import { createHash } from 'node:crypto';

const electronVersion = JSON.parse(
  readFileSync(new URL('./node_modules/electron/package.json', import.meta.url)),
).version;
const zipDir = process.env.ELECTRON_ZIP_DIR;
if (zipDir) {
  const name = 'electron-v' + electronVersion + '-' + process.platform + '-' + process.arch + '.zip';
  const hashes = JSON.parse(readFileSync(new URL('./node_modules/electron/checksums.json', import.meta.url)));
  if (
    createHash('sha256')
      .update(readFileSync(resolve(zipDir, name)))
      .digest('hex') !== hashes[name]
  )
    throw Error('Electron archive checksum mismatch');
}
const outputs = await packager({
  name: 'MediAI',
  appBundleId: 'app.mediai.desktop',
  dir: resolve('desktop/app'),
  out: resolve('desktop/release'),
  electronVersion,
  platform: process.platform,
  arch: process.arch,
  asar: true,
  prune: false,
  overwrite: true,
  icon: process.platform === 'linux' ? undefined : resolve('desktop/build/MediAI'),
  electronZipDir: zipDir,
});
for (const output of outputs) {
  if (process.platform === 'darwin') {
    const bundle = resolve(output, 'MediAI.app');
    execFileSync('codesign', ['--force', '--deep', '--sign', '-', bundle], { stdio: 'inherit' });
    execFileSync('codesign', ['--verify', '--deep', '--strict', bundle], { stdio: 'inherit' });
  }
  console.log('Packaged MediAI in', output);
}
