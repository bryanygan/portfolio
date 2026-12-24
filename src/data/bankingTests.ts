// Counted from the test files while the site is built, so the page can't fall behind them.
const sources = import.meta.glob<string>(['/__tests__/banking/**/*.test.ts', '/__tests__/hooks/*.test.ts'], { query: '?raw', import: 'default', eager: true });
const files = Object.entries(sources).map(([path, code]) => ({ path, tests: code.match(/^\s*it\(/gm)?.length ?? 0 }));
const count = (match: RegExp) => files.filter(f => match.test(f.path)).reduce((sum, f) => sum + f.tests, 0);

export const bankingTests = {
  total: count(/./),
  files: files.length,
  groups: [
    { name: 'Core Banking Logic', tests: count(/banking\/[^/]+$/) },
    { name: 'Integration Tests', tests: count(/integration\//) },
    { name: 'Hook Logic Tests', tests: count(/useBankingSystem\.test/) },
    { name: 'Reactivity Tests', tests: count(/reactivity/) },
  ],
};
