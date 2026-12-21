import axios, { AxiosResponse, InternalAxiosRequestConfig } from 'axios';
import { BACKEND_BASE_URL } from './backendBaseUrl';
import { getToken, renewToken } from './token';

type RetryableRequestConfig = InternalAxiosRequestConfig & {
    _retry?: boolean;
};

const SENSITIVE_REQUEST_FIELD = /authorization|token|senha|password|secret|api[-_]?key|cookie/i;
const API_DEBUG_STORAGE_KEY = 'dropnotas:api-debug';

const isApiLogEnabled = () => {
    if (process.env.NODE_ENV === 'development') {
        return true;
    }

    if (typeof window === 'undefined') {
        return false;
    }

    return window.localStorage.getItem(API_DEBUG_STORAGE_KEY) === 'true';
};

const sanitizeRequestLogValue = (value: unknown): unknown => {
    if (Array.isArray(value)) {
        return value.map(sanitizeRequestLogValue);
    }

    if (value && typeof value === 'object') {
        return Object.entries(value as Record<string, unknown>).reduce<Record<string, unknown>>((sanitized, [key, item]) => {
            sanitized[key] = SENSITIVE_REQUEST_FIELD.test(key) ? '[oculto]' : sanitizeRequestLogValue(item);
            return sanitized;
        }, {});
    }

    return value;
};

const getAuthorizationLogValue = (request: InternalAxiosRequestConfig) => {
    const authorization = request.headers?.Authorization;

    if (!authorization) {
        return 'ausente';
    }

    return typeof authorization === 'string' && authorization.startsWith('Bearer ')
        ? 'Bearer [token oculto]'
        : '[presente e oculto]';
};

const getThemeLogValues = (value: unknown) => {
    const source = value && typeof value === 'object' ? value as Record<string, unknown> : {};
    const user = source.dadosUsuario && typeof source.dadosUsuario === 'object'
        ? source.dadosUsuario as Record<string, unknown>
        : source.usuario && typeof source.usuario === 'object'
            ? source.usuario as Record<string, unknown>
            : source;

    return {
        tema_componente: user.tema_componente ?? user.tema_Component ?? null,
        esquema_cor: user.esquema_cor ?? user.sequema_cor ?? null,
        usar_cor_primaria: user.usar_cor_primaria ?? user.user_cor_primaria ?? null
    };
};

const api = axios.create({
    baseURL: BACKEND_BASE_URL,
    headers: {
        'Content-Type': 'application/json'
    }
});

const logApiRequest = (request: InternalAxiosRequestConfig) => {
    if (!isApiLogEnabled()) {
        return;
    }
    console.log(request, "request")

    console.log('Request', {
        method: request.method?.toUpperCase(),
        endpoint: request.url,
        authentication: getAuthorizationLogValue(request),
        params: sanitizeRequestLogValue(request.params),
        body: sanitizeRequestLogValue(request.data),
        tema: getThemeLogValues(request.data)
    });
};

const logApiResponse = (response: AxiosResponse) => {
    if (!isApiLogEnabled()) {
        return;
    }

    const status = response.status;
    console.info('Response', {
        method: response.config.method?.toUpperCase(),
        endpoint: response.config.url,
        status,
        success: status === 200 || status === 204,
        statusDescription: status === 204 ? 'sucesso sem conteudo' : status === 200 ? 'sucesso' : 'resposta recebida',
        tema: getThemeLogValues(response.data),
        body: status === 204 ? '[sem conteudo]' : sanitizeRequestLogValue(response.data)
    });
};

const logApiError = (error: any) => {
    if (!isApiLogEnabled() || !axios.isAxiosError(error)) {
        return;
    }
    console.error('Response', {
        method: error.config?.method?.toUpperCase(),
        endpoint: error.config?.url,
        status: error.response?.status ?? null,
        success: false,
        statusDescription: 'erro na requisicao',
        tema: getThemeLogValues(error.response?.data),
        body: sanitizeRequestLogValue(error.response?.data)
    });
};

api.interceptors.request.use(async (request) => {
    if (request.url === '/refresh-token') {
        logApiRequest(request);
        return request;
    }

    const token = await getToken();
    if (token) {
        request.headers.Authorization = `Bearer ${token}`;
    }

    logApiRequest(request);

    return request;
});

api.interceptors.response.use(
    (response) => {
        logApiResponse(response);
        return response;
    },
    async (error) => {
        if (!axios.isAxiosError(error)) {
            return Promise.reject(error);
        }

        logApiError(error);

        const originalRequest = error.config as RetryableRequestConfig | undefined;

        if (!originalRequest) {
            return Promise.reject(error);
        }

        if (originalRequest.url === '/refresh-token') {
            return Promise.reject(error);
        }

        if (error.response?.status === 403) {
            console.warn('[api] Requisicao recusada pelo backend (403). Mantendo a pagina atual para diagnostico.', {
                method: originalRequest.method?.toUpperCase(),
                url: originalRequest.url,
                pathname: typeof window === 'undefined' ? undefined : window.location.pathname,
                status: error.response.status
            });
            return Promise.reject(error);
        }

        if (error.response?.status === 401 && !originalRequest._retry) {
            originalRequest._retry = true;

            const newToken = await renewToken();

            if (!newToken) {
                return Promise.reject(error);
            }

            originalRequest.headers.Authorization = `Bearer ${newToken}`;
            return api(originalRequest);
        }

        return Promise.reject(error);
    }
);

export default api;
