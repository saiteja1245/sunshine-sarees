# Sunshine Sarees

[Visit the store](https://sunshinesarees.in) · [Frontend](frontend/) · [Backend](backend/) · [Database](database/) · [Development](development/)

## Where to make changes

| What you want to change | Where to start |
| --- | --- |
| Homepage, collections and product pages | [Page layout](frontend/index.html), [store logic](frontend/store.js), [styles](frontend/store.css) |
| Customer accounts, orders and returns | [Account pages](frontend/account.js), [return forms](frontend/returns.js), [returns service](backend/returns.js) |
| Catalogue, product images and films | [Catalogue data](frontend/data/), [media](frontend/media/) |
| Admin dashboard | [Dashboard screens](frontend/admin/), [admin service](backend/admin.js) |
| Shopping, checkout and payments | [Request handler](backend/index.js), [shopping service](backend/shopping.js) |
| Email templates and delivery updates | [Order emails](backend/order-email.js), [notifications](backend/notifications.js) |
| Styling studio and virtual try-on | [Studio](frontend/studio.js), [photo preview](frontend/portrait.js), [generation service](backend/try-on.js) |
| Database tables and schema changes | [Numbered SQL migrations](database/) |
| Builds and quality checks | [Build scripts](development/build/), [automated tests](development/tests/) |

The [optional portrait assets](development/optional/portrait/) are kept separate from the deployed storefront.

## Build and test

Use Node.js 24 with npm. The scripts use built-in Node.js modules and require no package installation.

Run `npm test` from the repository root to build and run the tests. The tests use local fixtures and in-memory databases.

Run `npm run build` for a build only. The build refreshes the filter and stock indexes from the catalogue, copies the frontend to `dist/client/`, bundles the backend into `dist/server/index.js`, copies the SQL migrations to `drizzle/`, and restores [the hosting configuration](development/hosting/hosting.json) at `.openai/hosting.json`. Git ignores these generated copies. Make edits in the source folders linked above.

The build runs locally. It does not publish the website or apply database migrations. The hosted site supplies the database, media storage and service credentials. Keep secrets and customer data out of Git.
