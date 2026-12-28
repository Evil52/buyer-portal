import parser from '@typescript-eslint/parser'
import ts from '@typescript-eslint/eslint-plugin'

export default [{
  files: ['src/**/*.{ts,tsx}', 'tests/**/*.ts'],
  languageOptions: { parser },
  plugins: { '@typescript-eslint': ts },
  rules: {
    ...ts.configs.recommended.rules,
    'no-debugger': 'error',
    'no-constant-condition': 'error',
    'no-unreachable': 'error',
    'eqeqeq': 'error',
  },
}]
