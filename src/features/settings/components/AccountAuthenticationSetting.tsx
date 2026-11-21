/*
 * Copyright (C) Contributors to the Suwayomi project
 *
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/.
 */

import { useEffect, useState } from 'react';
import Button from '@mui/material/Button';
import Dialog from '@mui/material/Dialog';
import DialogActions from '@mui/material/DialogActions';
import DialogContent from '@mui/material/DialogContent';
import DialogContentText from '@mui/material/DialogContentText';
import DialogTitle from '@mui/material/DialogTitle';
import List from '@mui/material/List';
import ListItem from '@mui/material/ListItem';
import ListItemButton from '@mui/material/ListItemButton';
import ListItemText from '@mui/material/ListItemText';
import Stack from '@mui/material/Stack';
import { StringParam, useQueryParam } from 'use-query-params';
import { useLingui } from '@lingui/react/macro';
import { Confirmation } from '@/base/AppAwaitableComponent.ts';
import { ListSubheader } from '@/base/components/lists/ListSubheader.tsx';
import { PasswordTextField } from '@/base/components/inputs/PasswordTextField.tsx';
import { SearchParam } from '@/base/Base.types.ts';
import {
    exchangeOncePerKey,
    logoutToBreakglassLogin,
    oidcLinkErrorMessage,
    takeHashParam,
} from '@/features/authentication/Auth.utils.ts';
import { getErrorMessage } from '@/lib/HelperFunctions.ts';
import { Notifications } from '@/base/notification/Notifications.ts';
import { requestManager } from '@/lib/requests/RequestManager.ts';

const inflightLinkByCode = new Map<string, Promise<string>>();

const exchangeOidcLinkCode = (code: string): Promise<string> =>
    exchangeOncePerKey(inflightLinkByCode, code, () =>
        requestManager.completeOidcLink(code).response.then(({ data }) => {
            const providerId = data?.completeOidcLink.providerId;
            if (!providerId) {
                throw new Error('OIDC link response was empty');
            }
            return providerId;
        }),
    );

/**
 * Signed-in account authentication: username, set/change password, linked OIDC providers.
 */
