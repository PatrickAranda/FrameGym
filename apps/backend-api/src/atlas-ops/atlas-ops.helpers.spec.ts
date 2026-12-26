import {
  allowedSections,
  daysUntil,
  hasActivePlan,
  resolveOpsRole,
  toDate,
} from './atlas-ops.helpers';

describe('atlas-ops helpers', () => {
  it('solo acepta roles de admin y staff', () => {
    expect(resolveOpsRole('Admin')).toBe('admin');
    expect(resolveOpsRole('administrador')).toBe('admin');
    expect(resolveOpsRole('coach')).toBe('staff');
    expect(resolveOpsRole('socio')).toBeNull();
    expect(resolveOpsRole(undefined)).toBeNull();
  });

  it('staff no puede pedir secciones de admin', () => {
    expect(allowedSections('staff', 'socios,soporte')).toEqual(['resumen']);
    expect(allowedSections('staff', 'agenda,alumnos')).toEqual([
      'agenda',
      'alumnos',
    ]);
    expect(allowedSections('admin', 'socios,socios,xx')).toEqual(['socios']);
    expect(allowedSections('admin', undefined)).toEqual(['resumen']);
  });

  it('lee fechas YYYY-MM-DD, DD-MM-YYYY y Timestamps', () => {
    expect(toDate('2026-12-01')?.getDate()).toBe(1);
    expect(toDate('05-12-2026')?.getMonth()).toBe(11);
    expect(toDate({ _seconds: 0 })?.getTime()).toBe(0);
    expect(toDate('---')).toBeNull();
  });

  it('cuenta días hasta el vencimiento', () => {
    const now = new Date('2026-11-27T10:00:00');
    expect(daysUntil(toDate('2026-11-30') as Date, now)).toBe(4);
    expect(daysUntil(toDate('2026-11-20') as Date, now)).toBeLessThan(0);
  });

  it('reconoce planes activos', () => {
    expect(hasActivePlan('PLAN ADVANCE')).toBe(true);
    expect(hasActivePlan('SIN PLAN ACTIVO')).toBe(false);
    expect(hasActivePlan('')).toBe(false);
  });
});
