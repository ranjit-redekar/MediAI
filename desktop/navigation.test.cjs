const test = require('node:test');
const assert = require('node:assert/strict');
const path = require('node:path');
const { resolveAsset, destination } = require('./app/navigation.cjs');
const root = path.resolve('desktop/app/renderer');
test('routes and assets stay within the packaged renderer', () => {
  assert.equal(resolveAsset('mediai://app/settings?tab=connections', root), path.join(root, 'index.html'));
  assert.equal(resolveAsset('mediai://app/assets/app.js?v=1', root), path.join(root, 'assets/app.js'));
  for (const url of [
    'mediai://other/assets/app.js',
    'mediai://app/assets/..%2f..%2fmain.cjs',
    'mediai://app/assets/%5csecret',
    'file:///tmp/app.js',
  ])
    assert.equal(resolveAsset(url, root), null);
});
test('only web and contact links can leave the app', () => {
  assert.equal(destination('mediai://app/login'), 'app');
  assert.equal(destination('https://ehr.example.org/'), 'browser');
  assert.equal(destination('mailto:sample@example.org'), 'contact');
  for (const url of [
    'file:///tmp',
    'javascript:void(0)',
    'data:text/html,test',
    'https://me:pass@example.org/',
  ])
    assert.equal(destination(url), 'blocked');
});
