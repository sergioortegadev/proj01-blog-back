/**
 * backend/src/auth/auth.module.ts — módulo Auth (US-01-01-BE, ADR-007).
 * JWT real: JwtModule (JWT_SECRET vía @nestjs/config), PassportModule,
 * estrategias jwt y jwt-refresh, AuthService, AuthController.
 * El VerificationController temporal (SLICE-AC-02) fue eliminado.
 * Registra el schema Account directamente (MongooseModule.forFeature) para
 * mantener el desacoplamiento CV-19b (sin imports entre módulos de negocio).
 */
import { Module } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { JwtModule } from '@nestjs/jwt';
import { PassportModule } from '@nestjs/passport';
import { MongooseModule } from '@nestjs/mongoose';

import { Account, AccountSchema } from '../users/schemas/account.schema';
import { AuthController } from './auth.controller';
import { AuthService } from './auth.service';
import { JwtRefreshStrategy } from './jwt-refresh.strategy';
import { JwtStrategy } from './jwt.strategy';

@Module({
  imports: [
    PassportModule,
    JwtModule.registerAsync({
      useFactory: (configService: ConfigService) => ({
        secret: configService.get<string>('JWT_SECRET'),
      }),
      inject: [ConfigService],
    }),
    MongooseModule.forFeature([{ name: Account.name, schema: AccountSchema }]),
  ],
  controllers: [AuthController],
  providers: [AuthService, JwtStrategy, JwtRefreshStrategy],
})
export class AuthModule {}
