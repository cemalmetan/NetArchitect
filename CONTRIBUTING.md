# Contributing to NetArchitect

Thanks for your interest in improving NetArchitect! Bug reports, ideas, translations, catalog
products and code are all welcome.

## Ways to help

- **Ask a question** or share how you use NetArchitect in
  [Discussions](https://github.com/cemalmetan/NetArchitect/discussions).
- **Report a bug** or **suggest a feature** with the issue templates.
- **Add products to the catalog** — see [Adding products to the catalog](README.md#adding-products-to-the-catalog).
- **Improve translations** in `resources/js/locales/en.json` and `tr.json` (keep both files in sync).
- **Fix an issue** — comment on it first so work is not duplicated.

Security problems should **not** be reported in public issues; see [SECURITY.md](SECURITY.md).

## Development setup

Follow [Installation](README.md#installation), then run the front end with hot reload:

```bash
npm run dev            # Vite dev server; open the app through Apache or `php artisan serve`
```

Docker users can start everything with `docker compose up` (see [Docker](README.md#docker)).

## Before you open a pull request

Run the same checks as CI:

```bash
php artisan test       # back-end feature tests (SQLite in memory, no MySQL needed)
vendor/bin/pint --test # PHP code style (run `vendor/bin/pint` to fix)
npm test               # front-end unit tests (Vitest)
npx tsc -b             # type check
npm run lint           # oxlint
npm run build          # production build
```

## Guidelines

- Keep pull requests focused: one feature or fix per PR.
- Add or update tests for behavior changes (`tests/Feature` for the API, `tests/js` for front-end
  helpers).
- Every user-visible text goes through i18n — add the key to **both** `en.json` and `tr.json`.
- Commit messages, code comments and documentation are written in **English**.
- Update the [README](README.md) features list and [CHANGELOG](CHANGELOG.md) when you add or change
  a feature.
- Do not commit `.env`, credentials, uploaded files or build output.

By contributing you agree that your contributions are licensed under the [MIT License](LICENSE) and
that you will follow the [Code of Conduct](CODE_OF_CONDUCT.md).
