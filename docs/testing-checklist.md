# Animal Care: release verification

Release verification ran locally against PostgreSQL 17.12, the project's Express API, and the static preview at port 5501. Temporary smoke-test accounts and orders were removed after each run; the seeded catalog was restored to 10 products and 4 categories.

| Area | Check | Result |
| --- | --- | --- |
| Build | `npm run build` checks backend/frontend JavaScript syntax and required files | Passed |
| Database | Fresh database bootstrap, repeat startup, schema/table creation | Passed; second startup preserved existing stock |
| Seed | Catalog loaded without duplicates | Passed; 10 products, 4 categories |
| Media | Request every seeded product image from the preview server | Passed; all 10 returned HTTP 200 |
| Catalog | `GET /api/categories`, product listing, and category filter | Passed |
| Registration | Register, login, reject invalid password | Passed |
| Pet profiles | Create and read a user's pet | Passed |
| Cart | Add product, change quantity, remove product | Passed |
| Stock | Reject add-to-cart for a product with zero stock | Passed; API returned 409 |
| Checkout | Reject empty cart; create an order, show order history, empty converted cart | Passed |
| Admin access | Anonymous request returned 401; customer request returned 403 | Passed |
| Admin catalog | Read admin lists; create and update a category and product | Passed |
| Admin orders | Change order from `pending` to `confirmed` | Passed |
| CORS | Request from the allowed local frontend origin | Passed |
| Preview files | Store, admin page, JavaScript, CSS, logo, and product images | Passed; HTTP 200 |

## Not verified in this environment

- Pixel-by-pixel review and browser-console capture were unavailable because no controllable browser surface was attached to this chat. The HTML, scripts, styles, routes, and image responses were checked over HTTP.
- The deployed Render service has not been created: this workspace has no Render account/API credential. `render.yaml` is ready for a one-time Blueprint connection by a repository owner.
- Final checks must be repeated against the deployed URL after Render finishes provisioning. The free preview database is temporary; see `README.md` before using it for more than a short demonstration.
- Online payment, real SOS delivery, AI food-label analysis, AR/3D, Mystery Box, health calendar, and loyalty points are outside the current implementation.
