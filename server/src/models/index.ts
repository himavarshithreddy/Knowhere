import mongoose, { Schema, type InferSchemaType } from "mongoose";

const preferencesSchema = new Schema({
  density: { type: String, default: "comfortable" },
  view: { type: String, default: "grid" },
  lastCategoryId: String
}, { _id: false });

const passkeySchema = new Schema({
  credentialId: { type: String, required: true },
  publicKey: { type: String, required: true },
  counter: { type: Number, required: true, default: 0 },
  transports: { type: [String], default: [] },
  deviceName: { type: String, default: "Passkey" },
  createdAt: { type: Date, default: () => new Date() }
}, { _id: false });

const userSchema = new Schema({
  uid: { type: String, required: true, unique: true, index: true },
  authProvider: { type: String, enum: ["google", "coords", "code"], required: true, default: "google" },
  accessCodeLookup: { type: String, unique: true, sparse: true },
  accessCodeHash: { type: String, sparse: true },
  displayName: { type: String, required: true },
  email: { type: String, default: "", index: true },
  firebaseUid: { type: String, sparse: true, index: true },
  linkedGoogleEmail: { type: String, default: null },
  photoURL: { type: String, default: null },
  onboardingComplete: { type: Boolean, default: false },
  vaultPin: { type: String, sparse: true },
  passkeys: { type: [passkeySchema], default: [] },
  preferences: { type: preferencesSchema, default: () => ({}) },
  pushSubscriptions: {
    type: [{
      endpoint: { type: String, required: true },
      keys: {
        p256dh: { type: String, required: true },
        auth: { type: String, required: true }
      }
    }],
    default: []
  },
  fcmTokens: { type: [String], default: [] },
  timezone: { type: String, default: "UTC" }
}, { timestamps: true });

userSchema.index({ "passkeys.credentialId": 1 }, { sparse: true });

export type UserDoc = InferSchemaType<typeof userSchema> & { _id: mongoose.Types.ObjectId; createdAt: Date; updatedAt: Date };
export const User = mongoose.model("User", userSchema);

const categorySchema = new Schema({
  categoryId: { type: String, required: true },
  userId: { type: String, required: true, index: true },
  name: { type: String, required: true },
  normalizedName: { type: String, required: true },
  order: { type: Number, required: true },
  isDefault: { type: Boolean, default: false }
}, { timestamps: true });

categorySchema.index({ userId: 1, categoryId: 1 }, { unique: true });
categorySchema.index({ userId: 1, normalizedName: 1 });

export type CategoryDoc = InferSchemaType<typeof categorySchema> & { _id: mongoose.Types.ObjectId; createdAt: Date; updatedAt: Date };
export const Category = mongoose.model("Category", categorySchema);

const metadataSchema = new Schema({
  title: String,
  description: String,
  imageUrl: String,
  faviconUrl: String,
  siteName: String,
  author: String
}, { _id: false });

const resourceSourceSchema = new Schema({
  platform: { type: String, enum: ["instagram"] },
  ingestionMethod: { type: String, enum: ["instagram_dm"] },
  contentType: { type: String, enum: ["reel", "post", "media_image", "media_video"] },
  mediaId: String,
  messageId: String,
  senderIgsid: String,
  suppliedUrl: String,
  permalinkStatus: { type: String, enum: ["resolved", "pending_resolution", "unavailable"], default: "pending_resolution" },
  receivedAt: Date,
  attachmentMetadata: { type: Schema.Types.Mixed, default: undefined }
}, { _id: false });

const resourceSchema = new Schema({
  userId: { type: String, required: true, index: true },
  ownerId: { type: String, required: true },
  type: { type: String, required: true, enum: ["link", "note", "image", "pdf"] },
  embedding: { type: [Number], default: null, select: false },
  title: { type: String, default: "" },
  description: { type: String, default: "" },
  aiDescription: { type: String },
  categoryId: { type: String, required: true },
  url: String,
  noteBody: String,
  fileName: String,
  fileSize: Number,
  contentType: String,
  storagePath: String,
  downloadUrl: String,
  metadata: metadataSchema,
  source: resourceSourceSchema,
  favorite: { type: Boolean, default: false },
  archived: { type: Boolean, default: false },
  locked: { type: Boolean, default: false },
  intentType: { type: String, enum: ["unclassified", "knowledge", "mission"], default: "unclassified" },
  actionStatus: { type: String, enum: ["saved", "reviewed", "in_progress", "applied", "completed", "dormant", "archived"], default: "saved" },
  lastViewedAt: { type: Date, default: null },
  viewCount: { type: Number, default: 0 },
  tags: { type: [String], default: [] },
  lastStatusChangeAt: { type: Date, default: null },
  targetDate: { type: Date, default: null },
  remindAt: { type: Date, default: null },
  milestones: { type: [{ id: String, text: String, completed: { type: Boolean, default: false } }], default: [] },
  transcript: { type: String, select: false },
  transcriptionStatus: { type: String, enum: ["none", "pending", "processing", "completed", "failed"], default: "none" },
  transcriptionAttempts: { type: Number, default: 0 },
  transcriptionNextRetryAt: { type: Date, default: null },
  transcriptionError: { type: String, default: null },
  deletedAt: { type: Date, default: null }
}, { timestamps: true });

resourceSchema.index({ userId: 1, createdAt: -1 });
resourceSchema.index({ deletedAt: 1 });
resourceSchema.index({ userId: 1, intentType: 1 });
resourceSchema.index({ userId: 1, actionStatus: 1 });
resourceSchema.index({ userId: 1, lastViewedAt: 1 });
resourceSchema.index({ userId: 1, tags: 1 });
resourceSchema.index({ remindAt: 1 });
resourceSchema.index({ transcriptionStatus: 1, transcriptionNextRetryAt: 1 });
resourceSchema.index({ userId: 1, "source.mediaId": 1 }, { sparse: true });
resourceSchema.index({ userId: 1, url: 1 }, { sparse: true });

export type ResourceDoc = InferSchemaType<typeof resourceSchema> & { _id: mongoose.Types.ObjectId; createdAt: Date; updatedAt: Date };
export const Resource = mongoose.model("Resource", resourceSchema);

export * from "./EventLog.js";
export * from "./Instagram.js";
