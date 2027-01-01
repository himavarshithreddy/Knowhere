import type {
  Category,
  ExtractedMetadata,
  InstagramActivityItem,
  InstagramIntegrationStatus,
  InstagramPairingResponse,
  InstagramPreferences,
  Resource,
  UserPreferences,
  UserProfile,
} from "@knowhere/shared";

export type AuthProvider = "google" | "coords" | "code";

export type AuthUser = {
  uid: string;
  displayName: string | null;
  email: string | null;
  photoURL: string | null;
  authProvider: AuthProvider;
  linkedGoogleEmail?: string | null;
};

type ResourceInput = {
  type: Resource["type"];
  title?: string;
  description: string;
  categoryId: string;
  url?: string;
  noteBody?: string;
  metadata?: Resource["metadata"];
  locked?: boolean;
  intentType?: string;
  remindAt?: string | null;
};

async function request<T>(path: string, init?: RequestInit): Promise<T> {
  const response = await fetch(path, {
    credentials: "include",
    headers: { "Content-Type": "application/json", ...(init?.headers ?? {}) },
    ...init
  });
  const body = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(body.error ?? "Request failed.");
  return body as T;
}

async function coordsEnter(coords: string, email?: string, idToken?: string) {
  const response = await fetch("/api/auth/coords/enter", {
    method: "POST",
    credentials: "include",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ coords, email, idToken })
  });
  const body = await response.json().catch(() => ({}));
  if (body.needsEmail) return { needsEmail: true as const };
  if (!response.ok) throw new Error(body.error ?? "Request failed.");
  return { ok: true as const, created: Boolean(body.created) };
}

