import mongoose, { Schema, type InferSchemaType } from "mongoose";

const authCodeSchema = new Schema({
  code: { type: String, required: true, unique: true },
  codeChallenge: { type: String, required: true },
  clientId: { type: String, required: true },
  redirectUri: { type: String, required: true },
  userId: { type: String, required: true, index: true },
  scopes: { type: [String], default: ["knowhere:read", "knowhere:write"] },
  expiresAt: { type: Date, required: true, index: { expires: 0 } },
}, { timestamps: true });

export type AuthCodeDoc = InferSchemaType<typeof authCodeSchema> & { _id: mongoose.Types.ObjectId };
export const AuthCode = mongoose.model("AuthCode", authCodeSchema);

const refreshTokenSchema = new Schema({
  tokenHash: { type: String, required: true, unique: true },
  clientId: { type: String, required: true },
  userId: { type: String, required: true, index: true },
  scopes: { type: [String], default: ["knowhere:read", "knowhere:write"] },
  expiresAt: { type: Date, required: true, index: { expires: 0 } },
}, { timestamps: true });

export type RefreshTokenDoc = InferSchemaType<typeof refreshTokenSchema> & { _id: mongoose.Types.ObjectId };
export const RefreshToken = mongoose.model("RefreshToken", refreshTokenSchema);

const oauthClientSchema = new Schema({
  clientId: { type: String, required: true, unique: true },
  clientName: { type: String, default: "MCP Client" },
  redirectUris: { type: [String], required: true },
  grantTypes: { type: [String], default: ["authorization_code", "refresh_token"] },
  tokenEndpointAuthMethod: { type: String, default: "none" },
}, { timestamps: true });

export type OAuthClientDoc = InferSchemaType<typeof oauthClientSchema> & { _id: mongoose.Types.ObjectId };
export const OAuthClient = mongoose.model("OAuthClient", oauthClientSchema);
