/*
 * Copyright (C) Contributors to the Suwayomi project
 *
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/.
 */

import { useEffect, useRef, useState } from 'react';
import ListItem from '@mui/material/ListItem';
import ListItemText from '@mui/material/ListItemText';
import Stack from '@mui/material/Stack';
import TextField from '@mui/material/TextField';
import Switch from '@mui/material/Switch';
import Button from '@mui/material/Button';
import IconButton from '@mui/material/IconButton';
import DeleteIcon from '@mui/icons-material/Delete';
import Typography from '@mui/material/Typography';
import { useLingui } from '@lingui/react/macro';
import { PasswordTextField } from '@/base/components/inputs/PasswordTextField.tsx';
import { CustomTooltip } from '@/base/components/CustomTooltip.tsx';
import type { SettingsOidcProviderTypeInput } from '@/lib/graphql/generated/graphql-base.types.ts';

const DEFAULT_SCOPES = 'openid profile email';

type ProviderDraft = SettingsOidcProviderTypeInput & { rowKey: string };

const createEmptyProvider = (): ProviderDraft => ({
    rowKey: crypto.randomUUID(),
    id: '',
    name: '',
    issuer: '',
    clientId: '',
    clientSecret: '',
    scopes: DEFAULT_SCOPES,
    autoRedirect: false,
});

const toInputProviders = (
    providers: ReadonlyArray<{
        id: string;
        name: string;
        issuer: string;
        clientId: string;
        clientSecret: string;
        scopes: string;
        autoRedirect: boolean;
    }>,
): ProviderDraft[] =>
    providers.map(({ id, name, issuer, clientId, clientSecret, scopes, autoRedirect }) => ({
        rowKey: id || crypto.randomUUID(),
        id,
        name,
        issuer,
        clientId,
        clientSecret,
        scopes,
        autoRedirect,
    }));

const toPersistedProviders = (providers: ProviderDraft[]): SettingsOidcProviderTypeInput[] =>
    providers.map(({ rowKey: _rowKey, ...provider }) => provider);

export const OidcProvidersSetting = ({
    providers: serverProviders,
    onChange,
}: {
    providers: ReadonlyArray<{
        id: string;
        name: string;
        issuer: string;
        clientId: string;
        clientSecret: string;
        scopes: string;
        autoRedirect: boolean;
    }>;
    onChange: (providers: SettingsOidcProviderTypeInput[]) => void;
}) => {
    const { t } = useLingui();
    const [providers, setProviders] = useState(() => toInputProviders(serverProviders));
    const providersRef = useRef(providers);
    providersRef.current = providers;

    useEffect(() => {
        setProviders(toInputProviders(serverProviders));
    }, [serverProviders]);

    const persist = (next: ProviderDraft[]) => {
        setProviders(next);
        onChange(toPersistedProviders(next));
    };

    const updateProvider = (index: number, patch: Partial<SettingsOidcProviderTypeInput>, persistChange = false) => {
        const next = providersRef.current.toSpliced(index, 1, { ...providersRef.current[index], ...patch });
        setProviders(next);
        if (persistChange) {
            onChange(toPersistedProviders(next));
        }
    };

    const persistCurrent = () => {
        onChange(toPersistedProviders(providersRef.current));
    };

    return (
        <>
            <ListItem>
                <ListItemText primary={t`OIDC providers`} secondary={t`Configure OpenID Connect identity providers`} />
            </ListItem>
            {providers.map((provider, index) => (
                <ListItem key={provider.rowKey} sx={{ flexDirection: 'column', alignItems: 'stretch', gap: 1, py: 2 }}>
                    <Stack direction="row" sx={{ alignItems: 'center', justifyContent: 'space-between', gap: 1 }}>
                        <Typography variant="subtitle2">
                            {provider.name || provider.id || t`Provider ${index + 1}`}
                        </Typography>
                        <CustomTooltip title={t`Delete`}>
                            <IconButton
                                onClick={() => {
                                    persist(providers.toSpliced(index, 1));
                                }}
                            >
                                <DeleteIcon />
                            </IconButton>
                        </CustomTooltip>
                    </Stack>
                    <TextField
                        label={t`Id`}
                        value={provider.id}
                        onChange={(e) => updateProvider(index, { id: e.target.value })}
                        onBlur={persistCurrent}
                        fullWidth
                        size="small"
                    />
                    <TextField
                        label={t`Name`}
                        value={provider.name}
                        onChange={(e) => updateProvider(index, { name: e.target.value })}
                        onBlur={persistCurrent}
                        fullWidth
                        size="small"
                    />
                    <TextField
                        label={t`Issuer`}
                        value={provider.issuer}
                        onChange={(e) => updateProvider(index, { issuer: e.target.value })}
                        onBlur={persistCurrent}
                        fullWidth
                        size="small"
                    />
                    <TextField
                        label={t`Client ID`}
                        value={provider.clientId}
                        onChange={(e) => updateProvider(index, { clientId: e.target.value })}
                        onBlur={persistCurrent}
                        fullWidth
                        size="small"
                    />
                    <PasswordTextField
                        label={t`Client secret`}
                        value={provider.clientSecret}
                        onChange={(e) => updateProvider(index, { clientSecret: e.target.value })}
                        onBlur={persistCurrent}
                        fullWidth
                        size="small"
                    />
                    <TextField
                        label={t`Scopes`}
                        value={provider.scopes}
                        onChange={(e) => updateProvider(index, { scopes: e.target.value })}
                        onBlur={persistCurrent}
                        fullWidth
                        size="small"
                        placeholder={DEFAULT_SCOPES}
                    />
                    <Stack direction="row" sx={{ alignItems: 'center', justifyContent: 'space-between' }}>
                        <ListItemText
                            primary={t`Auto-redirect`}
                            secondary={t`Redirect login to this provider automatically`}
                        />
                        <Switch
                            edge="end"
                            checked={provider.autoRedirect}
                            onChange={(e) => updateProvider(index, { autoRedirect: e.target.checked }, true)}
                        />
                    </Stack>
                </ListItem>
            ))}
            <ListItem>
                <Button
                    variant="outlined"
                    onClick={() => {
                        persist([...providers, createEmptyProvider()]);
                    }}
                >
                    {t`Add provider`}
                </Button>
            </ListItem>
        </>
    );
};
