import React, { useCallback } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import Text from '@/components/AppText';
import { Ionicons } from '@expo/vector-icons';
import { colors } from '@/theme';

// یک ردیف در تب «مدیا» صفحه منبع
const MediaRow = React.memo(function MediaRow({ id, type, title, description, onPress }) {
    const press = useCallback(() => onPress(id), [onPress, id]);
    return (
        <Pressable onPress={press} style={({ pressed }) => [styles.row, pressed && styles.pressed]}>
            <View style={styles.icon}>
                <Ionicons name={type === 'audio' ? 'musical-notes' : 'videocam'} size={24} color={colors.primary} />
            </View>
            <View style={styles.texts}>
                <Text style={styles.title} numberOfLines={2}>{title}</Text>
                {!!description && <Text style={styles.desc} numberOfLines={2}>{description}</Text>}
            </View>
            <Ionicons name="chevron-back" size={22} color={colors.sub} />
        </Pressable>
    );
});

export default MediaRow;

const styles = StyleSheet.create({
    row: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 12,
        backgroundColor: colors.card,
        borderRadius: 16,
        paddingVertical: 12,
        paddingHorizontal: 14,
    },
    pressed: { opacity: 0.85 },
    icon: {
        width: 48,
        height: 48,
        borderRadius: 14,
        backgroundColor: colors.primarySoft,
        alignItems: 'center',
        justifyContent: 'center',
    },
    texts: { flex: 1, gap: 2 },
    title: { fontSize: 16, fontWeight: '700', color: colors.text, textAlign: 'left', writingDirection: 'ltr' },
    desc: { fontSize: 13, color: colors.sub, textAlign: 'left' },
});