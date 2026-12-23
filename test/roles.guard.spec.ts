/**
 * backend/test/roles.guard.spec.ts
 * US-08-03-AC-01/02 (CV-02, LIT-01) actualizado a JWT real (REC-05, US-01-01-BE):
 * jerarquía Reader<Author<Editor<Admin, allow para rol suficiente, deny para
 * rol insuficiente y para ausencia de credenciales. Fail-closed (SEC-01).
 * La identidad llega en request.user (claims CV-15) vía passport-jwt.
 */
import { jest } from '@jest/globals';
import { Reflector } from '@nestjs/core';
import { ForbiddenException, UnauthorizedException } from '@nestjs/common';
import type { ExecutionContext } from '@nestjs/common';

import { RolesGuard } from '../src/common/guards/roles.guard';
import { IS_PUBLIC_KEY } from '../src/common/decorators/public.decorator';
import { ROLE_HIERARCHY, ROLE_LEVELS } from '../src/common/roles.constants';

function mockExecutionContext(user?: {
  id: string;
  role: string;
  status: string;
}): ExecutionContext {
  return {
    switchToHttp: () => ({
      getRequest: () => ({ user }),
      getResponse: () => ({}),
    }),
    getHandler: () => () => undefined,
    getClass: () => class {},
  } as unknown as ExecutionContext;
}

describe('RolesGuard con JWT real (US-01-01-BE, CV-02, LIT-01, SEC-04)', () => {
  let guard: RolesGuard;
  let reflector: Reflector;

  beforeEach(() => {
    reflector = new Reflector();
    guard = new RolesGuard(reflector);
  });

  it('jerarquía LIT-01: Reader < Author < Editor < Admin (CV-02)', () => {
    expect(ROLE_HIERARCHY).toEqual(['Reader', 'Author', 'Editor', 'Admin']);
    expect(ROLE_LEVELS['Reader']).toBeLessThan(ROLE_LEVELS['Author']);
    expect(ROLE_LEVELS['Author']).toBeLessThan(ROLE_LEVELS['Editor']);
    expect(ROLE_LEVELS['Editor']).toBeLessThan(ROLE_LEVELS['Admin']);
  });

  it('rol superior hereda permisos de inferiores (jerarquía inclusiva)', () => {
    expect(guard.satisfiesHierarchy(['Admin'], ['Reader'])).toBe(true);
    expect(guard.satisfiesHierarchy(['Editor'], ['Author'])).toBe(true);
    expect(guard.satisfiesHierarchy(['Author'], ['Reader'])).toBe(true);
    expect(guard.satisfiesHierarchy(['Reader'], ['Reader'])).toBe(true);
  });

  it('rol insuficiente → deny (US-08-03-AC-02)', () => {
    expect(guard.satisfiesHierarchy(['Reader'], ['Admin'])).toBe(false);
    expect(guard.satisfiesHierarchy(['Author'], ['Editor'])).toBe(false);
  });

  it('ruta @Public → allow sin request.user (REQ-SEC-03, ADR-008)', () => {
    const handler = (): void => undefined;
    Reflect.defineMetadata(IS_PUBLIC_KEY, true, handler);
    const context = {
      switchToHttp: () => ({
        getRequest: () => ({ user: undefined }),
        getResponse: () => ({}),
      }),
      getHandler: () => handler,
      getClass: () => class {},
    } as unknown as ExecutionContext;
    expect(guard.canActivate(context)).toBe(true);
  });

  it('sin roles requeridos en la ruta → denegación por defecto (fail-closed, SEC-01/SEC-04)', () => {
    const context = mockExecutionContext({ id: '1', role: 'Admin', status: 'Active' });
    expect(guard.canActivate(context)).toBe(false);
  });

  it('sin request.user → UnauthorizedException 401 (fail-closed, CV-18)', () => {
    const context = mockExecutionContext(undefined);
    reflector.get = (key: string) => (key === 'required_roles' ? ['Reader'] : undefined);
    expect(() => guard.canActivate(context)).toThrow(UnauthorizedException);
  });

  it('rol suficiente en request.user → allow (US-08-03-AC-01)', () => {
    reflector.get = (key: string) => (key === 'required_roles' ? ['Author'] : undefined);
    const context = mockExecutionContext({ id: '1', role: 'Editor', status: 'Active' });
    expect(guard.canActivate(context)).toBe(true);
  });

  it('rol insuficiente en request.user → ForbiddenException 403 (CV-09b)', () => {
    reflector.get = (key: string) => (key === 'required_roles' ? ['Editor'] : undefined);
    const context = mockExecutionContext({ id: '1', role: 'Reader', status: 'Active' });
    expect(() => guard.canActivate(context)).toThrow(ForbiddenException);
  });

  it('request.user con rol desconocido → 403 (fail-closed, jerarquía CV-02)', () => {
    reflector.get = (key: string) => (key === 'required_roles' ? ['Reader'] : undefined);
    const context = mockExecutionContext({ id: '1', role: 'SuperAdmin' as never, status: 'Active' });
    expect(() => guard.canActivate(context)).toThrow(ForbiddenException);
  });
});
