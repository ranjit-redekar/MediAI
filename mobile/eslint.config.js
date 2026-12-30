const { fixupConfigRules } = require('@eslint/compat');
const { defineConfig } = require('eslint/config');
const expoConfig = require('eslint-config-expo/flat');

// Expo SDK 58 still uses React and import rules written for the ESLint 9 API.
module.exports = defineConfig([...fixupConfigRules(expoConfig), { ignores: ['dist/*'] }]);