export const AccountAuthenticationSetting = () => {
    const { t, i18n } = useLingui();
    const [linkError, setLinkError] = useQueryParam(SearchParam.OIDC_LINK_ERROR, StringParam);
    const [linkCode] = useState(() => takeHashParam(SearchParam.OIDC_LINK_CODE));
    const [passwordDialogOpen, setPasswordDialogOpen] = useState(false);
    const [oldPassword, setOldPassword] = useState('');
    const [newPassword, setNewPassword] = useState('');
    const [confirmPassword, setConfirmPassword] = useState('');
    const [passwordBusy, setPasswordBusy] = useState(false);

    const { data, loading, refetch } = requestManager.useGetOidcAccountStatus({
        fetchPolicy: 'cache-and-network',
    });
    const status = data?.oidcAccountStatus;

    useEffect(() => {
        if (linkError) {
            Notifications.error(t`Could not link OIDC provider`, i18n._(oidcLinkErrorMessage(linkError)));
            setLinkError(undefined, 'replaceIn');
        }
    }, [linkError, setLinkError, t]);

    useEffect(() => {
        if (!linkCode) {
            return;
        }

        let cancelled = false;

        (async () => {
            try {
                await exchangeOidcLinkCode(linkCode);
                if (cancelled) {
                    return;
                }
                Notifications.info(t`OIDC provider linked`);
                await refetch();
            } catch (e) {
                if (cancelled) {
                    return;
                }
                Notifications.error(t`Could not link OIDC provider`, getErrorMessage(e));
            }
        })();

        return () => {
            cancelled = true;
        };
    }, [linkCode, refetch, t]);

    const resetPasswordDialog = () => {
        setOldPassword('');
        setNewPassword('');
        setConfirmPassword('');
        setPasswordDialogOpen(false);
    };

    const submitPassword = async () => {
        if (!status) {
            return;
        }
        if (!newPassword.trim()) {
            Notifications.error(t`Password must not be blank`);
            return;
        }
        if (newPassword !== confirmPassword) {
            Notifications.error(t`Passwords do not match`);
            return;
        }
        if (status.hasLocalPassword && !oldPassword) {
            Notifications.error(t`Current password is required`);
            return;
        }

        setPasswordBusy(true);
        try {
            await requestManager.setPassword(newPassword, status.hasLocalPassword ? oldPassword : null).response;
            Notifications.info(t`Password updated. Please sign in again.`);
            resetPasswordDialog();
            logoutToBreakglassLogin();
        } catch (e) {
            Notifications.error(t`Could not update password`, getErrorMessage(e));
        } finally {
            setPasswordBusy(false);
        }
    };

    const connect = async (providerId: string) => {
        try {
            const { data: result } = await requestManager.startOidcLink(providerId).response;
            const redirectUrl = result?.startOidcLink.redirectUrl;
            if (!redirectUrl) {
                throw new Error(t`OIDC link response was empty`);
            }
            window.location.assign(redirectUrl);
        } catch (e) {
            Notifications.error(t`Could not start OIDC link`, getErrorMessage(e));
        }
    };

    const unlink = async (providerId: string, name: string) => {
        try {
            await Confirmation.show({
                title: t`Unlink ${name}?`,
                message: t`You will no longer be able to sign in with this provider. Unlink is refused if it would lock you out of the account.`,
            });
        } catch {
            return;
        }

        try {
            await requestManager.unlinkOidcProvider(providerId).response;
            Notifications.info(t`OIDC provider unlinked`);
            await refetch();
        } catch (e) {
            Notifications.error(t`Could not unlink OIDC provider`, getErrorMessage(e));
        }
    };

    if (loading && !status) {
        return null;
    }

    if (!status) {
        return null;
    }

    const { userId, username, linkedProviders, availableProviders, hasLocalPassword } = status;
    const isBuiltInAdmin = userId === 1;

    return (
        <>
            <List
                subheader={
                    <ListSubheader component="div" id="server-settings-authentication">
                        {t`Authentication`}
                    </ListSubheader>
                }
            >
                <ListItem>
                    <ListItemText primary={t`Username`} secondary={username} />
                </ListItem>
                {isBuiltInAdmin ? (
                    <ListItem>
                        <ListItemText primary={t`Password`} secondary={t`Managed under Server authentication`} />
                    </ListItem>
                ) : (
                    <ListItemButton onClick={() => setPasswordDialogOpen(true)}>
                        <ListItemText primary={t`Password`} secondary={hasLocalPassword ? t`Change…` : t`Set…`} />
                    </ListItemButton>
                )}
                {!hasLocalPassword && linkedProviders.length > 0 && (
                    <ListItem>
                        <ListItemText
                            secondary={t`This account has no local password. Keep at least one sign-in method linked.`}
                        />
                    </ListItem>
                )}
                {linkedProviders.map((provider) => (
                    <ListItem
                        key={provider.providerId}
                        secondaryAction={
                            <Button color="warning" onClick={() => unlink(provider.providerId, provider.name)}>
                                {t`Unlink`}
                            </Button>
                        }
                    >
                        <ListItemText primary={provider.name} secondary={provider.issuer} />
                    </ListItem>
                ))}
                {availableProviders.length > 0 && (
                    <ListItem>
                        <Stack direction="row" spacing={1} useFlexGap sx={{ flexWrap: 'wrap' }}>
                            {availableProviders.map((provider) => (
                                <Button key={provider.id} variant="outlined" onClick={() => connect(provider.id)}>
                                    {t`Connect ${provider.name}`}
                                </Button>
                            ))}
                        </Stack>
                    </ListItem>
                )}
            </List>

            <Dialog open={passwordDialogOpen} onClose={resetPasswordDialog} fullWidth>
                <DialogTitle>{hasLocalPassword ? t`Change password` : t`Set password`}</DialogTitle>
                <DialogContent>
                    <DialogContentText sx={{ pb: 2 }}>
                        {hasLocalPassword
                            ? t`You will be signed out on all devices after changing your password.`
                            : t`Set a local password for break-glass login alongside OIDC.`}
                    </DialogContentText>
                    {hasLocalPassword && (
                        <PasswordTextField
                            fullWidth
                            autoFocus
                            label={t`Current password`}
                            value={oldPassword}
                            onChange={(e) => setOldPassword(e.target.value)}
                            sx={{ mb: 2 }}
                        />
                    )}
                    <PasswordTextField
                        fullWidth
                        autoFocus={!hasLocalPassword}
                        label={t`New password`}
                        value={newPassword}
                        onChange={(e) => setNewPassword(e.target.value)}
                        sx={{ mb: 2 }}
                    />
                    <PasswordTextField
                        fullWidth
                        label={t`Confirm new password`}
                        value={confirmPassword}
                        onChange={(e) => setConfirmPassword(e.target.value)}
                    />
                </DialogContent>
                <DialogActions>
                    <Button onClick={resetPasswordDialog} disabled={passwordBusy}>
                        {t`Cancel`}
                    </Button>
                    <Button onClick={submitPassword} disabled={passwordBusy} color="primary">
                        {t`Ok`}
                    </Button>
                </DialogActions>
            </Dialog>
        </>
    );
};
