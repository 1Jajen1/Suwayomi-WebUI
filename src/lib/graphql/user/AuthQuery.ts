/*
 * Copyright (C) Contributors to the Suwayomi project
 *
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/.
 */

import gql from 'graphql-tag';

export const GET_AUTH_METHODS = gql`
    query GET_AUTH_METHODS {
        authMethods {
            passwordLogin
            providers {
                id
                name
                loginPath
                autoRedirect
            }
        }
    }
`;

export const GET_OIDC_ACCOUNT_STATUS = gql`
    query GET_OIDC_ACCOUNT_STATUS {
        oidcAccountStatus {
            userId
            username
            hasLocalPassword
            linkedProviders {
                providerId
                name
                issuer
                subject
            }
            availableProviders {
                id
                name
            }
        }
    }
`;
