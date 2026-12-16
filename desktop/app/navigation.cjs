const path = require('node:path');

function internal(url) {
  return url.protocol === 'mediai:' && url.host === 'app' && !url.username && !url.password;
}

// Serve only the Vite output. Route refreshes use the same index as the web app.
function resolveAsset(raw, root) {
  const url = new URL(raw);
  if (!internal(url)) return null;
  const pathname = decodeURIComponent(url.pathname);
  if (/[\\:\0]/.test(pathname) || pathname.split('/').includes('..')) return null;
  const file = path.resolve(root, '.' + pathname);
  if (!file.startsWith(root + path.sep) && file !== root) return null;
  if (pathname.startsWith('/assets/') || pathname === '/vite.svg') return file;
  return path.join(root, 'index.html');
}

function destination(raw) {
  const url = new URL(raw);
  if (internal(url)) return 'app';
  if (url.protocol === 'https:' && !url.username && !url.password) return 'browser';
  if (url.protocol === 'mailto:' || url.protocol === 'tel:') return 'contact';
  return 'blocked';
}
module.exports = { resolveAsset, destination };
