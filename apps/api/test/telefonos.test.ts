import { describe, expect, it } from 'vitest';
import { ROLES, contactoSchema, usuarioCreateSchema } from '@platinum/shared';

const base = { nombre: 'Prueba Uno', email: 'prueba@platinumagency.com.mx', rol: ROLES.GUARDIA, sitioId: 1 };

describe('teléfonos y correos (A-122)', () => {
  it('acepta 10 dígitos y los guarda limpios (con espacios, guiones o +52)', () => {
    for (const t of ['5512345678', '55 1234 5678', '(55) 1234-5678', '+52 55 1234 5678']) {
      const r = usuarioCreateSchema.safeParse({ ...base, telefono: t });
      expect(r.success).toBe(true);
      if (r.success) expect(r.data.telefono).toBe('5512345678');
    }
  });

  it('rechaza letras, pocos o muchos dígitos', () => {
    for (const t of ['sdsdasdasdadsasd5565', '55123', '551234567890123', 'abc5512345678']) {
      const r = usuarioCreateSchema.safeParse({ ...base, telefono: t });
      expect(r.success).toBe(false);
    }
  });

  it('el personal es opcional pero, si se escribe, también son 10 dígitos', () => {
    expect(usuarioCreateSchema.safeParse({ ...base, telefono: '5512345678', telefonoPersonal: '' }).success).toBe(true);
    expect(usuarioCreateSchema.safeParse({ ...base, telefono: '5512345678', telefonoPersonal: '123' }).success).toBe(false);
  });

  it('guardia y supervisor siguen necesitando teléfono', () => {
    expect(usuarioCreateSchema.safeParse({ ...base, telefono: '' }).success).toBe(false);
  });

  it('el correo debe ser válido', () => {
    for (const e of ['prueba', 'prueba@', 'prueba@platinum', 'a b@platinum.com']) {
      expect(usuarioCreateSchema.safeParse({ ...base, email: e, telefono: '5512345678' }).success).toBe(false);
    }
  });

  it('contacto del cliente: teléfono de la empresa obligatorio de 10 dígitos, celular opcional', () => {
    const c = { nombre: 'Ana', puesto: 'Gerente', email: 'ana@cliente.mx' };
    expect(contactoSchema.safeParse({ ...c, telefono: '5512345678' }).success).toBe(true);
    expect(contactoSchema.safeParse({ ...c, telefono: '' }).success).toBe(false);
    expect(contactoSchema.safeParse({ ...c, telefono: '5512345678', celular: '12' }).success).toBe(false);
  });
});
