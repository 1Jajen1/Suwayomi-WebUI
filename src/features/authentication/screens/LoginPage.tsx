/*
 * Copyright (C) Contributors to the Suwayomi project
 *
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/.
 */

import { useEffect, useState } from 'react';
import TextField from '@mui/material/TextField';
import Stack from '@mui/material/Stack';
import Button from '@mui/material/Button';
import Divider from '@mui/material/Divider';
import Typography from '@mui/material/Typography';
import CircularProgress from '@mui/material/CircularProgress';
import { Navigate, useLocation, useNavigate } from 'react-router-dom';
import { useTheme } from '@mui/material/styles';
import { BooleanParam, StringParam, useQueryParam } from 'use-query-params';
import { useLingui } from '@lingui/react/macro';
import { PasswordTextField } from '@/base/components/inputs/PasswordTextField.tsx';
import { requestManager } from '@/lib/requests/RequestManager.ts';
import { getErrorMessage } from '@/lib/HelperFunctions.ts';
import { AuthManager } from '@/features/authentication/AuthManager.ts';
import {
    ensureOidcLoginVerifier,
    oidcLoginErrorMessage,
    resolveOidcLoginHref,
    safeInAppRedirect,
    sha256Hex,
} from '@/features/authentication/Auth.utils.ts';
import { AppRoutes } from '@/base/AppRoute.constants.ts';
import { useNavBarContext } from '@/features/navigation-bar/NavbarContext.tsx';
import { SearchParam } from '@/base/Base.types.ts';
import { SplashScreen } from '@/features/authentication/components/SplashScreen.tsx';
import { ServerAddressSetting } from '@/features/settings/components/ServerAddressSetting.tsx';
import { Notifications } from '@/base/notification/Notifications.ts';

