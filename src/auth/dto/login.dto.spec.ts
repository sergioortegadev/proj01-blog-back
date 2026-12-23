/**
 * backend/src/auth/dto/login.dto.spec.ts
 * Unit: validación del DTO de login (CV-12, CV-08). RED de TDAD (phase_1 paso 1).
 * Casos: email+password válidos pasan; email ausente/malformado rechaza;
 * password vacío rechaza; campo no whitelisted rechaza (ValidationPipe global).
 */
import { plainToInstance } from 'class-transformer';
import { validate } from 'class-validator';

import { LoginDto } from './login.dto';

describe('LoginDto (CV-12, CV-08)', () => {
  it('email válido + password válido → sin errores de validación', async () => {
    const dto = plainToInstance(LoginDto, {
      email: 'admin@correo.com',
      password: 'Pass1234!',
    });
    const errors = await validate(dto);
    expect(errors).toHaveLength(0);
  });

  it('email ausente → rechazado', async () => {
    const dto = plainToInstance(LoginDto, { password: 'Pass1234!' });
    const errors = await validate(dto);
    expect(errors.map((e) => e.property)).toContain('email');
  });

  it('email malformado → rechazado', async () => {
    const dto = plainToInstance(LoginDto, {
      email: 'no-es-un-email',
      password: 'Pass1234!',
    });
    const errors = await validate(dto);
    expect(errors.map((e) => e.property)).toContain('email');
  });

  it('password vacío → rechazado', async () => {
    const dto = plainToInstance(LoginDto, {
      email: 'admin@correo.com',
      password: '',
    });
    const errors = await validate(dto);
    expect(errors.map((e) => e.property)).toContain('password');
  });

  it('password ausente → rechazado', async () => {
    const dto = plainToInstance(LoginDto, { email: 'admin@correo.com' });
    const errors = await validate(dto);
    expect(errors.map((e) => e.property)).toContain('password');
  });
});
