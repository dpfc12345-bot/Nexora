import globals from 'globals';
import tseslint from 'typescript-eslint';
import base from './base.js';
import { rtlStyleRule } from './rtl.js';

export default tseslint.config(...base, {
  languageOptions: { globals: { ...globals.browser } },
  rules: { ...rtlStyleRule },
});