export const LoginPage = ({ redirect = true }: { redirect?: boolean }) => {
    const theme = useTheme();
    const { t, i18n } = useLingui();
    const { setOverride } = useNavBarContext();
    const navigate = useNavigate();
    const location = useLocation();
    const isAuthenticated = AuthManager.useIsAuthenticated();
    const [serverAddress] = requestManager.useBaseUrl();

    const [redirectTarget] = useQueryParam(SearchParam.REDIRECT, StringParam);
    const [localLogin] = useQueryParam(SearchParam.LOCAL, BooleanParam);
    const [oidcError, setOidcError] = useQueryParam(SearchParam.OIDC_ERROR, StringParam);
    const [loginUser, { loading: isLoading }] = requestManager.useLoginUser();
    const { data: authMethodsData, loading: authMethodsLoading } = requestManager.useGetAuthMethods();

    const [username, setUsername] = useState('');
    const [password, setPassword] = useState('');

    const authMethods = authMethodsData?.authMethods;
    const providers = authMethods?.providers ?? [];
    const passwordLogin = authMethods?.passwordLogin ?? true;
    // Don't bounce back to IdP when we're already showing a failed callback.
    const autoRedirectProvider =
        !localLogin && !oidcError ? providers.find((provider) => provider.autoRedirect) : undefined;
    const shouldAutoRedirect = !!autoRedirectProvider;

    // InitializeGuard may embed this page on the protected URL (no ?redirect=). Use the
    // current path so OIDC round-trip can restore the deep link after IdP return.
    const loginPath = AppRoutes.authentication.children.login.path;
    const oidcCallbackPath = AppRoutes.authentication.children.oidcCallback.path;
    const implicitRedirect =
        location.pathname !== loginPath && location.pathname !== oidcCallbackPath
            ? `${location.pathname}${location.search}`
            : null;
    const oidcRedirectTarget = redirectTarget ?? implicitRedirect;

    const startOidcLogin = async (loginPathForProvider: string) => {
        const verifier = ensureOidcLoginVerifier();
        const clientVerifierHash = await sha256Hex(verifier);
        window.location.assign(
            resolveOidcLoginHref(loginPathForProvider, serverAddress, {
                clientVerifierHash,
                redirect: oidcRedirectTarget,
            }),
        );
    };

    const doLogin = async () => {
        try {
            const { data } = await loginUser({ variables: { username, password } });

            if (data) {
                AuthManager.setTokens(data.login.accessToken, data.login.refreshToken);
                requestManager.processQueues();
                if (redirect) {
                    navigate(safeInAppRedirect(redirectTarget));
                }
            }
        } catch (e) {
            Notifications.error(t`Could not log in to Suwayomi`, getErrorMessage(e));
        }
    };

    useEffect(() => {
        setOverride({ status: true, value: null });

        return () => setOverride({ status: false, value: null });
    }, []);

    useEffect(() => {
        if (!oidcError) {
            return;
        }
        Notifications.error(t`OIDC login failed`, i18n._(oidcLoginErrorMessage(oidcError)));
        setOidcError(undefined, 'replaceIn');
    }, [oidcError, t]);

    useEffect(() => {
        if (authMethodsLoading || !autoRedirectProvider) {
            return;
        }
        void startOidcLogin(autoRedirectProvider.loginPath);
    }, [authMethodsLoading, autoRedirectProvider?.id, autoRedirectProvider?.loginPath]);

    if (isAuthenticated) {
        return <Navigate to={safeInAppRedirect(redirectTarget)} replace />;
    }

    if (authMethodsLoading || shouldAutoRedirect) {
        return (
            <Stack sx={{ minHeight: '100dvh', alignItems: 'center', justifyContent: 'center' }}>
                <CircularProgress />
            </Stack>
        );
    }

    return (
        <Stack
            sx={{
                [theme.breakpoints.up('lg')]: {
                    flexDirection: 'row',
                },
            }}
        >
            <SplashScreen
                slots={{
                    stackProps: {
                        sx: {
                            position: 'unset',
                            minWidth: 'auto',
                            minHeight: '50dvh',
                            flexBasis: '60%',
                            p: 4,
                            [theme.breakpoints.up('lg')]: {
                                minHeight: '0dvh',
                                height: '100dvh',
                            },
                        },
                    },
                    serverAddressProps: {
                        sx: {
                            display: 'none',
                        },
                    },
                }}
            />
            <Stack
                sx={{
                    position: 'relative',
                    minHeight: '50dvh',
                    flexBasis: '40%',
                    p: 4,
                    justifyContent: 'center',
                    alignItems: 'center',
                    [theme.breakpoints.up('lg')]: {
                        minHeight: '0dvh',
                        height: '100dvh',
                    },
                }}
            >
                <Stack sx={{ maxWidth: 300, gap: 2, width: '100%' }}>
                    {providers.length > 0 && (
                        <>
                            {providers.map((provider) => (
                                <Button
                                    key={provider.id}
                                    variant="contained"
                                    fullWidth
                                    size="large"
                                    onClick={() => startOidcLogin(provider.loginPath)}
                                    sx={{ justifyContent: 'flex-start', py: 1.5, textAlign: 'left' }}
                                >
                                    {provider.name}
                                </Button>
                            ))}
                            {passwordLogin && <Divider>{t`or`}</Divider>}
                        </>
                    )}
                    {passwordLogin && (
                        <>
                            <Stack>
                                <TextField
                                    autoFocus={providers.length === 0}
                                    margin="dense"
                                    id="username"
                                    name="username"
                                    label={t`Username`}
                                    type="text"
                                    fullWidth
                                    variant="standard"
                                    onChange={(e) => setUsername(e.target.value)}
                                />
                                <PasswordTextField
                                    margin="dense"
                                    fullWidth
                                    variant="standard"
                                    onChange={(e) => setPassword(e.target.value)}
                                />
                            </Stack>
                            <Button
                                disabled={isLoading || (!username && !password)}
                                variant={providers.length > 0 ? 'outlined' : 'contained'}
                                onClick={doLogin}
                            >
                                {t`Log in`}
                            </Button>
                        </>
                    )}
                    {!passwordLogin && providers.length === 0 && (
                        <Typography color="text.secondary">{t`No login methods are available`}</Typography>
                    )}
                    {providers.length > 0 && localLogin && (
                        <Typography variant="caption" color="text.secondary">
                            {t`Local login escape hatch (?local=1)`}
                        </Typography>
                    )}
                    <Stack sx={{ position: 'absolute', left: 0, bottom: 0 }}>
                        <ServerAddressSetting />
                    </Stack>
                </Stack>
            </Stack>
        </Stack>
    );
};
