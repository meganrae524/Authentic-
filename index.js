// Copyright (c) 2026 Megan Ansley. All rights reserved. Proprietary and confidential. See LICENSE.
// App entry. The crash guard goes first so errors while the app is starting show on screen instead of closing it.
import './src/lib/crashGuard';
import React from 'react';
import { AppRegistry, Pressable, ScrollView, Text, View } from 'react-native';

// Loading the app's screens can itself throw (a bad import, a missing native module). That kind of error happens
// before React Native is ready to hand it to the crash guard, so iOS closes the app with no message. Catch it here
// and show it on screen instead.
let startupError = null;
try {
  require('expo-router/entry');
} catch (e) {
  startupError = e;
}

if (startupError) {
  const msg = `${startupError?.message ?? String(startupError)}\n${String(startupError?.stack ?? '').split('\n').slice(0, 12).join('\n')}`.slice(0, 2500);
  const Failed = () =>
    React.createElement(
      View,
      { style: { flex: 1, backgroundColor: '#1d2216', padding: 24, paddingTop: 70 } },
      React.createElement(Text, { style: { color: '#f2e6df', fontSize: 20, fontWeight: '600' } }, 'Authentic could not start'),
      React.createElement(Text, { style: { color: '#c9c3b8', fontSize: 14, marginTop: 8 } }, 'Take a screenshot of this and send it to us.'),
      React.createElement(ScrollView, { style: { marginTop: 16 } }, React.createElement(Text, { selectable: true, style: { color: '#f2e6df', fontSize: 12 } }, msg)),
    );
  AppRegistry.registerComponent('main', () => Failed);
}
