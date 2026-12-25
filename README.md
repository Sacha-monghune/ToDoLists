# ToDoLists

A small to-do list REST API in Node.js, with no dependencies (Node >= 18).

## Getting started

```bash
npm start   # http://localhost:3000 (change the port with PORT=8080 npm start)
npm test    # run the automated tests
```

## Routes

| Method  | Route         | Purpose                       | Response |
|---------|---------------|-------------------------------|----------|
| GET     | `/health`     | Application status            | 200 `{"status":"ok","uptime":12.3}` |
| GET     | `/todos`      | List todos                    | 200 `[{"id":1,"title":"...","done":false}]` |
| POST    | `/todos`      | Create `{"title": "..."}`     | 201 the todo, 400 if the title is missing or the JSON is invalid |
| PATCH   | `/todos/:id`  | Toggle done / not done        | 200 the todo, 404 if not found |
| DELETE  | `/todos/:id`  | Delete                        | 204, 404 if not found |
| GET     | `/metrics`    | Prometheus metrics            | 200 text in Prometheus format |

## Examples

```bash
curl localhost:3000/health
curl -X POST localhost:3000/todos -d '{"title":"Buy milk"}'
curl localhost:3000/todos
curl -X PATCH localhost:3000/todos/1
curl -X DELETE localhost:3000/todos/1
```

## Docker, Prometheus and Grafana

```bash
docker compose up --build
```

| Service    | URL                     |
|------------|-------------------------|
| API        | http://localhost:3000   |
| Prometheus | http://localhost:9090   |
| Grafana    | http://localhost:3001 ("Todo API" dashboard preloaded, no login) |

Prometheus scrapes `/metrics` every 5 s. Exposed metrics: `http_requests_total` (by method, route and status), `todos_count`, `process_uptime_seconds`.

## Logs

Each event is written as one line of JSON: `info` to standard output, `warn` and `error` to standard error.

```json
{"time":"2026-12-25T12:00:00.000Z","level":"info","msg":"todo created","id":1}
{"time":"2026-12-25T12:00:01.000Z","level":"warn","msg":"rejected todo: missing title"}
{"time":"2026-12-25T12:00:02.000Z","level":"error","msg":"unhandled error","error":"..."}
```

## Tests and CI

The tests (`test/api.test.js`) use Node's built-in test runner (`node --test`). They cover `/health`, the full lifecycle of a todo and the rejection of invalid requests.

The `.github/workflows/test.yml` workflow runs `npm test` on GitHub Actions on every push and pull request, then builds the Docker image. On `main`, the image is published to `ghcr.io/<owner>/<repo>:latest`.

## Structure

```
server.js            HTTP server, routes and logs
test/api.test.js     automated tests
package.json         npm start / npm test scripts
.github/workflows/   CI pipeline
Dockerfile           API image
docker-compose.yml   API + Prometheus + Grafana
monitoring/          Prometheus and Grafana config (datasource + dashboard)
```

## Limitations

Todos are stored in memory: they are lost when the server restarts.
