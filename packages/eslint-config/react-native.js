import tseslint from 'typescript-eslint';
import base from './base.js';
import { rtlStyleRule } from './rtl.js';

export default tseslint.config(...base, {
  rules: { ...rtlStyleRule },
});