export const api = {
  createSession: (idToken: string) =>
    request<{ ok: boolean }>("/api/auth/session", { method: "POST", body: JSON.stringify({ idToken }) }),
  coordsEnter,
  passkeyRegisterOptions: (coords: string, email?: string) =>
    request<{ challengeId: string; options: any }>("/api/auth/coords/passkey/register/options", {
      method: "POST", body: JSON.stringify({ coords, ...(email ? { email } : {}) })
    }),
  passkeyRegisterVerify: (challengeId: string, response: unknown, deviceName?: string) =>
    request<{ ok: boolean; created: boolean; coords: string }>("/api/auth/coords/passkey/register/verify", {
      method: "POST", body: JSON.stringify({ challengeId, response, deviceName })
    }),
  passkeyLoginOptions: (coords?: string) =>
    request<{ challengeId?: string; options?: any; isNewCoords?: boolean; legacyNoPasskey?: boolean }>("/api/auth/coords/passkey/login/options", {
      method: "POST", body: JSON.stringify(coords ? { coords } : {})
    }),
  passkeyLoginVerify: (challengeId: string, response: unknown) =>
    request<{ ok: boolean; uid: string }>("/api/auth/coords/passkey/login/verify", {
      method: "POST", body: JSON.stringify({ challengeId, response })
    }),
  getPasskeys: () =>
    request<{ recoveryEmail: string | null; passkeys: Array<{ credentialId: string; deviceName: string; createdAt: string }> }>("/api/auth/coords/passkeys"),
  addPasskeyOptions: () =>
    request<{ challengeId: string; options: any }>("/api/auth/coords/passkey/add/options", { method: "POST" }),
  addPasskeyVerify: (challengeId: string, response: unknown, deviceName?: string) =>
    request<{ ok: boolean; passkey: { credentialId: string; deviceName: string; createdAt: string } }>("/api/auth/coords/passkey/add/verify", {
      method: "POST", body: JSON.stringify({ challengeId, response, deviceName })
    }),
  deletePasskey: (credentialId: string) =>
    request<{ ok: boolean }>(`/api/auth/coords/passkeys/${encodeURIComponent(credentialId)}`, { method: "DELETE" }),
  updateRecoveryEmail: (email: string) =>
    request<{ ok: boolean; recoveryEmail: string }>("/api/auth/coords/recovery-email", {
      method: "POST", body: JSON.stringify({ email })
    }),
  coordsRecoverPrepare: (email: string) =>
    request<{ ok: boolean; message: string }>("/api/auth/coords/recover/prepare", { method: "POST", body: JSON.stringify({ email }) }),
  coordsRecoverIdentify: (idToken: string) =>
    request<{ ok: boolean; coords: string; hasPasskeys: boolean }>("/api/auth/coords/recover/identify", {
      method: "POST", body: JSON.stringify({ idToken })
    }),
  coordsRecoverComplete: (coords?: string, idToken?: string, revokePasskeys?: boolean) =>
    request<{ ok: boolean; coords: string; passkeysRevoked?: boolean }>("/api/auth/coords/recover/complete", {
      method: "POST",
      body: JSON.stringify({
        ...(coords ? { coords } : {}),
        idToken,
        ...(revokePasskeys !== undefined ? { revokePasskeys } : {})
      })
    }),
  linkGoogle: (idToken: string) =>
    request<{ ok: boolean; linkedGoogleEmail: string | null; email: string }>("/api/auth/link-google", {
      method: "POST", body: JSON.stringify({ idToken })
    }),
  unlinkGoogle: () =>
    request<{ ok: boolean }>("/api/auth/link-google", { method: "DELETE" }),
  coordsSuggestions: (count = 4) =>
    request<{ suggestions: string[] }>(`/api/auth/coords/suggestions?count=${count}`),
  getMe: () => request<{ uid: string; displayName: string; email: string; photoURL: string | null; authProvider: AuthProvider; linkedGoogleEmail?: string | null; profile: UserProfile }>("/api/auth/me"),
  logout: () => request<{ ok: boolean }>("/api/auth/logout", { method: "POST" }),

  getProfile: () => request<UserProfile>("/api/me"),
  updateProfile: (patch: { preferences?: Partial<UserPreferences>; onboardingComplete?: boolean; timezone?: string }) =>
    request<UserProfile>("/api/me", { method: "PATCH", body: JSON.stringify(patch) }),

  getCategories: () => request<Category[]>("/api/categories"),
  createCategory: (name: string) => request<Category>("/api/categories", { method: "POST", body: JSON.stringify({ name }) }),
  renameCategory: (id: string, name: string) => request<Category>(`/api/categories/${id}`, { method: "PATCH", body: JSON.stringify({ name }) }),
  reorderCategories: (order: string[]) => request<Category[]>("/api/categories/reorder", { method: "PATCH", body: JSON.stringify({ order }) }),
  deleteCategory: (id: string, destinationId: string) =>
    request<{ ok: boolean }>(`/api/categories/${id}`, { method: "DELETE", body: JSON.stringify({ destinationId }) }),

  getResources: (filters?: { intentType?: string; actionStatus?: string }) => {
    const params = new URLSearchParams();
    if (filters?.intentType) params.append("intentType", filters.intentType);
    if (filters?.actionStatus) params.append("actionStatus", filters.actionStatus);
    const query = params.toString() ? `?${params.toString()}` : "";
    return request<Resource[]>(`/api/resources${query}`);
  },
  createResource: (input: ResourceInput) => request<Resource>("/api/resources", { method: "POST", body: JSON.stringify(input) }),
  updateResource: (id: string, patch: Partial<Resource>) =>
    request<Resource>(`/api/resources/${id}`, { method: "PATCH", body: JSON.stringify(patch) }),
  deleteResource: (id: string) => request<{ ok: boolean }>(`/api/resources/${id}`, { method: "DELETE" }),
  emptyTrash: () => request<{ ok: boolean }>("/api/resources/trash/empty", { method: "DELETE" }),
  recordView: (id: string, type?: string) => request<{ ok: boolean; viewCount: number; lastViewedAt: string }>(`/api/resources/${id}/view`, { method: "POST", body: type ? JSON.stringify({ type }) : undefined }),
  trackSearch: (query: string, resultsCount: number) => request<{ ok: boolean }>("/api/stats/search", { method: "POST", body: JSON.stringify({ query, resultsCount }) }),

  getDashboardData: () => request<{ 
    transmissions: { resource: Resource, reason: string }[], 
    activeMissions: Resource[], 
    brokenPromises: Resource[],
    opportunities: Resource[],
    weeklyRecap: {
      newSavesThisWeek: number;
      reviewedThisWeek: number;
      projectsStarted: number;
      projectsCompleted: number;
      itemsGoneDormant: number;
      topTagsThisWeek: string[];
    };
  }>("/api/rediscovery/dashboard"),

  getInterests: () => request<{ interests: { topic: string; tags: string[]; resourceCount: number; recentActivity: boolean; }[] }>("/api/interests"),
  getRelatedResources: (id: string) => request<{ related: Resource[] }>(`/api/interests/${id}/related`),
  
  getStats: () => request<{
    total: number;
    byIntent: Record<string, number>;
    byStatus: Record<string, number>;
    actionRate: number;
    completionRate: number;
    forgottenCount: number;
  }>("/api/stats"),

  extractMetadata: (url: string) => request<ExtractedMetadata>("/api/metadata/extract", { method: "POST", body: JSON.stringify({ url }) }),
  exportLibrary: (format: "json" | "csv") => request<{ format: string; content: string }>(`/api/export?format=${format}`),
  deleteAccount: () => request<{ ok: boolean }>("/api/account", { method: "DELETE" }),

  setupVault: (pin: string) => request<{ ok: boolean }>("/api/vault/setup", { method: "POST", body: JSON.stringify({ pin }) }),
  verifyVault: (pin: string) => request<{ ok: boolean }>("/api/vault/verify", { method: "POST", body: JSON.stringify({ pin }) }),
  resetVault: () => request<{ ok: boolean }>("/api/vault/reset", { method: "POST" }),

  getVapidPublicKey: () => request<{ publicKey: string }>("/api/push/public-key"),
  subscribePush: (subscription: PushSubscription) => request<{ ok: boolean }>("/api/push/subscribe", { method: "POST", body: JSON.stringify(subscription.toJSON()) }),
  unsubscribePush: (endpoint: string) => request<{ ok: boolean }>("/api/push/unsubscribe", { method: "POST", body: JSON.stringify({ endpoint }) }),
  sendTestPush: () => request<{ ok: boolean; sentCount: number; failCount?: number }>("/api/push/test", { method: "POST" }),
  triggerDailyPush: () => request<{ ok: boolean; sentCount: number; failCount?: number; message?: string }>("/api/push/trigger-daily", { method: "POST" }),

  getInstagramStatus: () => request<InstagramIntegrationStatus>("/api/integrations/instagram"),
  createInstagramPairing: () => request<InstagramPairingResponse>("/api/integrations/instagram/pair", { method: "POST" }),
  cancelInstagramPairing: () => request<{ ok: boolean }>("/api/integrations/instagram/pair", { method: "DELETE" }),
  disconnectInstagram: () => request<{ ok: boolean; disconnected: boolean }>("/api/integrations/instagram", { method: "DELETE" }),
  updateInstagramPreferences: (patch: Partial<InstagramPreferences>) =>
    request<InstagramPreferences>("/api/integrations/instagram/preferences", { method: "PATCH", body: JSON.stringify(patch) }),
  getInstagramActivity: () => request<{ activity: InstagramActivityItem[] }>("/api/integrations/instagram/activity"),
  retryInstagramActivity: (eventId: string) =>
    request<{ ok: boolean; status: string }>(`/api/integrations/instagram/activity/${encodeURIComponent(eventId)}/retry`, { method: "POST" }),

  uploadFile(resourceId: string, file: File, onProgress: (value: number) => void) {
    return new Promise<Resource>((resolve, reject) => {
      const xhr = new XMLHttpRequest();
      const form = new FormData();
      form.append("file", file);
      xhr.upload.onprogress = (event) => {
        if (event.lengthComputable) onProgress(Math.round(event.loaded / event.total * 100));
      };
      xhr.onload = () => {
        try {
          const body = JSON.parse(xhr.responseText);
          if (xhr.status >= 200 && xhr.status < 300) resolve(body);
          else reject(new Error(body.error ?? "Upload failed."));
        } catch {
          reject(new Error("Upload failed."));
        }
      };
      xhr.onerror = () => reject(new Error("Upload failed."));
      xhr.open("POST", `/api/resources/${resourceId}/upload`);
      xhr.withCredentials = true;
      xhr.send(form);
    });
  }
};
