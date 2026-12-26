import React from 'react';
import { StyleSheet, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import Text from '@/components/AppText';
import useSourceScore from '@/hooks/useSourceScore';
import { colors } from '@/theme';

const INK = '#4A3200'; // متن تیره روی طلایی برای خوانایی

// فقط خود badge با تغییر امتیاز دوباره رندر می‌شود، نه صفحه منبع
const SourceScoreBadge = React.memo(function SourceScoreBadge({ sourceId }) {
    const score = useSourceScore(sourceId);
    if (score == null) return null;

    return (
        <View style={styles.badge} accessible accessibilityLabel={`امتیاز منبع ${score} از ۱۰۰`}>
            <Ionicons name="trophy" size={15} color={INK} />
            <Text style={styles.text}>{score}</Text>
        </View>
    );
});

export default SourceScoreBadge;

const styles = StyleSheet.create({
    badge: {
        direction: 'ltr',
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'center',
        gap: 5,
        height: 30,
        minWidth: 60,
        paddingHorizontal: 10,
        borderRadius: 15,
        borderWidth: 2,
        borderColor: colors.goldSoft,
        backgroundColor: colors.gold,
    },
    text: { fontSize: 16, fontWeight: '800', color: INK, fontVariant: ['tabular-nums'] },
});