import type { INestApplication } from '@nestjs/common';
import { RequestMethod } from '@nestjs/common';
import { METHOD_METADATA, PATH_METADATA } from '@nestjs/common/constants';
import {
  DiscoveryModule,
  DiscoveryService,
  MetadataScanner,
} from '@nestjs/core';
import { Test } from '@nestjs/testing';
import * as admin from 'firebase-admin';
import type { AddressInfo, Server } from 'net';
import { of } from 'rxjs';
import { AppModule } from '../app.module';
import { FIREBASE_AUTH, FIREBASE_FIRESTORE } from './auth.constants';
import { normalizeRole } from './access.guard';

/**
 * Rutas que pueden responder sin sesión. Si agregas `@Public()` a una ruta,
 * esta prueba falla hasta que la sumes aquí: así el cambio queda a la vista.
 */
const PUBLIC_ROUTES = [
  'GET /',
  'GET /anuncios',
  'GET /atlasmuscular',
  'GET /atlasmuscular/:id',
  'GET /nutrition',
  'GET /nutrition/:id',
  'GET /rutinas-admin/recomendadas',
  'GET /sucursales',
  'GET /tienda/catalogs',
  'GET /tienda/discount-event',
  'GET /tienda/product/:id',
  'GET /tienda/product/:id/reviews',
  'GET /tienda/products',
  'GET /wiki-muscle/exercises',
  'GET /wiki-muscle/exercises/group',
  'POST /account/public/email/verify',
  'POST /auth/password-reset',
  'POST /auth/register',
  'POST /health-tools/calories',
  'POST /health-tools/imc',
  'POST /transbank/commit',
];

const ROLES: Record<string, string | undefined> = {
  ana: undefined,
  coach: 'coach',
  jefa: 'admin',
};

/** Muestra de rutas de administración, incluidas todas las más sensibles. */
const ADMIN_ONLY = [
  'GET /tienda/orders',
  'GET /tienda/metrics',
  'GET /tienda/activity',
  'DELETE /tienda/user/ana',
  'POST /tienda/user/ana/toggle-status',
  'POST /tienda/product',
  'POST /tienda/checkout',
  'GET /membership/admin/tickets',
  'GET /membership/admin/users-with-plans',
  'POST /membership/admin/assign-plan',
  'POST /membership/admin/create-plan',
  'DELETE /membership/admin/plan/x',
  'POST /membership/subscribe',
  'PUT /membership/plan/x',
  'GET /soporte/admin/todos',
  'POST /anuncios',
  'POST /maquines',
  'POST /nutrition',
  'DELETE /wiki-muscle/exercises/x',
  'GET /sucursales/admin/reportes',
  'POST /account/admin-access/send',
];

