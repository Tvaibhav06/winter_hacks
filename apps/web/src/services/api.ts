import axios, { AxiosError, AxiosInstance, InternalAxiosRequestConfig } from 'axios';
import { fetchAuthSession } from 'aws-amplify/auth';
import type {
  ApiResponse,
  ClaimRecord,
  ClaimRequestDTO,
  InventoryLot,
  ShelterNeed,
  UserRole,
} from '@blanket-run/shared';

export interface UserProfile {
  userId: string;
  email: string;
  name: string;
  role: UserRole;
  shelterId?: string;
  collectionPointIds: string[];
}

export interface CreateLotDTO {
  cpId: string;
  itemType: 'BLANKET' | 'JACKET';
  size?: 'ADULT' | 'CHILD';
  condition: 'NEW' | 'GOOD' | 'FAIR' | 'DAMAGED';
  totalQty: number;
}

export interface CreateNeedDTO {
  itemType: 'BLANKET' | 'JACKET';
  size?: 'ADULT' | 'CHILD';
  requiredQty: number;
  priority?: number;
  deadline?: string;
}

export class ApiClientError extends Error {
  public readonly status: number;
  public readonly code: string;
  public readonly correlationId?: string;
  public readonly details?: Record<string, unknown>;

  constructor(
    message: string,
    status: number,
    code = 'INTERNAL_ERROR',
    correlationId?: string,
    details?: Record<string, unknown>
  ) {
    super(message);
    this.name = 'ApiClientError';
    this.status = status;
    this.code = code;
    this.correlationId = correlationId;
    this.details = details;
  }

  get isNotImplemented(): boolean {
    return this.status === 501 || this.code === 'NOT_IMPLEMENTED';
  }

  get isUnauthorized(): boolean {
    return this.status === 401 || this.code === 'UNAUTHENTICATED';
  }

  get isForbidden(): boolean {
    return this.status === 403 || this.code === 'FORBIDDEN';
  }

  get isNotFound(): boolean {
    return this.status === 404 || this.code === 'NOT_FOUND';
  }
}

export type TokenProvider = (forceRefresh?: boolean) => Promise<string | null>;
export type UnauthorizedHandler = () => void;

export async function defaultTokenProvider(forceRefresh = false): Promise<string | null> {
  try {
    const session = await fetchAuthSession({ forceRefresh });
    const idToken = session.tokens?.idToken?.toString();
    const accessToken = session.tokens?.accessToken?.toString();
    return idToken || accessToken || null;
  } catch {
    return null;
  }
}

interface RetryableConfig extends InternalAxiosRequestConfig {
  _retried?: boolean;
}

export function createApiClient(options?: {
  baseURL?: string;
  getToken?: TokenProvider;
  onUnauthorized?: UnauthorizedHandler;
}): AxiosInstance {
  const baseURL = options?.baseURL ?? (import.meta.env.VITE_API_URL || '');
  const getToken = options?.getToken ?? defaultTokenProvider;

  const instance = axios.create({
    baseURL,
    headers: {
      'Content-Type': 'application/json',
    },
    timeout: 15000,
  });

  instance.interceptors.request.use(async (config) => {
    if (!(config as RetryableConfig)._retried) {
      const token = await getToken(false);
      if (token) {
        config.headers = config.headers || {};
        config.headers.Authorization = `Bearer ${token}`;
      }
    }
    return config;
  });

  instance.interceptors.response.use(
    (response) => response,
    async (error: AxiosError<ApiResponse<unknown>>) => {
      const originalConfig = error.config as RetryableConfig | undefined;
      const status = error.response?.status ?? 0;

      if (status === 401 && originalConfig && !originalConfig._retried) {
        originalConfig._retried = true;
        const refreshedToken = await getToken(true);
        if (refreshedToken) {
          originalConfig.headers = originalConfig.headers || {};
          originalConfig.headers.Authorization = `Bearer ${refreshedToken}`;
          return instance.request(originalConfig);
        }
        options?.onUnauthorized?.();
      } else if (status === 401) {
        options?.onUnauthorized?.();
      }

      const apiErr = error.response?.data?.error;
      const message =
        apiErr?.message ||
        (status === 0
          ? 'Network error: unable to reach the Blanket Run API.'
          : error.message || 'API request failed');

      throw new ApiClientError(
        message,
        status,
        apiErr?.code || (status === 0 ? 'NETWORK_ERROR' : 'API_ERROR'),
        apiErr?.correlationId,
        apiErr as Record<string, unknown> | undefined
      );
    }
  );

  return instance;
}

let unauthorizedCallback: UnauthorizedHandler | undefined;

export function setApiUnauthorizedHandler(handler?: UnauthorizedHandler): void {
  unauthorizedCallback = handler;
}

export const apiClient = createApiClient({
  onUnauthorized: () => unauthorizedCallback?.(),
});

export const api = {
  async getMe(): Promise<UserProfile> {
    const res = await apiClient.get<ApiResponse<UserProfile>>('/api/v1/me');
    return res.data.data;
  },

  async browseLots(filters?: {
    itemType?: string;
    size?: string;
    condition?: string;
    availableOnly?: boolean;
  }): Promise<InventoryLot[]> {
    const params: Record<string, string> = {};
    if (filters?.itemType && filters.itemType !== 'ALL') params.itemType = filters.itemType;
    if (filters?.size && filters.size !== 'ALL') params.size = filters.size;
    if (filters?.condition && filters.condition !== 'ALL') params.condition = filters.condition;
    if (filters?.availableOnly) params.availableOnly = 'true';
    const res = await apiClient.get<ApiResponse<InventoryLot[]>>('/api/v1/inventory-lots', { params });
    return res.data.data;
  },

  async getLot(lotId: string): Promise<InventoryLot> {
    const res = await apiClient.get<ApiResponse<InventoryLot>>(`/api/v1/inventory-lots/${encodeURIComponent(lotId)}`);
    return res.data.data;
  },

  async browseNeeds(): Promise<ShelterNeed[]> {
    const res = await apiClient.get<ApiResponse<ShelterNeed[]>>('/api/v1/shelter-needs');
    return res.data.data;
  },

  async createClaim(
    payload: ClaimRequestDTO,
    idempotencyKey: string
  ): Promise<{
    claimId: string;
    status: string;
    lotId: string;
    needId: string;
    quantity: number;
    expiresAt: string;
  }> {
    const res = await apiClient.post<
      ApiResponse<{
        claimId: string;
        status: string;
        lotId: string;
        needId: string;
        quantity: number;
        expiresAt: string;
      }>
    >('/api/v1/claims', payload, {
      headers: {
        'Idempotency-Key': idempotencyKey,
      },
    });
    return res.data.data;
  },

  async getMyClaims(): Promise<ClaimRecord[]> {
    const res = await apiClient.get<ApiResponse<ClaimRecord[]>>('/api/v1/claims/mine');
    return res.data.data;
  },

  async getClaim(claimId: string): Promise<ClaimRecord> {
    const res = await apiClient.get<ApiResponse<ClaimRecord>>(`/api/v1/claims/${encodeURIComponent(claimId)}`);
    return res.data.data;
  },

  async cancelClaim(claimId: string): Promise<ClaimRecord> {
    const res = await apiClient.post<ApiResponse<ClaimRecord>>(`/api/v1/claims/${encodeURIComponent(claimId)}/cancel`);
    return res.data.data;
  },
};
