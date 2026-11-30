import { env } from '../config/env';

const API_BASE_URL = env.apiUrl;

const API_TIMEOUT_MS = env.apiTimeoutMs;

// ============================================
// API TYPES
// ============================================

export type ApiMethod =
  | 'GET'
  | 'POST'
  | 'PUT'
  | 'PATCH'
  | 'DELETE';

export type ApiQueryValue =
  | string
  | number
  | boolean
  | null
  | undefined;

export type ApiQuery = Record<
  string,
  ApiQueryValue | readonly ApiQueryValue[]
>;

export interface ApiErrorDetail {
  field: string;
  message: string;
}

export interface ApiSuccessResponse<T> {
  success: true;
  data: T;
}

export interface ApiErrorResponse {
  success: false;

  error: {
    code: string;
    message: string;
    details?: ApiErrorDetail[];
  };
}

export type ApiResponse<T> =
  | ApiSuccessResponse<T>
  | ApiErrorResponse;

export interface ApiRequestOptions {
  method?: ApiMethod;
  query?: ApiQuery;
  body?: unknown;
  ownerToken?: string;
  signal?: AbortSignal;
  timeoutMs?: number;
}

// ============================================
// API CLIENT ERROR
// ============================================

export class ApiClientError extends Error {
  readonly code: string;
  readonly status: number;
  readonly details: ApiErrorDetail[];
  readonly retryAfter: string | null;

  constructor(
    code: string,
    message: string,
    status = 0,
    details: ApiErrorDetail[] = [],
    retryAfter: string | null = null,
  ) {
    super(message);

    this.name = 'ApiClientError';
    this.code = code;
    this.status = status;
    this.details = details;
    this.retryAfter = retryAfter;
  }

  get isNetworkError(): boolean {
    return this.code === 'NETWORK_ERROR';
  }

  get isTimeout(): boolean {
    return this.code === 'REQUEST_TIMEOUT';
  }

  get isAborted(): boolean {
    return this.code === 'REQUEST_ABORTED';
  }

  get isUnauthorized(): boolean {
    return this.status === 401;
  }

  get isForbidden(): boolean {
    return this.status === 403;
  }

  get isNotFound(): boolean {
    return this.status === 404;
  }

  get isConflict(): boolean {
    return this.status === 409;
  }

  get isRateLimited(): boolean {
    return this.status === 429;
  }

  get isServerError(): boolean {
    return this.status >= 500;
  }
}

// ============================================
// RESPONSE VALIDATION
// ============================================

function isRecord(
  value: unknown,
): value is Record<string, unknown> {
  return (
    typeof value === 'object' &&
    value !== null &&
    !Array.isArray(value)
  );
}

function isSuccessResponse<T>(
  value: unknown,
): value is ApiSuccessResponse<T> {
  return (
    isRecord(value) &&
    value.success === true &&
    'data' in value
  );
}

function isErrorDetail(
  value: unknown,
): value is ApiErrorDetail {
  return (
    isRecord(value) &&
    typeof value.field === 'string' &&
    typeof value.message === 'string'
  );
}

function isErrorResponse(
  value: unknown,
): value is ApiErrorResponse {
  if (
    !isRecord(value) ||
    value.success !== false ||
    !isRecord(value.error)
  ) {
    return false;
  }

  return (
    typeof value.error.code === 'string' &&
    typeof value.error.message === 'string' &&
    (
      value.error.details === undefined ||
      (
        Array.isArray(value.error.details) &&
        value.error.details.every(isErrorDetail)
      )
    )
  );
}

// ============================================
// QUERY PARAMETERS
// ============================================

function appendQueryValue(
  params: URLSearchParams,
  key: string,
  value: ApiQueryValue,
): void {
  if (value === undefined || value === null) {
    return;
  }

  params.append(key, String(value));
}

export function buildApiUrl(
  endpoint: string,
  query?: ApiQuery,
): string {
  const path = endpoint.replace(/^\/+/, '');

  if (
    /^[a-z][a-z\d+.-]*:/i.test(path) ||
    path.includes('\\') ||
    path.split('/').some(
      (segment) =>
        segment === '..' ||
        segment === '.',
    )
  ) {
    throw new ApiClientError(
      'INVALID_API_ENDPOINT',
      'Invalid API endpoint.',
    );
  }

  const url = new URL(
    `${API_BASE_URL}/${path}`,
  );

  const baseUrl = new URL(API_BASE_URL);

  if (
    url.origin !== baseUrl.origin ||
    !url.pathname.startsWith(
      `${baseUrl.pathname}/`,
    )
  ) {
    throw new ApiClientError(
      'INVALID_API_ENDPOINT',
      'API endpoint is outside the configured API.',
    );
  }

  if (query) {
    for (const [key, value] of Object.entries(query)) {
      if (
        value === undefined ||
        value === null
      ) {
        continue;
      }

      if (
        typeof value === 'string' ||
        typeof value === 'number' ||
        typeof value === 'boolean'
      ) {
        appendQueryValue(
          url.searchParams,
          key,
          value,
        );

        continue;
      }

      for (const item of value) {
        appendQueryValue(
          url.searchParams,
          key,
          item,
        );
      }
    }
  }

  return url.toString();
}

// ============================================
// REQUEST HEADERS
// ============================================

