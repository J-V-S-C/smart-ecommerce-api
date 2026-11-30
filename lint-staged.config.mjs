export default () => [
  'biome check --staged --error-on-warnings --no-errors-on-unmatched',
  'bash scripts/check-secrets.sh staged',
  'pnpm db:generate',
  'pnpm test:unit',
];
