/*
 * Copyright (C) Contributors to the Suwayomi project
 *
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/.
 */

import { useEffect, useState } from 'react';
import Stack from '@mui/material/Stack';
import CircularProgress from '@mui/material/CircularProgress';
import Typography from '@mui/material/Typography';
import { Navigate, useNavigate } from 'react-router-dom';
import { StringParam, useQueryParam } from 'use-query-params';
import { useLingui } from '@lingui/react/macro';
import { AuthManager } from '@/features/authentication/AuthManager.ts';
import {
    breakglassLoginPath,
    clearOidcLoginVerifier,
    exchangeOncePerKey,
    peekOidcLoginVerifier,
    safeInAppRedirect,
    takeHashParam,
} from '@/features/authentication/Auth.utils.ts';
import { SearchParam } from '@/base/Base.types.ts';
import { requestManager } from '@/lib/requests/RequestManager.ts';
import { getErrorMessage } from '@/lib/HelperFunctions.ts';
import { Notifications } from '@/base/notification/Notifications.ts';

type OidcTokens = { accessToken: string; refreshToken: string };

/**
 * Survives React StrictMode remounts: one in-flight exchange per code, shared across mounts.
 * (A Set-only guard skipped the remount effect while the first mount's work was torn down.)
 */
const inflightByCode = new Map<string, Promise<OidcTokens>>();

const exchangeOidcCode = (code: string, clientVerifier: string): Promise<OidcTokens> =>
    exchangeOncePerKey(inflightByCode, code, () =>
        requestManager.completeOidcLogin(code, clientVerifier).response.then(({ data }) => {
            if (!data?.completeOidcLogin) {
                throw new Error('OIDC login response was empty');
            }
            return {
                accessToken: data.completeOidcLogin.accessToken,
                refreshToken: data.completeOidcLogin.refreshToken,
            };
        }),
    );

export const OidcCallbackPage = () => {
    const { t } = useLingui();
    const navigate = useNavigate();
    const { accessToken, refreshToken } = AuthManager.useSession();
    const hasTokens = !!accessToken || !!refreshToken;
    const [redirectTarget] = useQueryParam(SearchParam.REDIRECT, StringParam);
    const [code] = useState(() => takeHashParam(SearchParam.CODE));

    useEffect(() => {
        if (!code) {
            return;
        }

        let cancelled = false;

        (async () => {
            try {
                // Fragment code always wins over a stale session (shared / kiosk browser).
                // completeOidcLogin requires a visitor, so drop existing tokens first.
                if (AuthManager.getAccessToken() || AuthManager.getRefreshToken()) {
                    AuthManager.removeTokens();
                }
                const clientVerifier = peekOidcLoginVerifier();
                if (!clientVerifier) {
                    throw new Error('OIDC login verifier missing from this browser session');
                }
                const tokens = await exchangeOidcCode(code, clientVerifier);
                if (cancelled) {
                    return;
                }
                clearOidcLoginVerifier();
                AuthManager.setTokens(tokens.accessToken, tokens.refreshToken);
                requestManager.processQueues();
                navigate(safeInAppRedirect(redirectTarget), { replace: true });
            } catch (e) {
                if (cancelled) {
                    return;
                }
                Notifications.error(t`Could not complete OIDC login`, getErrorMessage(e));
                navigate(breakglassLoginPath(), { replace: true });
            }
        })();

        return () => {
            cancelled = true;
        };
    }, [code, navigate, redirectTarget, t]);

    // No code and already signed in — nothing to exchange.
    if (!code && hasTokens) {
        return <Navigate to={safeInAppRedirect(redirectTarget)} replace />;
    }

    if (!code) {
        return <Navigate to={breakglassLoginPath()} replace />;
    }

    return (
        <Stack sx={{ minHeight: '100dvh', alignItems: 'center', justifyContent: 'center', gap: 2 }}>
            <CircularProgress />
            <Typography>{t`Completing sign-in…`}</Typography>
        </Stack>
    );
};
