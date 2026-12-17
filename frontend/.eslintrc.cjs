module.exports = {
  root: true,
  env: { browser: true, es2022: true },
  extends: [
    'eslint:recommended',
    'plugin:react/recommended',
    'plugin:react/jsx-runtime',
    'plugin:react-hooks/recommended',
  ],
  ignorePatterns: ['dist', 'node_modules', '.eslintrc.cjs'],
  parserOptions: { ecmaVersion: 'latest', sourceType: 'module', ecmaFeatures: { jsx: true } },
  settings: { react: { version: '18.2' } },
  plugins: ['react-refresh'],
  rules: {
    'react/prop-types': 'off',
    // Plain apostrophes in text are fine; fast-refresh hints are a dev convenience, not a bug
    'react/no-unescaped-entities': 'off',
    'react-refresh/only-export-components': 'off',
  },
  overrides: [
    { files: ['*.config.js', 'vite.config.*', 'tailwind.config.js', 'postcss.config.js'], env: { node: true } },
  ],
}