describe('Control de acceso', () => {
  let app: INestApplication;
  let base: string;
  let routes: string[];

  const call = async (route: string, uid?: string, body?: object) => {
    const [method, path] = route.split(' ');
    const res = await fetch(`${base}${path}`, {
      method,
      headers: {
        ...(uid ? { Authorization: `Bearer ${uid}` } : {}),
        ...(body ? { 'Content-Type': 'application/json' } : {}),
      },
      body: body ? JSON.stringify(body) : undefined,
    });
    return res.status;
  };

  beforeAll(async () => {
    jest.spyOn(console, 'error').mockImplementation(() => undefined);
    jest.spyOn(console, 'warn').mockImplementation(() => undefined);

    // Algunos servicios piden admin.firestore() al crearse: basta una app local
    // sin credenciales, porque ninguna prueba llega a usar la red.
    if (!admin.apps.length) admin.initializeApp({ projectId: 'demo-test' });

    const firestore = {
      collection: () => ({
        doc: (id: string) => ({
          get: () => Promise.resolve({ data: () => ({ role: ROLES[id] }) }),
        }),
      }),
    };
    const auth = {
      verifyIdToken: (token: string) =>
        token in ROLES
          ? Promise.resolve({ uid: token })
          : Promise.reject(new Error('token inválido')),
    };

    const mod = await Test.createTestingModule({
      imports: [AppModule, DiscoveryModule],
    })
      .overrideProvider(FIREBASE_AUTH)
      .useValue(auth)
      .overrideProvider(FIREBASE_FIRESTORE)
      .useValue(firestore)
      .setLogger(false)
      .compile();
    app = mod.createNestApplication({ logger: false });
    // Corre después de los guards y antes del controlador: mide solo el permiso.
    app.useGlobalInterceptors({ intercept: () => of({ ok: true }) });
    await app.listen(0, '127.0.0.1');
    const server = app.getHttpServer() as Server;
    const { port } = server.address() as AddressInfo;
    base = `http://127.0.0.1:${port}`;

    const scanner = new MetadataScanner();
    routes = app
      .get(DiscoveryService)
      .getControllers()
      .flatMap((wrapper) => {
        const proto = Object.getPrototypeOf(wrapper.instance) as Record<
          string,
          object
        >;
        const prefix = Reflect.getMetadata(
          PATH_METADATA,
          wrapper.metatype as object,
        ) as string;
        return scanner.getAllMethodNames(proto).flatMap((name) => {
          const path = Reflect.getMetadata(PATH_METADATA, proto[name]) as
            | string
            | undefined;
          if (path === undefined) return [];
          const method = Reflect.getMetadata(
            METHOD_METADATA,
            proto[name],
          ) as RequestMethod;
          const full = [prefix, path]
            .flatMap((p) => p.split('/'))
            .filter(Boolean)
            .join('/');
          return [`${RequestMethod[method]} /${full}`];
        });
      });
  });

  afterAll(async () => {
    await app?.close();
    jest.restoreAllMocks();
  });

  it('solo las rutas públicas declaradas responden sin sesión', async () => {
    expect(routes.length).toBeGreaterThan(100);
    const closed = routes.filter((r) => !PUBLIC_ROUTES.includes(r));
    const open: string[] = [];
    for (const route of closed) {
      if ((await call(route)) !== 401) open.push(route);
    }
    expect(open).toEqual([]);
    expect(PUBLIC_ROUTES.filter((r) => !routes.includes(r))).toEqual([]);
  });

  it('las rutas públicas no piden sesión', async () => {
    for (const route of PUBLIC_ROUTES) {
      expect([route, (await call(route)) < 300]).toEqual([route, true]);
    }
  });

  it('rechaza un token inválido', async () => {
    expect(await call('GET /tienda/orders/mine', 'falso')).toBe(401);
  });

  it.each(ADMIN_ONLY)('%s rechaza a un socio y a un coach', async (route) => {
    expect(await call(route, 'ana')).toBe(403);
    expect(await call(route, 'coach')).toBe(403);
  });

  it.each(ADMIN_ONLY)('%s permite al administrador', async (route) => {
    expect(await call(route, 'jefa')).toBeLessThan(300);
  });

  it('un socio solo accede a su propio uid', async () => {
    expect(await call('GET /tienda/cart/ana', 'ana')).toBe(200);
    expect(await call('GET /tienda/cart/coach', 'ana')).toBe(403);
    expect(await call('GET /tienda/cart/ana', 'jefa')).toBe(200);
    expect(await call('GET /tienda/orders/mine', 'ana')).toBe(200);
  });

  it('un socio no puede operar con el uid de otro en el cuerpo', async () => {
    const other = { uid: 'coach', userId: 'coach' };
    for (const route of [
      'POST /membership/tickets/create',
      'POST /membership/admin/remove-user-plan',
      'POST /transbank/membership/create',
      'POST /transbank/store/create',
      'POST /tienda/product/x/reviews',
    ]) {
      expect([route, await call(route, 'ana', other)]).toEqual([route, 403]);
      expect([route, await call(route, 'ana', {})]).toEqual([route, 403]);
      const own = { uid: 'ana', userId: 'ana' };
      expect([route, (await call(route, 'ana', own)) < 300]).toEqual([
        route,
        true,
      ]);
    }
  });

  it('las rutas de staff exigen rol y el uid propio', async () => {
    expect(await call('GET /user/staff/dashboard', 'ana')).toBe(403);
    expect(await call('GET /staff/dashboard/ana', 'coach')).toBe(403);
    expect(await call('GET /staff/dashboard/ana', 'ana')).toBe(403);
    expect(await call('GET /staff/dashboard/coach', 'coach')).toBe(200);
  });

  it('normaliza los roles', () => {
    expect(normalizeRole(' Entrenador ')).toBe('staff');
    expect(normalizeRole('ADMIN')).toBe('admin');
    expect(normalizeRole('socio')).toBeNull();
    expect(normalizeRole(undefined)).toBeNull();
  });
});
