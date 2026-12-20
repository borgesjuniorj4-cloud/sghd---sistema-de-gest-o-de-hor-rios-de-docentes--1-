import 'dotenv/config';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import express, { type NextFunction, type Request, type Response } from 'express';
import { signSessionToken, verifySessionToken, type SessionPayload } from './server/authUtils.ts';
import {
  authenticateSqlUser,
  bootstrapInitialAdminInSql,
  getScopedStateFromSql,
  getSqlHealth,
  getSqlPublicCatalog,
  resolveActorScope,
  syncAuditLogsResource,
  syncAvailabilitiesResource,
  syncChangeRequestsResource,
  syncClassesResource,
  syncCoursesResource,
  syncDepartmentsResource,
  syncNotificationsResource,
  syncPeriodsResource,
  syncRoomsResource,
  syncSchedulesResource,
  syncSubjectsResource,
  syncTeachersResource,
  syncUsersResource,
  type ActorScope,
  type AppStatePayload,
} from './server/postgresRepository.ts';
import { isSqlConfigured } from './src/db/index.ts';
import {
  checkAuthRateLimit,
  getClientSocketIp,
  recordAuthFailure,
  resetAuthRateLimit,
  sendRateLimitResponse,
} from './server/rateLimiter.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

interface AuthenticatedRequest extends Request {
  authUser?: SessionPayload;
  actorScope?: ActorScope;
}

async function requireAuth(req: AuthenticatedRequest, res: Response, next: NextFunction) {
  const authHeader = req.headers.authorization;
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    res.status(401).json({ error: 'Sessão não autenticada.' });
    return;
  }

  const token = authHeader.slice('Bearer '.length).trim();
  const payload = verifySessionToken(token);
  if (!payload) {
    res.status(401).json({ error: 'Token de sessão inválido ou expirado.' });
    return;
  }

  try {
    const actor = await resolveActorScope(payload.userId);
    if (!actor) {
      res.status(401).json({ error: 'Sessão inválida ou utilizador inativo.' });
      return;
    }

    req.authUser = payload;
    req.actorScope = actor;
    next();
  } catch (err) {
    console.error('Erro ao validar escopo do utilizador no servidor SQL:', err);
    res.status(503).json({ error: 'Não foi possível validar permissões na base de dados.' });
  }
}

const RESOURCE_HANDLERS: Record<string, (items: any[], actor: ActorScope) => Promise<void>> = {
  users: syncUsersResource,
  departments: syncDepartmentsResource,
  courses: syncCoursesResource,
  periods: syncPeriodsResource,
  teachers: syncTeachersResource,
  subjects: syncSubjectsResource,
  classes: syncClassesResource,
  rooms: syncRoomsResource,
  schedules: syncSchedulesResource,
  availabilities: syncAvailabilitiesResource,
  'change-requests': syncChangeRequestsResource,
  notifications: syncNotificationsResource,
  'audit-logs': syncAuditLogsResource,
};

