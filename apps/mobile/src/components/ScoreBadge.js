import React from 'react';
import {StyleSheet, View} from 'react-native';
import Text from '@/components/AppText';
import {colors} from '@/theme';

export default function ScoreBadge({score, style, inline = false}) {
    if (!__DEV__ || score == null) return null;
    return (
        <View pointerEvents="none" style={[styles.badge, !inline && styles.corner, style]}>
            <Text style={styles.text}>{score}</Text>
        </View>
    );
}

const styles = StyleSheet.create({
    badge: {
        zIndex: 5,
        minWidth: 24,
        paddingHorizontal: 5,
        paddingVertical: 1,
        borderRadius: 8,
        alignItems: 'center',
        backgroundColor: colors.primarySoft,
    },
    corner: {position: 'absolute', top: 6, left: 6},
    text: {fontSize: 10, fontWeight: '800', color: colors.primary},
});
