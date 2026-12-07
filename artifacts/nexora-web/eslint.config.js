import tseslint from 'typescript-eslint';
import react from '@nexora/eslint-config/react';
import node from '@nexora/eslint-config/node';

export default tseslint.config(...react, {
  // vite.config.ts 는 Node에서 실행된다
  files: ['vite.config.ts'],
  languageOptions: node.at(-1)?.languageOptions,
});
