import js from '@eslint/js';
import globals from 'globals';
import tseslint from 'typescript-eslint';
import prettierConfig from 'eslint-config-prettier';

export default tseslint.config(
  // Never lint generated or built output — Prisma's client is not our code.
  { ignores: ['dist/**', 'src/generated/**', 'eslint.config.mjs'] },

  js.configs.recommended,

  /**
   * "TypeChecked" means the linter loads the actual TypeScript program instead
   * of only parsing syntax. That costs a second or two but buys rules that need
   * type information — most importantly `no-floating-promises`, which catches a
   * forgotten `await` on a database call. That bug is invisible to a
   * syntax-only linter and to the type checker alike.
   */
  ...tseslint.configs.recommendedTypeChecked,

  {
    languageOptions: {
      globals: globals.node,
      parserOptions: {
        // Resolves each file against the nearest tsconfig automatically.
        // prisma7.config.ts sits outside tsconfig's `include` (it is tooling,
        // not application source), so it is linted without type information.
        projectService: { allowDefaultProject: ['prisma7.config.ts', 'jest.config.js'] },
        tsconfigRootDir: import.meta.dirname,
      },
    },
    rules: {
      // Unused args are fine when prefixed with _ — Express error handlers must
      // declare four parameters even when `next` is never called.
      '@typescript-eslint/no-unused-vars': [
        'error',
        { argsIgnorePattern: '^_', varsIgnorePattern: '^_' },
      ],
    },
  },

  {
    files: ['jest.config.js'],
    languageOptions: { sourceType: 'commonjs' },
  },

  {
    files: ['tests/**/*.ts'],
    rules: {
      /**
       * supertest types every response body as `any`. In application code that
       * would be a hole; in a test, reading `res.body.board.id` and asserting on
       * it IS the type check — the expectation fails loudly if the shape is
       * wrong. Typing every response by hand would add ceremony, not safety.
       */
      '@typescript-eslint/no-unsafe-member-access': 'off',
      '@typescript-eslint/no-unsafe-assignment': 'off',
      '@typescript-eslint/no-unsafe-argument': 'off',
      // `expect(x!.y)` right after `expect(x).not.toBeNull()` is idiomatic Jest.
      '@typescript-eslint/no-non-null-assertion': 'off',
    },
  },

  /**
   * MUST stay last: it switches off every ESLint rule that would fight with
   * Prettier over formatting. Division of labour — Prettier decides how the
   * code looks, ESLint decides whether it is correct.
   */
  prettierConfig,
);
