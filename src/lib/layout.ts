// Copyright (c) 2026 Megan Ansley. All rights reserved. Proprietary and confidential. See LICENSE.
// On the web, the tab bar floats at the top; push screen content below it.
import { Platform } from 'react-native';

export const WEB_TAB_INSET = Platform.OS === 'web' ? 76 : 0;
