/**
 * backend/src/users/schemas/account.schema.ts
 * Colección Account (BC-01, ADR-005): email único (LIT-22), passwordHash,
 * role, status (CV-13), isActive (LIT-22, soft delete UNIT-02 SPEC-02-02).
 */
import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { HydratedDocument } from 'mongoose';

import type { Role } from '../../common/roles.constants';

@Schema({ collection: 'accounts', timestamps: true })
export class Account {
  _id?: string;

  @Prop({ required: true, unique: true, index: true, lowercase: true, trim: true })
  email!: string;

  @Prop({ required: true })
  passwordHash!: string;

  @Prop({ required: true, enum: ['Reader', 'Author', 'Editor', 'Admin'] })
  role!: Role;

  @Prop({ required: true, enum: ['Active', 'Inactive'] })
  status!: 'Active' | 'Inactive';

  @Prop({ required: true, default: true })
  isActive!: boolean;
}

export type AccountDocument = HydratedDocument<Account>;
export const AccountSchema = SchemaFactory.createForClass(Account);
