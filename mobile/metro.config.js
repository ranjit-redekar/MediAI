// The app shares the web app's data, types and data contexts from ../src.
// Two rules make that work:
// 1. Bare imports from ../src ('react', '@supabase/supabase-js') resolve from
//    mobile/node_modules, so there's one React, not the web's copy beside ours.
// 2. The three browser-bound web modules are swapped for native versions with
//    the same exports.
const path = require('path');
const { getDefaultConfig } = require('expo/metro-config');

const config = getDefaultConfig(__dirname);
const sharedSrc = path.resolve(__dirname, '../src');

const NATIVE_SWAPS = {
  'lib/supabase': 'src/lib/supabase.ts',
  'context/SessionContext': 'src/context/SessionContext.tsx',
  'context/ToastContext': 'src/context/ToastContext.tsx',
};

// Journey data imports the same drug safety rules as the drafting function.
config.watchFolders = [...config.watchFolders, sharedSrc, path.resolve(__dirname, '../supabase/functions/_shared')];

const resolveDefault = config.resolver.resolveRequest;
config.resolver.resolveRequest = (context, moduleName, platform) => {
  const resolve = resolveDefault ?? context.resolveRequest;
  if (context.originModulePath.startsWith(sharedSrc + path.sep)) {
    if (moduleName.startsWith('.')) {
      const target = path.relative(sharedSrc, path.resolve(path.dirname(context.originModulePath), moduleName));
      const swap = NATIVE_SWAPS[target.split(path.sep).join('/')];
      if (swap) return { type: 'sourceFile', filePath: path.resolve(__dirname, swap) };
    } else {
      return resolve({ ...context, originModulePath: path.resolve(__dirname, 'package.json') }, moduleName, platform);
    }
  }
  return resolve(context, moduleName, platform);
};

module.exports = config;