function createHeaders(
  options: ApiRequestOptions,
): Headers {
  const headers = new Headers({
    Accept: 'application/json',
  });

  if (options.body !== undefined) {
    headers.set(
      'Content-Type',
      'application/json',
    );
  }

  if (options.ownerToken !== undefined) {
    if (
      !/^[a-f0-9]{64}$/i.test(
        options.ownerToken,
      )
    ) {
      throw new ApiClientError(
        'INVALID_OWNER_TOKEN',
        'Invalid anonymous profile token.',
        401,
      );
    }

    headers.set(
      'Authorization',
      `Bearer ${options.ownerToken}`,
    );
  }

  return headers;
}

// ============================================
// RESPONSE BODY
// ============================================

async function readResponse(
  response: Response,
): Promise<unknown> {
  const contentType =
    response.headers.get('content-type');

  if (
    !contentType?.includes('application/json')
  ) {
    throw new ApiClientError(
      response.ok
        ? 'INVALID_API_RESPONSE'
        : 'HTTP_ERROR',
      response.ok
        ? 'The API returned an unexpected response.'
        : `The API returned HTTP ${response.status}.`,
      response.status,
      [],
      response.headers.get('retry-after'),
    );
  }

  try {
    return await response.json();
  } catch (error) {
    if (
      error instanceof Error &&
      error.name === 'AbortError'
    ) {
      throw error;
    }

    throw new ApiClientError(
      'INVALID_API_RESPONSE',
      'The API returned invalid JSON.',
      response.status,
    );
  }
}

// ============================================
// CORE API REQUEST
// ============================================

export async function apiRequest<T>(
  endpoint: string,
  options: ApiRequestOptions = {},
): Promise<T> {
  const method = options.method ?? 'GET';

  const timeoutMs =
    options.timeoutMs ?? API_TIMEOUT_MS;

  const url = buildApiUrl(
    endpoint,
    options.query,
  );

  const headers = createHeaders(options);

  const controller = new AbortController();

  let timedOut = false;

  function abortRequest(): void {
    controller.abort();
  }

  if (options.signal?.aborted) {
    throw new ApiClientError(
      'REQUEST_ABORTED',
      'The request was cancelled.',
    );
  }

  options.signal?.addEventListener(
    'abort',
    abortRequest,
    { once: true },
  );

  const timeout = setTimeout(() => {
    timedOut = true;

    controller.abort();
  }, timeoutMs);

  try {
    const response = await fetch(url, {
      method,
      headers,

      body:
        options.body === undefined
          ? undefined
          : JSON.stringify(options.body),

      signal: controller.signal,
      credentials: 'omit',
      redirect: 'error',

      cache:
        options.ownerToken !== undefined ||
        method !== 'GET'
          ? 'no-store'
          : 'default',
    });

    const payload = await readResponse(
      response,
    );

    if (isErrorResponse(payload)) {
      throw new ApiClientError(
        payload.error.code,
        payload.error.message,
        response.status,
        payload.error.details ?? [],
        response.headers.get('retry-after'),
      );
    }

    if (!response.ok) {
      throw new ApiClientError(
        'HTTP_ERROR',
        `The API returned HTTP ${response.status}.`,
        response.status,
        [],
        response.headers.get('retry-after'),
      );
    }

    if (!isSuccessResponse<T>(payload)) {
      throw new ApiClientError(
        'INVALID_API_RESPONSE',
        'Unexpected API response structure.',
        response.status,
      );
    }

    return payload.data;
  } catch (error) {
    if (timedOut) {
      throw new ApiClientError(
        'REQUEST_TIMEOUT',
        'The API request timed out. Please try again.',
      );
    }

    if (controller.signal.aborted) {
      throw new ApiClientError(
        'REQUEST_ABORTED',
        'The request was cancelled.',
      );
    }

    if (error instanceof ApiClientError) {
      throw error;
    }

    throw new ApiClientError(
      'NETWORK_ERROR',
      'Unable to connect to the GreenChargeUK API.',
    );
  } finally {
    clearTimeout(timeout);

    options.signal?.removeEventListener(
      'abort',
      abortRequest,
    );
  }
}

// ============================================
// HTTP METHOD HELPERS
// ============================================

type RequestOptions = Omit<
  ApiRequestOptions,
  'method' | 'body'
>;

export const apiClient = {
  get<T>(
    endpoint: string,
    options: RequestOptions = {},
  ): Promise<T> {
    return apiRequest<T>(endpoint, {
      ...options,
      method: 'GET',
    });
  },

  post<T>(
    endpoint: string,
    body: unknown,
    options: RequestOptions = {},
  ): Promise<T> {
    return apiRequest<T>(endpoint, {
      ...options,
      method: 'POST',
      body,
    });
  },

  put<T>(
    endpoint: string,
    body: unknown,
    options: RequestOptions = {},
  ): Promise<T> {
    return apiRequest<T>(endpoint, {
      ...options,
      method: 'PUT',
      body,
    });
  },

  patch<T>(
    endpoint: string,
    body?: unknown,
    options: RequestOptions = {},
  ): Promise<T> {
    return apiRequest<T>(endpoint, {
      ...options,
      method: 'PATCH',
      body,
    });
  },

  delete<T>(
    endpoint: string,
    options: RequestOptions = {},
  ): Promise<T> {
    return apiRequest<T>(endpoint, {
      ...options,
      method: 'DELETE',
    });
  },
};
