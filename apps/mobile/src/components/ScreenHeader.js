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
            <View style={styles.right}>{right}</View>
            <Text style={styles.title} numberOfLines={1}>{title}</Text>
            {showBack ? (
                <Pressable onPress={onBack ?? (() => router.back())} hitSlop={12} style={styles.left}>
                    <Ionicons name="chevron-back" size={24} color={colors.text} />
                </Pressable>
            ) : (
                <View style={styles.left} />
            )}
        </View>
    );
}

const styles = StyleSheet.create({
    row: { flexDirection: 'row', alignItems: 'center', paddingHorizontal: 8, paddingVertical: 8, backgroundColor: 'transparent' },
    left: { width: 24, borderRadius: '50%', marginHorizontal: 4},
    right: { alignItems: 'flex-end' },
    title: { flex: 1, textAlign: 'right', fontSize: 14, fontWeight: '600', color: colors.text },
});