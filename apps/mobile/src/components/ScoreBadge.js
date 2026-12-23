import React from 'react';
import { StyleSheet, View } from 'react-native';
import Text from '@/components/AppText';
import { colors } from '@/theme';

// badge خیلی کوچک امتیاز در گوشه کارت
export default function ScoreBadge({ score, style }) {
    if (score == null) return null;
    return (
        <View pointerEvents="none" style={[styles.badge, style]}>
            <Text style={styles.text}>{score}</Text>
        </View>
    );
}

const styles = StyleSheet.create({
    badge: {
        position: 'absolute',
        top: 6,
        left: 6,
        zIndex: 5,
        minWidth: 24,
        paddingHorizontal: 5,
        paddingVertical: 1,
        borderRadius: 8,
        alignItems: 'center',
        backgroundColor: colors.primarySoft,
    },
    text: { fontSize: 10, fontWeight: '800', color: colors.primary },
});
