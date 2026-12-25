const http = require('node:http');

// Structured JSON logs: one line per event, on stdout (info) or stderr (warn/error).
const log = (level, msg, extra = {}) => {
  const line = JSON.stringify({ time: new Date().toISOString(), level, msg, ...extra });
  (level === 'info' ? console.log : console.error)(line);
};

// shortcut: todos live in memory and vanish on restart, swap for a database if persistence is needed.
const todos = [];
let nextId = 1;

const send = (res, status, body) => {
  res.writeHead(status, { 'Content-Type': 'application/json' });
  res.end(body === undefined ? '' : JSON.stringify(body));
};

const readJson = (req) => new Promise((resolve, reject) => {
  let data = '';
  req.on('data', (chunk) => {
    data += chunk;
    if (data.length > 1e5) reject(new Error('body too large'));
  });
  req.on('end', () => {
    try { resolve(data ? JSON.parse(data) : {}); } catch { reject(new Error('invalid JSON')); }
  });
});

async function handle(req, res) {
  const { pathname } = new URL(req.url, 'http://localhost');
  const idMatch = pathname.match(/^\/todos\/(\d+)$/);

  if (req.method === 'GET' && pathname === '/health') {
    return send(res, 200, { status: 'ok', uptime: process.uptime() });
  }

  if (req.method === 'GET' && pathname === '/todos') {
    return send(res, 200, todos);
  }

  if (req.method === 'POST' && pathname === '/todos') {
    let body;
    try { body = await readJson(req); } catch (err) {
      log('warn', 'rejected todo: bad body', { reason: err.message });
      return send(res, 400, { error: err.message });
    }
    const title = typeof body.title === 'string' ? body.title.trim() : '';
    if (!title) {
      log('warn', 'rejected todo: missing title');
      return send(res, 400, { error: 'title is required' });
    }
    const todo = { id: nextId++, title, done: false };
    todos.push(todo);
    log('info', 'todo created', { id: todo.id });
    return send(res, 201, todo);
  }

  if (idMatch && (req.method === 'PATCH' || req.method === 'DELETE')) {
    const id = Number(idMatch[1]);
    const index = todos.findIndex((t) => t.id === id);
    if (index === -1) {
      log('warn', 'todo not found', { id });
      return send(res, 404, { error: 'todo not found' });
    }
    if (req.method === 'DELETE') {
      todos.splice(index, 1);
      log('info', 'todo deleted', { id });
      return send(res, 204);
    }
    todos[index].done = !todos[index].done;
    log('info', 'todo toggled', { id, done: todos[index].done });
    return send(res, 200, todos[index]);
  }

  log('warn', 'route not found', { method: req.method, path: pathname });
  send(res, 404, { error: 'not found' });
}

// Prometheus metrics, hand-written text format. Key: "method|route|status".
const requestCounts = new Map();
const routeLabel = (path) =>
  /^\/todos\/\d+$/.test(path) ? '/todos/:id' : ['/health', '/todos', '/metrics'].includes(path) ? path : 'other';

const metrics = () => {
  const lines = [
    '# HELP http_requests_total HTTP requests handled.',
    '# TYPE http_requests_total counter',
  ];
  for (const [key, count] of requestCounts) {
    const [method, route, status] = key.split('|');
    lines.push(`http_requests_total{method="${method}",route="${route}",status="${status}"} ${count}`);
  }
  lines.push(
    '# HELP todos_count Todos currently stored.', '# TYPE todos_count gauge', `todos_count ${todos.length}`,
    '# HELP process_uptime_seconds Process uptime.', '# TYPE process_uptime_seconds gauge',
    `process_uptime_seconds ${process.uptime()}`,
  );
  return lines.join('\n') + '\n';
};

const server = http.createServer((req, res) => {
  const route = routeLabel(new URL(req.url, 'http://localhost').pathname);
  res.on('finish', () => {
    const key = `${req.method}|${route}|${res.statusCode}`;
    requestCounts.set(key, (requestCounts.get(key) || 0) + 1);
  });
  if (req.method === 'GET' && route === '/metrics') {
    res.writeHead(200, { 'Content-Type': 'text/plain; version=0.0.4' });
    return res.end(metrics());
  }
  handle(req, res).catch((err) => {
    log('error', 'unhandled error', { error: err.message, stack: err.stack });
    if (!res.headersSent) send(res, 500, { error: 'internal error' });
  });
});

if (require.main === module) {
  const port = Number(process.env.PORT) || 3000;
  server.listen(port, () => log('info', 'server started', { port }));
}

module.exports = server;
