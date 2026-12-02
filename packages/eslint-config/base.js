import js from '@eslint/js';
import tseslint from 'typescript-eslint';

/**
 * 모든 패키지 공통 규칙.
 * - process.env 직접 접근 금지: 환경변수는 반드시 검증된 `env` 객체(src/config/env.ts)를 통해 읽는다.
 */
export default tseslint.config(
  { ignores: ['**/dist/**', '**/build/**', '**/generated/**', '**/.turbo/**', '**/coverage/**'] },
  js.configs.recommended,
  ...tseslint.configs.recommended,
  {
    rules: {
      'no-restricted-properties': [
        'error',
        {
          object: 'process',
          property: 'env',
          message:
            'process.env를 직접 읽지 마세요. 검증된 env 객체(src/config/env.ts)를 import 하세요.',
        },
      ],
      '@typescript-eslint/consistent-type-imports': 'error',
      '@typescript-eslint/no-unused-vars': ['error', { argsIgnorePattern: '^_' }],
    },
  },
  {
    // 환경변수 로딩/검증 지점에서만 process.env 접근 허용
    files: ['**/src/config/**', '**/*.config.{js,ts,mjs,cjs}', '**/*.test.ts'],
    rules: { 'no-restricted-properties': 'off' },
  },
);
