/*
 * Copyright (C) Contributors to the Suwayomi project
 *
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/.
 */

import { msg } from '@lingui/core/macro';
import type { MessageDescriptor } from '@lingui/core';
import { AppRoutes } from '@/base/AppRoute.constants.ts';
import { SearchParam } from '@/base/Base.types.ts';
import { requestManager } from '@/lib/requests/RequestManager.ts';

/** Password / break-glass login (skips OIDC auto-redirect). */
export const breakglassLoginPath = (): string =>
    `${AppRoutes.authentication.children.login.path}?${SearchParam.LOCAL}=1`;

const OIDC_LOGIN_VERIFIER_KEY = 'suwayomi.oidcLoginVerifier';

const bytesToHex = (bytes: ArrayBuffer | Uint8Array): string => {
    const view = bytes instanceof Uint8Array ? bytes : new Uint8Array(bytes);
    return [...view].map((b) => b.toString(16).padStart(2, '0')).join('');
};

/** Create a per-tab verifier for login CSRF binding; store raw value in sessionStorage. */
export const createOidcLoginVerifier = (): string => {
    const bytes = new Uint8Array(32);
    crypto.getRandomValues(bytes);
    const verifier = bytesToHex(bytes);
    sessionStorage.setItem(OIDC_LOGIN_VERIFIER_KEY, verifier);
    return verifier;
};

/**
 * Reuse an existing tab verifier when present (StrictMode double-mount / repeat start)
 * so the IdP round-trip `cv` still matches sessionStorage after return.
 */
export const ensureOidcLoginVerifier = (): string => {
    const existing = sessionStorage.getItem(OIDC_LOGIN_VERIFIER_KEY);
    if (existing) {
        return existing;
    }
    return createOidcLoginVerifier();
};

/** SHA-256 hex of [value] (sent to the server as `cv` on login start). */
export const sha256Hex = async (value: string): Promise<string> => {
    const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(value));
    return bytesToHex(digest);
};

/** Read the login verifier after IdP return (required for completeOidcLogin). */
export const peekOidcLoginVerifier = (): string | null => sessionStorage.getItem(OIDC_LOGIN_VERIFIER_KEY);

/** Clear after a successful exchange (keep on failure so StrictMode / retry can reuse). */
export const clearOidcLoginVerifier = (): void => {
    sessionStorage.removeItem(OIDC_LOGIN_VERIFIER_KEY);
};

const isSafeInAppPath = (redirect: string | null | undefined): redirect is string => {
    if (!redirect) {
        return false;
    }
    return redirect.startsWith('/') && !redirect.startsWith('//') && !redirect.includes('\\');
};

/**
 * Post-login redirect targets come from `?redirect=`. Only allow in-app paths
 * (single leading `/`, not `//` / absolute URLs) to avoid open redirects.
 */
export const safeInAppRedirect = (
    redirect: string | null | undefined,
    fallback: string = AppRoutes.root.path,
): string => {
    if (!isSafeInAppPath(redirect)) {
        return fallback;
    }
    return redirect;
};

/**
 * Resolve an OIDC login API path against the configured server address.
 * Uses the platform URL constructor so relative paths and origins stay correct.
 * [clientVerifierHash] binds the later handoff code to this browser tab.
 * Optional [redirect] is forwarded as `?redirect=` for round-trip after IdP login.
 */
export const resolveOidcLoginHref = (
    loginPath: string,
    serverAddress: string,
    options: { clientVerifierHash: string; redirect?: string | null },
): string => {
    const base = serverAddress.replace(/\/$/, '') || window.location.origin;
    const url = new URL(loginPath, `${base}/`);
    url.searchParams.set('cv', options.clientVerifierHash);
    const safeRedirect = isSafeInAppPath(options.redirect) ? options.redirect : null;
    if (safeRedirect) {
        url.searchParams.set(SearchParam.REDIRECT, safeRedirect);
    }
    return url.href;
};

export const logoutToBreakglassLogin = (): void => {
    requestManager.reset();
    window.location.assign(breakglassLoginPath());
};

/** Survives React StrictMode remounts that re-run `useState` initializers. */
const takenHashParams = new Map<string, string>();

/**
 * Read a secret from the URL fragment and clear the hash so it does not linger in history.
 * Server redirects use fragments (not query) for OIDC one-time codes.
 * The first successful take for a key is cached so a StrictMode remount still sees the value.
 */
export const takeHashParam = (key: string): string | null => {
    const cached = takenHashParams.get(key);
    if (cached != null) {
        return cached;
    }

    const raw = window.location.hash.replace(/^#/, '');
    if (!raw) {
        return null;
    }
    const params = new URLSearchParams(raw);
    const value = params.get(key);
    if (value == null) {
        return null;
    }
    takenHashParams.set(key, value);
    params.delete(key);
    const remaining = params.toString();
    const nextUrl = `${window.location.pathname}${window.location.search}${remaining ? `#${remaining}` : ''}`;
    window.history.replaceState(null, '', nextUrl);
    return value;
};

/** Stable server codes for `?oidcError=` / `?oidcLinkError=` (never reflect free text). */
export type OidcErrorCode =
    | 'access_denied'
    | 'no_account'
    | 'expired'
    | 'provider'
    | 'internal'
    | 'identity_taken'
    | 'already_linked';

const LOGIN_ERROR_MESSAGES: Record<OidcErrorCode, MessageDescriptor> = {
    access_denied: msg`Sign-in was cancelled or denied`,
    no_account: msg`No local account for this identity`,
    expired: msg`Sign-in session expired — try again`,
    provider: msg`Identity provider error`,
    internal: msg`Something went wrong`,
    identity_taken: msg`Something went wrong`,
    already_linked: msg`Something went wrong`,
};

const LINK_ERROR_MESSAGES: Record<OidcErrorCode, MessageDescriptor> = {
    access_denied: msg`Linking was cancelled or denied`,
    no_account: msg`Something went wrong`,
    expired: msg`Link session expired — try again`,
    provider: msg`Identity provider error`,
    internal: msg`Something went wrong`,
    identity_taken: msg`This identity is linked to another account`,
    already_linked: msg`Provider already linked`,
};

const parseOidcErrorCode = (raw: string | null | undefined): OidcErrorCode => {
    switch (raw) {
        case 'access_denied':
        case 'no_account':
        case 'expired':
        case 'provider':
        case 'internal':
        case 'identity_taken':
        case 'already_linked':
            return raw;
        default:
            return 'internal';
    }
};

export const oidcLoginErrorMessage = (raw: string | null | undefined): MessageDescriptor =>
    LOGIN_ERROR_MESSAGES[parseOidcErrorCode(raw)];

export const oidcLinkErrorMessage = (raw: string | null | undefined): MessageDescriptor =>
    LINK_ERROR_MESSAGES[parseOidcErrorCode(raw)];

/** Deduplicate async work per key (e.g. React StrictMode double-mount). */
export const exchangeOncePerKey = <T>(map: Map<string, Promise<T>>, key: string, run: () => Promise<T>): Promise<T> => {
    const existing = map.get(key);
    if (existing) {
        return existing;
    }

    const pending = run().catch((error) => {
        map.delete(key);
        throw error;
    });
    map.set(key, pending);
    return pending;
};
