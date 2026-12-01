import React from 'react';
import { View, Pressable, StyleSheet } from 'react-native';
import Text from '@/components/AppText';
import { useRouter } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { colors } from '@/theme';

export default function ScreenHeader({ title, right, showBack = true, onBack }) {
    const router = useRouter();
    return (
        <View style={styles.row}>
            {showBack ? (
                <Pressable onPress={onBack ?? (() => router.back())} hitSlop={12} style={[styles.side, styles.left]}>
                    <Ionicons name="chevron-forward" size={28} color={colors.text} />
                </Pressable>
            ) : (
                <View style={styles.left} />
            )}

            <Text style={styles.title} numberOfLines={1}>
                {title}
            </Text>

            <View style={[styles.side, styles.right]}>{right}</View>
        </View>
    );
}

const styles = StyleSheet.create({
    row: { flexDirection: 'row', alignItems: 'center', paddingHorizontal: 8, paddingVertical: 8, backgroundColor: colors.bar },
    side: { width: 32, alignItems: 'flex-start' },
    left: { alignItems: 'flex-end' },
    right: { alignItems: 'flex-start' },
    title: { flex: 1, textAlign: 'left', fontSize: 20, fontWeight: '800', color: colors.text },
});