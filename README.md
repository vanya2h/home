# Vanya2h's Home Page

Welcome to the source code of my page. Hope it helps.

## Prerequisites

- Node.js >= 22
- pnpm 10.32.1+

## Getting Started

```bash
corepack pnpm install
pnpm dev
```

## Fonts

The site uses Suisse Intl, a licensed font that is not in this repo. Without it, `pnpm dev` and `pnpm build` still work
and text falls back to Helvetica Neue or Arial. To use it locally, put the files listed in `scripts/suisse-intl.sha256`
in `public/fonts/suisse-intl/`, which git ignores. The Docker build downloads them from a private bucket and fails if it
can't.

## Scripts

| Script        | Command            | Description                  |
| ------------- | ------------------ | ---------------------------- |
| `dev`         | `pnpm dev`         | Start the development server |
| `build`       | `pnpm build`       | Build for production         |
| `start`       | `pnpm start`       | Start the production server  |
| `check-types` | `pnpm check-types` | Run TypeScript type checking |
| `lint`        | `pnpm lint`        | Run ESLint                   |
| `lint:fix`    | `pnpm lint:fix`    | Run ESLint with auto-fix     |
| `typegen`     | `pnpm typegen`     | Generate React Router types  |
| `sort-pkg`    | `pnpm sort-pkg`    | Sort package.json keys       |
