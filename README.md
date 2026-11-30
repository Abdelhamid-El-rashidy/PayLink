# PayLink

NestJS backend for PayLink, a digital wallet and utility-bill payment platform.

## Prerequisites

- [Node.js](https://nodejs.org/) 22+
- npm
- [Docker](https://docs.docker.com/get-docker/) and Docker Compose (for containerized run)

## Environment Setup

Copy the example environment file and update values as needed:

```bash
cp .env.example .env
```

`.env.example`:

```env
NODE_ENV=development
PORT=3000
DB_HOST=postgres
DB_PORT=5432
DB_NAME=paylink_db
DB_USER=paylink_user
DB_PASSWORD=change_me
```

`DB_PASSWORD` is required by `docker-compose.yml`.

## Run with Docker Compose (Pull & Start)

The Compose file starts PostgreSQL and pulls the published API image from Docker Hub (`abdelhamid5/paylink:latest`).

```bash
docker compose pull
docker compose up -d
```

The API is available at `http://localhost:3000`.

Check status/logs:

```bash
docker compose ps
docker compose logs -f api
```

Stop services:

```bash
docker compose down
```

To remove containers and the PostgreSQL volume:

```bash
docker compose down -v
```

## Build and Run Locally (without Docker)

Install dependencies:

```bash
npm ci
```

Start in development mode:

```bash
npm run start:dev
```

Build and run production output:

```bash
npm run build
npm run start:prod
```

## Build Docker Image Locally

```bash
docker build -t paylink-api:local .
```

Run the built image (provide required environment variables):

```bash
docker run --env-file .env -p 3000:3000 paylink-api:local
```

## Tests and Quality Checks

```bash
npm run lint
npm run format:check
npm test
npm run test:e2e
npm run build
```

## Pulling Updates (Teammates)

Pull the latest code from `main`:

```bash
git checkout main
git pull origin main
```

If dependencies changed, reinstall:

```bash
npm ci
```

If running with Docker Compose, pull the latest published image and restart:

```bash
docker compose pull
docker compose up -d
```

If you have local changes, stash or commit them before pulling:

```bash
git status
git stash        # optional
git pull origin main
git stash pop    # if stashed
```

## CI/CD

GitHub Actions workflow: `.github/workflows/ci.yml`.

- **Triggers**: push to `main`, tags matching `v*.*.*`, and pull requests to `main`.
- **Quality job**: installs dependencies, runs lint, format check, unit tests, e2e tests, and build.
- **Docker job**: runs after quality on non-PR failures prevented; builds the image and pushes to Docker Hub (`abdelhamid5/paylink`) when the event is not a pull request.
- **Docker auth**: requires `DOCKERHUB_TOKEN` repository secret; Docker Hub username is `abdelhamid5`.

## Project Docs

- [Requirements](docs/requirements.md)
- [Prompt Log](docs/prompt-log.md)
