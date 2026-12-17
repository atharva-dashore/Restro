# Restro

QR table ordering for restaurants. Guests scan the code on their table, order and call a waiter from their phone. Staff see everything live on one screen. One installation serves many restaurants, each with its own name, menu, colour and team.

## Run it on your computer
Needs Node.js 24 and a Postgres database (for example a free [Neon](https://neon.com) one).

```bash
npm install
cp .env.example .env.local   # then fill it in
npm run db:migrate
npm run db:seed              # optional demo restaurant, prints guest links
npm run dev                  # http://localhost:3000
```

## Check it
```bash
npm run lint && npm run typecheck && npm test && npm run build
```

## Put it online
See [docs/Deployment.md](docs/Deployment.md).

## Learn more
[What it is](docs/project.md) · [Architecture and decisions](docs/architecture.md) · [Where things are](docs/codebaseGuide.md) · [API](docs/API.md) · [Database](docs/Database.md) · [Known issues](docs/knownIssues.md) · [Roadmap](docs/Roadmap.md)
