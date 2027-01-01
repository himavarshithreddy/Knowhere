import mongoose, { Schema, type InferSchemaType } from "mongoose";

const instagramAppCredentialSchema = new Schema({
  key: { type: String, required: true, unique: true, default: "official" },
  accountId: { type: String, default: "" },
  encryptedAccessToken: { type: String, required: true },
  tokenType: { type: String, enum: ["instagram_user", "page"], default: "instagram_user" },
  status: {
    type: String,
    enum: ["active", "expiring_soon", "expired", "unconfigured", "invalid"],
    default: "active",
  },
  expiresAt: { type: Date, default: null },
  lastRefreshedAt: { type: Date, default: null },
  lastError: { type: String, default: null },
}, { timestamps: true });

export type InstagramAppCredentialDoc = InferSchemaType<typeof instagramAppCredentialSchema> & {
  _id: mongoose.Types.ObjectId;
  createdAt: Date;
  updatedAt: Date;
};
export const InstagramAppCredential = mongoose.model("InstagramAppCredential", instagramAppCredentialSchema);

const instagramPreferencesSubSchema = new Schema({
  autoSave: { type: Boolean, default: true },
  saveReels: { type: Boolean, default: true },
  savePosts: { type: Boolean, default: true },
  defaultCategoryId: { type: String, default: null },
}, { _id: false });

const instagramAccountLinkSchema = new Schema({
  userId: { type: String, required: true, unique: true, index: true },
  igsid: { type: String, required: true, unique: true, index: true },
  username: { type: String, default: null },
  displayName: { type: String, default: null },
  profilePicUrl: { type: String, default: null },
  status: { type: String, enum: ["connected"], default: "connected" },
  linkedAt: { type: Date, required: true, default: () => new Date() },
  lastInteractionAt: { type: Date, default: null },
  preferences: { type: instagramPreferencesSubSchema, default: () => ({}) },
}, { timestamps: true });

export type InstagramAccountLinkDoc = InferSchemaType<typeof instagramAccountLinkSchema> & {
  _id: mongoose.Types.ObjectId;
  createdAt: Date;
  updatedAt: Date;
};
export const InstagramAccountLink = mongoose.model("InstagramAccountLink", instagramAccountLinkSchema);

const instagramPairingCodeSchema = new Schema({
  userId: { type: String, required: true, index: true },
  codeHash: { type: String, required: true, unique: true },
  status: { type: String, enum: ["pending", "consumed", "expired", "revoked"], default: "pending", index: true },
  expiresAt: { type: Date, required: true, index: { expireAfterSeconds: 0 } },
  usedAt: { type: Date, default: null },
  consumedByIgsid: { type: String, default: null },
}, { timestamps: true });

instagramPairingCodeSchema.index({ userId: 1, status: 1 });

export type InstagramPairingCodeDoc = InferSchemaType<typeof instagramPairingCodeSchema> & {
  _id: mongoose.Types.ObjectId;
  createdAt: Date;
  updatedAt: Date;
};
export const InstagramPairingCode = mongoose.model("InstagramPairingCode", instagramPairingCodeSchema);

const instagramPairingAttemptSchema = new Schema({
  igsid: { type: String, required: true, unique: true, index: true },
  failedCount: { type: Number, required: true, default: 0 },
  windowStartAt: { type: Date, required: true, default: () => new Date() },
  lockedUntil: { type: Date, default: null },
  expiresAt: { type: Date, required: true, index: { expireAfterSeconds: 0 } },
}, { timestamps: true });

export type InstagramPairingAttemptDoc = InferSchemaType<typeof instagramPairingAttemptSchema> & {
  _id: mongoose.Types.ObjectId;
  createdAt: Date;
  updatedAt: Date;
};
export const InstagramPairingAttempt = mongoose.model("InstagramPairingAttempt", instagramPairingAttemptSchema);

const normalizedInstagramItemSchema = new Schema({
  itemIndex: { type: Number, required: true },
  kind: {
    type: String,
    enum: ["reel", "post", "media_image", "media_video", "unsupported"],
    required: true,
  },
  supported: { type: Boolean, required: true },
  mediaId: { type: String, default: null },
  title: { type: String, default: null },
  caption: { type: String, default: null },
  suppliedUrl: { type: String, default: null },
  canonicalUrl: { type: String, default: null },
  rawType: { type: String, default: "" },
  attachmentMetadata: { type: Schema.Types.Mixed, default: undefined },
}, { _id: false });

const instagramInboundEventSchema = new Schema({
  eventKey: { type: String, required: true, unique: true },
  mid: { type: String, default: "", index: true },
  igsid: { type: String, required: true, index: true },
  recipientId: { type: String, default: "" },
  userId: { type: String, default: null, index: true },
  eventKind: {
    type: String,
    enum: ["message", "echo", "read", "reaction", "delivery", "other"],
    required: true,
  },
  classification: {
    type: String,
    enum: ["pairing_code", "text", "reel", "post", "media_image", "media_video", "unsupported", "non_content"],
    required: true,
  },
  messageText: { type: String, default: null },
  normalizedItems: { type: [normalizedInstagramItemSchema], default: [] },
  rawPayload: { type: Schema.Types.Mixed, default: undefined },
  status: {
    type: String,
    enum: [
      "received",
      "queued",
      "processing",
      "processed",
      "saved",
      "duplicate",
      "skipped",
      "unsupported",
      "unlinked",
      "failed",
      "dead_letter",
    ],
    default: "queued",
    index: true,
  },
  attempts: { type: Number, default: 0 },
  maxAttempts: { type: Number, default: 5 },
  nextRetryAt: { type: Date, default: null, index: true },
  lastError: { type: String, default: null },
  resourceIds: { type: [String], default: [] },
  replyStatus: {
    type: String,
    enum: ["none", "sent", "failed", "skipped_window"],
    default: "none",
  },
  replyError: { type: String, default: null },
  receivedAt: { type: Date, required: true, default: () => new Date() },
  processedAt: { type: Date, default: null },
}, { timestamps: true });

instagramInboundEventSchema.index({ userId: 1, receivedAt: -1 });
instagramInboundEventSchema.index({ status: 1, nextRetryAt: 1 });

export type InstagramInboundEventDoc = InferSchemaType<typeof instagramInboundEventSchema> & {
  _id: mongoose.Types.ObjectId;
  createdAt: Date;
  updatedAt: Date;
};
export const InstagramInboundEvent = mongoose.model("InstagramInboundEvent", instagramInboundEventSchema);
