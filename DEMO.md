# Local demo mode

The admin console can run entirely on your machine with seeded dummy data and no
Cavgo gateway, Nexxauth or navigation backend.

```bash
npm install
npm run dev:demo
# open http://localhost:3000
```

`dev:demo` sets `NEXT_PUBLIC_DEMO_MODE=true` plus dummy API URLs. Once enabled:

- `authenticatedFetch`, membership lookup and auth calls are intercepted by
  `lib/demo/`.
- The console signs in automatically as the demo **super admin**. Use the avatar
  menu (top right) to:
  - sign in as the demo **company admin** (Kigali City Buses),
  - switch back to the super admin,
  - reset the demo data.
- `/login` also exposes explicit **Super admin** / **Company admin** demo buttons.
- Signing out persists a “logged out” flag so you are not auto-signed-in again.

## What is mocked

| Area | Demo source |
| --- | --- |
| Companies, status changes, creation | `lib/demo/api.ts` (`/main/super-admin/*`) |
| Company users / access requests / admin requests | `lib/demo/api.ts` (`/main/company-admin/*`) |
| Nexxauth user lookup, grant/revoke super admin | `lib/demo/api.ts` |
| `carsByCompany`, `companyPackageActivity`, `tripsByCar`, `getTripSnapshot` | `lib/demo/graphql.ts` |
| Live fleet / trip / ticket subscriptions | `hooks/*` demo branches + `lib/demo/store.ts` |
| Navigation route + live location | `lib/demo/api.ts` (`/api/trips/{id}`) |
| Seed data + mutations | `lib/demo/store.ts` (persisted in `localStorage`) |

## Resetting

Use **Reset demo data** in the avatar menu, or in DevTools:

```js
localStorage.removeItem("cavgo:demo:store:v2") // reseed on next load
localStorage.removeItem("cavgo:demo:session")
localStorage.removeItem("cavgo:demo:logged-out")
```

## Other scripts

- `npm run build:demo` / `npm run start:demo` – production build that still uses
  the local demo data (handy for performance/UI checks).
- `npm run dev` – normal mode, talks to the real backend and requires the env
  values from `.env.example`.
