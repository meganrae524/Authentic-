// Copyright (c) 2026 Megan Ansley. All rights reserved. Proprietary and confidential. See LICENSE.
// Full-screen viewer for a photo or file: images show big, other files open or share.
import { Image, Linking, Modal, Platform, Pressable, Share, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useTheme } from '@/lib/theme';

export type ViewerItem = { name: string; type: string; url: string };

export async function openExternal(url: string) {
  if (Platform.OS === 'web' && typeof window !== 'undefined') window.open(url, '_blank', 'noopener');
  else await Linking.openURL(url);
}

export function FileViewer({ item, onClose }: { item: ViewerItem | null; onClose: () => void }) {
  const { theme } = useTheme();
  if (!item) return null;
  const image = item.type.startsWith('image/');
  const share = async () => {
    try {
      if (Platform.OS === 'web') {
        const nav = navigator as Navigator & { share?: (d: { url: string; title?: string }) => Promise<void> };
        if (nav.share) await nav.share({ url: item.url, title: item.name });
        else await openExternal(item.url);
      } else await Share.share(Platform.OS === 'ios' ? { url: item.url } : { message: item.url });
    } catch {}
  };
  const btn = { paddingVertical: 10, paddingHorizontal: 16, borderRadius: 12, backgroundColor: 'rgba(255,255,255,0.14)' } as const;
  return (
    <Modal visible animationType="fade" onRequestClose={onClose} supportedOrientations={['portrait', 'landscape']}>
      <SafeAreaView style={{ flex: 1, backgroundColor: '#000' }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10, padding: 12 }}>
          <Text numberOfLines={1} style={{ flex: 1, color: '#fff', fontSize: 15 }}>{item.name}</Text>
          <Pressable onPress={share} accessibilityRole="button" accessibilityLabel="Share" style={btn}><Text style={{ color: '#fff' }}>Share</Text></Pressable>
          <Pressable onPress={onClose} accessibilityRole="button" accessibilityLabel="Close" style={btn}><Text style={{ color: '#fff' }}>Close</Text></Pressable>
        </View>
        <Pressable style={{ flex: 1, alignItems: 'center', justifyContent: 'center' }} onPress={onClose}>
          {image ? (
            <Image source={{ uri: item.url }} resizeMode="contain" style={{ width: '100%', height: '100%' }} accessibilityLabel={item.name} />
          ) : (
            <View style={{ alignItems: 'center', gap: 16 }}>
              <Text style={{ fontSize: 64 }}>📄</Text>
              <Pressable onPress={() => openExternal(item.url).catch(() => {})} accessibilityRole="button" style={{ ...btn, backgroundColor: theme.accent }}>
                <Text style={{ color: '#fff', fontWeight: '600' }}>Open file</Text>
              </Pressable>
            </View>
          )}
        </Pressable>
      </SafeAreaView>
    </Modal>
  );
}
