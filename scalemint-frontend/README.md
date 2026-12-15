# React + TypeScript + Vite

For ScaleMint production builds, set `VITE_PUBLIC_SITE_URL` to the live homepage origin in the build environment. Vite uses it to generate the homepage canonical URL and sitemap. Submit the generated `/sitemap.xml` in Google Search Console after deployment.

## Collection API queries

All collection GET endpoints return an object containing `items`, `page`, `size`, `total`, and `totalPages`, even when called without query parameters. The default is page 0 with 25 items. Use `page` (zero-based), `size` (1–100), `q`, `filter.<field>`, and `sort=<field>,asc|desc` to customize the result. Search matches response values case-insensitively. Filters match scalar response fields exactly, ignoring case. Existing list services apply these options after checking permissions and loading the records. CRM screens that need full lists fetch all pages explicitly.

The admin-only `GET /api/inquiries` always returns a page. It queries PostgreSQL directly and accepts `q`, `filter.service`, `filter.from` (inclusive ISO timestamp), `filter.to` (exclusive ISO timestamp), and `sort` for `createdAt`, `name`, `business`, `email`, or `service`. The public `POST /api/inquiries` accepts a submission and returns HTTP 201 once saved.

`GET /api/workspaces/{workspaceId}/leads` also queries PostgreSQL directly. Pass `q` (or `search`) for name, email, phone, or campaign name, plus optional `filter.stage`, `filter.source`, `filter.campaignId`, and `filter.qualityFlag`. Sorting supports `createdAt`, `name`, `stage`, `source`, `dealValue`, and `qualityFlag`. The Leads screen requests one page at a time.

This template provides a minimal setup to get React working in Vite with HMR and some Oxlint rules.

Currently, two official plugins are available:

- [@vitejs/plugin-react](https://github.com/vitejs/vite-plugin-react/blob/main/packages/plugin-react) uses [Oxc](https://oxc.rs)
- [@vitejs/plugin-react-swc](https://github.com/vitejs/vite-plugin-react/blob/main/packages/plugin-react-swc) uses [SWC](https://swc.rs/)

## React Compiler

The React Compiler is not enabled on this template because of its impact on dev & build performances. To add it, see [this documentation](https://react.dev/learn/react-compiler/installation).

## Expanding the Oxlint configuration

If you are developing a production application, we recommend enabling type-aware lint rules by installing `oxlint-tsgolint` and editing `.oxlintrc.json`:

```json
{
  "$schema": "./node_modules/oxlint/configuration_schema.json",
  "plugins": ["react", "typescript", "oxc"],
  "options": {
    "typeAware": true
  },
  "rules": {
    "react/rules-of-hooks": "error",
    "react/only-export-components": ["warn", { "allowConstantExport": true }]
  }
}
```

See the [Oxlint rules documentation](https://oxc.rs/docs/guide/usage/linter/rules) for the full list of rules and categories.
