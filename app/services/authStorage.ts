import { UsuarioContaEntity } from '@/app/entity/UsuarioContaEntity';

export const AUTH_STORAGE_KEYS = {
    token: 'token',
    refreshToken: 'refreshToken',
    user: 'userConta'
} as const;

const USER_RELOAD_SYNC_MARKER_KEY = 'auth:user-reload-sync-marker';
const USER_DATA_CACHE_KEY_PREFIX = 'auth:user-data-cache:';
export const USER_DATA_CACHE_TTL_MS = 120_000;

type CachedUserData = {
    expiresAt: number;
    user: UsuarioContaEntity;
};

const canUseBrowserStorage = () => typeof window !== 'undefined';

export const readStoredAuthValue = (key: keyof typeof AUTH_STORAGE_KEYS) => {
    if (!canUseBrowserStorage()) {
        return null;
    }

    return localStorage.getItem(AUTH_STORAGE_KEYS[key]);
};

export const writeStoredAuthValue = (key: keyof typeof AUTH_STORAGE_KEYS, value: string | null) => {
    if (!canUseBrowserStorage()) {
        return;
    }

    if (!value) {
        localStorage.removeItem(AUTH_STORAGE_KEYS[key]);
        return;
    }

    localStorage.setItem(AUTH_STORAGE_KEYS[key], value);
};

export const readStoredUser = (): UsuarioContaEntity | null => {
    const rawStoredUser = readStoredAuthValue('user');

    if (!rawStoredUser) {
        return null;
    }

    try {
        return JSON.parse(rawStoredUser) as UsuarioContaEntity;
    } catch (error) {
        console.error('[authStorage] Falha ao ler userConta do storage:', error);
        return null;
    }
};

export const writeStoredUser = (user: UsuarioContaEntity | null) => {
    if (!user) {
        writeStoredAuthValue('user', null);
        clearCachedUserData();
        return;
    }

    writeStoredAuthValue('user', JSON.stringify(user));
};

const getUserDataCacheKey = (userId: number) => `${USER_DATA_CACHE_KEY_PREFIX}${userId}`;

/**
 * Cache por aba para evitar uma nova leitura de /usuario-conta/{id} a cada F5.
 * O TTL e validado pela aplicacao; o sessionStorage e limpo quando a aba e fechada.
 */
export const readCachedUserData = (userId?: number | null): UsuarioContaEntity | null => {
    if (!canUseBrowserStorage() || !userId) {
        return null;
    }

    const cacheKey = getUserDataCacheKey(userId);
    const rawCachedUser = window.sessionStorage.getItem(cacheKey);

    if (!rawCachedUser) {
        return null;
    }

    try {
        const cachedUser = JSON.parse(rawCachedUser) as CachedUserData;

        if (!cachedUser?.user?.id || cachedUser.user.id !== userId || cachedUser.expiresAt <= Date.now()) {
            window.sessionStorage.removeItem(cacheKey);
            return null;
        }

        return cachedUser.user;
    } catch {
        window.sessionStorage.removeItem(cacheKey);
        return null;
    }
};

export const writeCachedUserData = (user: UsuarioContaEntity) => {
    if (!canUseBrowserStorage() || !user?.id) {
        return;
    }

    const cachedUser: CachedUserData = {
        expiresAt: Date.now() + USER_DATA_CACHE_TTL_MS,
        user
    };

    window.sessionStorage.setItem(getUserDataCacheKey(user.id), JSON.stringify(cachedUser));
};

export const clearCachedUserData = (userId?: number | null) => {
    if (!canUseBrowserStorage()) {
        return;
    }

    if (userId) {
        window.sessionStorage.removeItem(getUserDataCacheKey(userId));
        return;
    }

    Object.keys(window.sessionStorage)
        .filter((key) => key.startsWith(USER_DATA_CACHE_KEY_PREFIX))
        .forEach((key) => window.sessionStorage.removeItem(key));
};

export const hasStoredToken = () => !!readStoredAuthValue('token');

export const hasStoredAuthSession = () => {
    const storedUser = readStoredUser();
    return hasStoredToken() && !!storedUser?.id;
};

export const isReloadNavigation = () => {
    if (typeof window === 'undefined') {
        return false;
    }

    const navigationEntries = window.performance.getEntriesByType('navigation') as PerformanceNavigationTiming[];
    const navigationEntry = navigationEntries[0];

    if (navigationEntry?.type) {
        return navigationEntry.type === 'reload';
    }

    const legacyPerformance = window.performance as Performance & {
        navigation?: {
            type?: number;
        };
    };

    return legacyPerformance.navigation?.type === 1;
};

export const shouldSyncStoredUserOnReload = (userId?: number | null) => {
    if (!userId || !hasStoredAuthSession() || !isReloadNavigation() || typeof window === 'undefined') {
        return false;
    }

    try {
        const currentNavigationMarker = String(window.performance.timeOrigin || Date.now());
        const lastSyncedNavigationMarker = window.sessionStorage.getItem(USER_RELOAD_SYNC_MARKER_KEY);

        if (lastSyncedNavigationMarker === currentNavigationMarker) {
            return false;
        }

        window.sessionStorage.setItem(USER_RELOAD_SYNC_MARKER_KEY, currentNavigationMarker);
        return true;
    } catch {
        return true;
    }
};
