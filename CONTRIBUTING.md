# Contributing

Thanks for your interest in QuoteFlow.

## Setup

```bash
npm install
npm run seed
npm run dev
```

## Before you open a pull request

```bash
npm run format
npm run check   # lint + typecheck + tests
```

## Guidelines

- **Business rules go in `packages/core`**, with unit tests. The server and the web app should call them, not re-implement them.
- **Money is integer cents.** Never store or add up rand amounts as floats.
- **New API behaviour needs an API test** in `server/test`, using the `setup()` helper.
- **Schema changes are new migrations** appended to `MIGRATIONS` in `server/src/db.ts`. Never edit a migration that has already shipped.
- Server code runs through Node's type stripping, so use only erasable TypeScript: no `enum`, no `namespace`, no constructor parameter properties. Write relative imports with the `.ts` extension.
- Keep commits small, with messages that say _why_.