async function startServer() {
  const app = express();
  const port = Number(process.env['PORT'] || '3000');

  app.use(express.json({ limit: '10mb' }));

  // Health & lazy SQL readiness check (never probed at startup)
  app.get('/api/health', async (_req: Request, res: Response) => {
    try {
      const sqlStatus = await getSqlHealth();
      res.json({
        ok: true,
        sql: sqlStatus,
      });
    } catch {
      res.json({
        ok: true,
        sql: { configured: false, connected: false, needsBootstrap: false },
      });
    }
  });

  // Public catalog for Student timetable lookup & Login dropdowns (no PII emails)
  app.get('/api/public/catalog', async (_req: Request, res: Response) => {
    try {
      if (!isSqlConfigured()) {
        res.status(503).json({ error: 'Base de dados do servidor não está configurada.' });
        return;
      }
      const catalog = await getSqlPublicCatalog();
      res.json(catalog);
    } catch (err) {
      console.error('Erro ao ler catálogo público SQL:', err);
      res.status(500).json({ error: 'Erro ao carregar catálogo académico.' });
    }
  });

  // One-time first-run admin bootstrap (rate-limited, atomic table lock)
  app.post('/api/auth/bootstrap-admin', async (req: Request, res: Response) => {
    const clientIp = getClientSocketIp(req);
    const rateCheck = checkAuthRateLimit(clientIp, 'bootstrap-admin');
    if (!rateCheck.allowed) {
      sendRateLimitResponse(res, rateCheck);
      return;
    }

    try {
      if (!isSqlConfigured()) {
        res.status(503).json({ error: 'Base de dados do servidor não está configurada.' });
        return;
      }

      const password = typeof req.body?.password === 'string' ? req.body.password : '';
      const initialSeed =
        req.body?.initialSeed && typeof req.body.initialSeed === 'object'
          ? (req.body.initialSeed as Partial<AppStatePayload>)
          : undefined;

      const { user } = await bootstrapInitialAdminInSql(password, initialSeed);
      resetAuthRateLimit(clientIp, 'bootstrap-admin');

      const token = signSessionToken({
        userId: user.id,
        role: user.role,
        email: user.email,
      });
      res.status(201).json({ token, user });
    } catch (err: any) {
      const status = typeof err?.statusCode === 'number' ? err.statusCode : 400;
      const failure = recordAuthFailure(clientIp, 'bootstrap-admin');
      if (failure.locked) {
        sendRateLimitResponse(res, {
          allowed: false,
          retryAfterSeconds: failure.retryAfterSeconds,
          message: `Demasiadas tentativas falhadas. Aguarde ${Math.ceil(failure.retryAfterSeconds / 60)} minuto(s).`,
        });
        return;
      }
      res.status(status).json({ error: err?.message || 'Falha ao inicializar administrador.' });
    }
  });

  // Username/email + password login backed by PostgreSQL scrypt hashes
  app.post('/api/auth/login', async (req: Request, res: Response) => {
    const clientIp = getClientSocketIp(req);
    const identifier = typeof req.body?.identifier === 'string' ? req.body.identifier : '';
    const password = typeof req.body?.password === 'string' ? req.body.password : '';

    const rateCheck = checkAuthRateLimit(clientIp, identifier);
    if (!rateCheck.allowed) {
      sendRateLimitResponse(res, rateCheck);
      return;
    }

    try {
      if (!isSqlConfigured()) {
        res.status(503).json({ error: 'Base de dados do servidor não está configurada.' });
        return;
      }

      if (!identifier.trim() || !password.trim()) {
        res.status(400).json({ error: 'Utilizador/e-mail e senha são obrigatórios.' });
        return;
      }

      const { user, error } = await authenticateSqlUser(identifier, password);
      if (!user) {
        const failure = recordAuthFailure(clientIp, identifier);
        if (failure.locked) {
          sendRateLimitResponse(res, {
            allowed: false,
            retryAfterSeconds: failure.retryAfterSeconds,
            message: `Conta temporariamente bloqueada após demasiadas tentativas incorretas. Aguarde ${Math.ceil(failure.retryAfterSeconds / 60)} minuto(s).`,
          });
          return;
        }

        const attemptNotice =
          failure.remainingAttempts <= 2
            ? ` (${failure.remainingAttempts} tentativa(s) restante(s) antes do bloqueio temporário)`
            : '';

        res.status(401).json({
          error: `${error || 'Credenciais inválidas.'}${attemptNotice}`,
          remainingAttempts: failure.remainingAttempts,
        });
        return;
      }

      resetAuthRateLimit(clientIp, identifier);
      const token = signSessionToken({
        userId: user.id,
        role: user.role,
        email: user.email,
      });

      res.json({ token, user });
    } catch (err) {
      console.error('Erro no login SQL:', err);
      res.status(500).json({ error: 'Erro ao autenticar utilizador.' });
    }
  });

  // Read actor-scoped state from PostgreSQL
  app.get('/api/state', requireAuth, async (req: AuthenticatedRequest, res: Response) => {
    try {
      const state = await getScopedStateFromSql(req.actorScope!);
      res.json(state);
    } catch (err) {
      console.error('Erro ao ler estado da base de dados:', err);
      res.status(500).json({ error: 'Erro ao carregar dados do servidor.' });
    }
  });

  // Role- & department-scoped resource persistence endpoints
  app.put('/api/resources/:resource', requireAuth, async (req: AuthenticatedRequest, res: Response) => {
    const resourceName = req.params.resource;
    if (!Object.prototype.hasOwnProperty.call(RESOURCE_HANDLERS, resourceName)) {
      res.status(404).json({ error: 'Recurso não encontrado.' });
      return;
    }

    const items = Array.isArray(req.body)
      ? req.body
      : req.body && typeof req.body === 'object' && Array.isArray(req.body.items)
        ? req.body.items
        : null;

    if (!items) {
      res.status(400).json({ error: 'Payload inválido: esperada uma lista de registos.' });
      return;
    }

    try {
      const handler = RESOURCE_HANDLERS[resourceName];
      await handler(items, req.actorScope!);
      res.json({ ok: true });
    } catch (err: any) {
      const status = typeof err?.statusCode === 'number' ? err.statusCode : 500;
      if (status >= 500) {
        console.error(`Erro ao gravar recurso ${resourceName} na base de dados:`, err);
      }
      res.status(status).json({ error: err?.message || `Erro ao gravar ${resourceName}.` });
    }
  });

  const isProd = process.env['NODE_ENV'] === 'production';
  if (!isProd) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req: Request, res: Response) => {
      const indexFile = path.join(distDir, 'index.html');
      if (fs.existsSync(indexFile)) {
        res.sendFile(indexFile);
      } else {
        res.status(404).send('Build not found.');
      }
    });
  }

  app.listen(port, '0.0.0.0', () => {
    console.log(`SGHD server listening on http://0.0.0.0:${port}`);
  });
}

startServer().catch((err) => {
  console.error('Fatal server startup error:', err);
  process.exit(1);
});
