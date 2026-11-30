import { describe, expect, it } from 'vitest';
import {
  DOMINIO_CORREO_EMPRESA,
  ROLES,
  completarCorreoDeEmpresa,
  correoDeEmpresaDeNombre,
  correoLocalDeNombre,
  esCorreoDeEmpresa,
  llevaCorreoDeEmpresa,
  loginSchema,
  usuarioCreateSchema,
  usuarioCreateSinDominioSchema,
} from '@platinum/shared';

describe('correo de la empresa: reglas compartidas (A-128)', () => {
  it('el dominio vive en una sola constante', () => {
    expect(DOMINIO_CORREO_EMPRESA).toBe('platinumagency.com.mx');
    expect(esCorreoDeEmpresa('Juan.Perez@PlatinumAgency.com.mx')).toBe(true);
    expect(esCorreoDeEmpresa('juan.perez@gmail.com')).toBe(false);
    expect(esCorreoDeEmpresa('juan@platinumagency.com.mx.otro.com')).toBe(false);
  });

  it('lo llevan todos los roles menos el cliente', () => {
    for (const rol of [ROLES.GUARDIA, ROLES.SUPERVISOR, ROLES.ADMIN, ROLES.C2]) expect(llevaCorreoDeEmpresa(rol)).toBe(true);
    expect(llevaCorreoDeEmpresa(ROLES.CLIENTE)).toBe(false);
    expect(llevaCorreoDeEmpresa('')).toBe(false);
  });

  it('arma el correo con el primer nombre y el apellido paterno, sin acentos ni ñ', () => {
    const casos: [string, string][] = [
      ['Juan Pérez López', 'juan.perez'],
      ['Luis Mora', 'luis.mora'],
      ['José Luis Pérez Gómez', 'jose.perez'],
      ['ÁNGEL Núñez Peña', 'angel.nunez'],
      ['  Ana   Gil  ', 'ana.gil'],
      ['María del Carmen López Ruiz', 'maria.lopez'],
      ['Cher', 'cher'],
      // Las palabras de enlace no cuentan (A-142).
      ['Durán González Flor de María', 'duran.flor'],
      ['Quintana Perez Carlos de Jesus', 'quintana.carlos'],
      ['ZUGARAZO SANCHEZ MARIA DE LOS ANGELES', 'zugarazo.maria'],
      ['Ana de la Cruz', 'ana.cruz'],
      ['María y José López', 'maria.jose'],
      ['De la', 'de.la'],
      ['Santiago Santiago Jesus Manuel', 'santiago.jesus'],
      ['', ''],
    ];
    for (const [nombre, local] of casos) expect(correoLocalDeNombre(nombre)).toBe(local);
    expect(correoDeEmpresaDeNombre('Juan Pérez López')).toBe('juan.perez@platinumagency.com.mx');
    expect(correoDeEmpresaDeNombre('   ')).toBe('');
  });

  it('el alta pide el dominio al personal, pero no a quien ya existía sin tocar su correo', () => {
    const base = { nombre: 'Juan Pérez', telefono: '5511111111', rol: ROLES.SUPERVISOR };
    expect(usuarioCreateSchema.safeParse({ ...base, email: 'juan@gmail.com' }).success).toBe(false);
    expect(usuarioCreateSchema.safeParse({ ...base, email: 'juan.perez@platinumagency.com.mx' }).success).toBe(true);
    expect(usuarioCreateSinDominioSchema.safeParse({ ...base, email: 'juan@gmail.com' }).success).toBe(true);
    // Sin dominio sigue exigiendo el resto (teléfono, correo válido).
    expect(usuarioCreateSinDominioSchema.safeParse({ ...base, telefono: '', email: 'juan@gmail.com' }).success).toBe(false);
  });

  it('el login acepta solo la parte antes de la arroba y le agrega el dominio', () => {
    expect(completarCorreoDeEmpresa('juan.perez')).toBe('juan.perez@platinumagency.com.mx');
    expect(completarCorreoDeEmpresa('  juan.perez  ')).toBe('juan.perez@platinumagency.com.mx');
    expect(completarCorreoDeEmpresa('ana@cliente.mx')).toBe('ana@cliente.mx');
    expect(loginSchema.parse({ email: 'Juan.Perez', password: 'x' }).email).toBe('juan.perez@platinumagency.com.mx');
    expect(loginSchema.parse({ email: 'ana@cliente.mx', password: 'x' }).email).toBe('ana@cliente.mx');
    expect(loginSchema.safeParse({ email: '', password: 'x' }).success).toBe(false);
    expect(loginSchema.safeParse({ email: 'correo@invalido', password: 'x' }).success).toBe(false);
  });
});
