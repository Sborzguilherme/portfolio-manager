# portfolio-manager

## Running the project

Requires [Docker](https://docs.docker.com/get-docker/) with Docker Compose.

```sh
docker compose up
```

This starts MongoDB, waits until it is healthy, applies the database migrations, and then starts the backend and frontend with hot reload.

| Service | URL |
|---|---|
| Frontend | http://localhost:5173 |
| Backend API | http://localhost:8080 (health check: `/health`) |
| MongoDB | `mongodb://localhost:7017` |

Ports and URLs are set in the root `.env`. To rebuild the images after changing dependencies, run `docker compose up --build`.

## References:

### Infra
- [Env variables docker-compose](https://docs.docker.com/compose/environment-variables/set-environment-variables/#substitute-with---env-file)

### Backend

- [NodeJs + MongoDB + docker-compose](https://github.com/bezkoder/docker-compose-nodejs-mongodb)
- [MongoDB migration + docker](https://github.com/Piyush-Use-Personal/migration-in-docker)
- [NodeJs + Typescript](https://github.com/REALSTEVEIG/REST-API-WITH-TYPESCRIPT-NODEJS-AND-A-FILE-BASED-STORAGE-SYSTEM)
- [Eslint](https://gist.github.com/silver-xu/1dcceaa14c4f0253d9637d4811948437)
- [Upload CSV](https://github.com/thombergs/code-examples/blob/master/nodejs/node-csv-importer)

### Frontend

- See [`frontend/README.md`](frontend/README.md) for the stack and structure
