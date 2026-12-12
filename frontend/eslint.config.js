import tseslint from 'typescript-eslint';

export default tseslint.config(
  { ignores: ['dist/**', 'shots/**', 'test-results/**'] },
  {
    files: ['**/*.{ts,tsx}'],
    extends: [tseslint.configs.recommended],
  },
);
