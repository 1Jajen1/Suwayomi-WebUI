/*
 * Copyright (C) Contributors to the Suwayomi project
 *
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/.
 */

import type { PartialBackupFlagsInput } from '@/lib/graphql/generated/graphql-base.types.ts';
import type { ServerSettings } from '@/features/settings/Settings.types.ts';

export enum BackupFlagGroup {
    LIBRARY = 'library',
    SETTINGS = 'settings',
}

/** User-settings backup flag exists in the schema but is not surfaced in the WebUI yet. */
export type BackupFlag = Exclude<keyof PartialBackupFlagsInput, 'includeUserSettings'>;

export type BackupFlagInclusionState = Record<BackupFlag, boolean>;

export type AutoBackupFlag = Pick<
    ServerSettings,
    | 'autoBackupIncludeCategories'
    | 'autoBackupIncludeChapters'
    | 'autoBackupIncludeClientData'
    | 'autoBackupIncludeHistory'
    | 'autoBackupIncludeManga'
    | 'autoBackupIncludeServerSettings'
    | 'autoBackupIncludeTracking'
>;

export type AutoBackupFlagInclusionState = Record<keyof AutoBackupFlag, boolean>;

export type BackupSettingsType = Pick<
    ServerSettings,
    | 'backupPath'
    | 'backupTime'
    | 'backupInterval'
    | 'backupTTL'
    | 'autoBackupIncludeCategories'
    | 'autoBackupIncludeChapters'
    | 'autoBackupIncludeClientData'
    | 'autoBackupIncludeHistory'
    | 'autoBackupIncludeManga'
    | 'autoBackupIncludeServerSettings'
    | 'autoBackupIncludeTracking'
>;
