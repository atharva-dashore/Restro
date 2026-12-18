# Deployment

## Trying it on a phone first
1. In VS Code's **Ports** tab, forward port 3000. To open it on a phone without signing in, set its visibility to Public, and set it back when you are done: anyone with the link can reach the site.
2. Put the forwarded address in `.env.local` as `APP_URL` (no slash at the end) and restart `npm run dev`. QR codes and invite links use this address; with localhost they can't open on a phone.
3. Put `APP_URL=http://localhost:3000` back afterwards. Never print QR codes made with a temporary address.

This uses the database in `.env.local`, so what you order or delete is really saved there.


One Node.js server that stays on, in **Singapore**, next to the database. Never run two copies yet (see Known issues). These steps use Railway; any host that keeps a Node process running works the same way.

## 1. Database (Neon)
1. Keep the current database for the live site. Make a **separate Neon project** for development and put its address in `.env.local`, so testing never touches real orders. Not a branch: branches share the live project's free hours.
2. Before the first real service, move Neon to a paid plan or watch its compute hours: on the free plan (100 a month, about 400 hours awake at the smallest size) the database stops until next month when they run out. It sleeps after 5 quiet minutes, so nothing should ask it regularly.
3. Look up how far back your plan can restore, and try one restore into a new branch.

## 2. Server (Railway)
Create a project from the GitHub repository, then in the service's settings:

| Setting | Value |
|---|---|
| Region | Southeast Asia (Singapore) |
| Replicas | 1 |
| Serverless / app sleeping | Off |
| Build command | `npm run build` |
| Pre-deploy command | `npm run db:migrate` |
| Start command | `node scripts/start.mjs` |
| Healthcheck path | `/api/health` |
| Memory | At least 1 GB (about 570 MB used in a 400-phone test) |

Set these in the dashboard: Railway is retiring its settings file. Get the public address first (Railway's own, or your domain), because the build needs it.

## 3. Variables
| Name | Value |
|---|---|
| `DATABASE_URL` | Neon's **pooled** address (`-pooler` in the name) |
| `DATABASE_POOL_MAX` | `20` |
| `APP_URL` | The public address, `https://…`, no path. Printed in every QR code |
| `BETTER_AUTH_SECRET` | A **new** one, not the one from your computer. Changing it signs everyone out |
| `NEXT_SERVER_ACTIONS_ENCRYPTION_KEY` | A new one. Keeps pages that are open during a deploy working |
| `CLIENT_IP_HEADER` | `x-real-ip` (Railway). The header in which your host puts the visitor's address |
| `RAILWAY_DEPLOYMENT_DRAINING_SECONDS` | `15`, so requests in progress can finish |

Make each secret with its own run of:
`node -e "console.log(require('crypto').randomBytes(32).toString('base64'))"`

The server refuses to start if `APP_URL` is missing or not https, or if the example secret is still in place.

## 4. First check on the real address
- [ ] `/api/health` says `"ok": true`, and `latencyMs` is a few milliseconds (if it is over 50, the regions differ).
- [ ] Sign up, sign in, sign out.
- [ ] The log does **not** say that `CLIENT_IP_HEADER` is not set.
- [ ] In the `session` table, `ip_address` is your own address, not the host's. If it isn't, guests may share limits: fix `CLIENT_IP_HEADER`.
- [ ] On an Android phone and an iPhone: scan, order, call the waiter, close the table, see the goodbye screen.
- [ ] Lock the phone for a minute, unlock: it reconnects.
- [ ] **Connect the final domain before printing QR codes.** After changing `APP_URL`, deploy again.

## 5. Running it
- **Deploy outside service hours.** Screens disconnect for a few seconds and come back.
- **Uptime monitor**: point it at `/`, not `/api/health`, which would keep the database awake.
- **Going back**: redeploy the previous version in Railway. Migrations only add things, so the older version keeps working; keep it that way.
- **If a secret leaks**: make a new one, replace it in Railway, deploy. For the database, reset the password in Neon.
- **Forgotten password**: there is no reset by email yet. The person needs a new account and a new invite.
- **Switching a restaurant off**: set `status` to `suspended` in `restaurants`, then restart the server so cached pages and open dashboards follow.
