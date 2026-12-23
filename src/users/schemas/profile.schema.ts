/**
 * backend/src/users/schemas/profile.schema.ts
 * Colección Profile (BC-01, ADR-005): datos de perfil del usuario.
 */
import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { HydratedDocument } from 'mongoose';

@Schema({ collection: 'profiles', timestamps: true })
export class Profile {
  _id?: string;

  @Prop({ required: true, index: true })
  accountId!: string;

  @Prop({ required: true, trim: true })
  firstName!: string;

  @Prop({ required: true, trim: true })
  lastName!: string;

  @Prop({ default: '' })
  bio?: string;

  @Prop({ default: '' })
  avatarUrl?: string;
}

export type ProfileDocument = HydratedDocument<Profile>;
export const ProfileSchema = SchemaFactory.createForClass(Profile);
