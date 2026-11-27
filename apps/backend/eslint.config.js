
import js from '@eslint/js';
import tseslint from 'typescript-eslint';

export default tseslint.config(
  {
    ignores: [
      'node_modules/**',
      'dist/**',
      'coverage/**',
      'eslint.config.js',
    ],
  },

  {
    files: ['src/**/*.ts'],

    extends: [
      js.configs.recommended,
      ...tseslint.configs.recommendedTypeChecked,
    ],

    languageOptions: {
      parserOptions: {
        projectService: {
          allowDefaultProject: [
            'src/*.test.ts',
            'src/*.spec.ts',
          ],
        },
        tsconfigRootDir: import.meta.dirname,
      },
    },

    rules: {
      'no-console': 'off',

      '@typescript-eslint/no-explicit-any': 'error',

      '@typescript-eslint/no-unused-vars': [
        'error',
        {
          argsIgnorePattern: '^_',
          varsIgnorePattern: '^_',
          caughtErrorsIgnorePattern: '^_',
        },
      ],

      '@typescript-eslint/no-floating-promises': 'error',

      '@typescript-eslint/no-misused-promises': 'error',

      '@typescript-eslint/consistent-type-imports': [
        'error',
        {
          prefer: 'type-imports',
        },
      ],
    },
  },

  {
    files: [
      'src/**/*.test.ts',
      'src/**/*.spec.ts',
    ],
    extends: [tseslint.configs.disableTypeChecked],
  },
);
