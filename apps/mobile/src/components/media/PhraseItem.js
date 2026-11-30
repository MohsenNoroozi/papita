import React, { useCallback } from 'react';
import { Pressable, StyleSheet, Text } from 'react-native';
import { colors } from '@/theme';

// فقط با تغییر propهای خودش دوباره رندر می‌شود
const PhraseItem = React.memo(function PhraseItem({ index, en, fa, active, showEn, showFa, onPress }) {
    const press = useCallback(() => onPress(index), [onPress, index]);
    return (
        <Pressable
            onPress={press}
            accessibilityRole="button"
            style={[styles.box, active && styles.active]}
        >
            <Text style={[styles.en, !showEn && styles.blur]}>{en}</Text>
            {showFa && !!fa ? <Text style={styles.fa}>{fa}</Text> : null}
        </Pressable>
    );
});

export default PhraseItem;

const styles = StyleSheet.create({
    box: {
        backgroundColor: colors.card,
        borderRadius: 16,
        borderWidth: 2,
        borderColor: 'transparent',
        paddingVertical: 12,
        paddingHorizontal: 12,
        gap: 4,
    },
    active: { backgroundColor: colors.primarySoft, borderColor: colors.primary },
    en: { fontSize: 14, fontWeight: '600', color: colors.text, textAlign: 'right', writingDirection: 'ltr', lineHeight: 16, paddingBottom: 4 },
    fa: { fontSize: 14, fontWeight: 'bold', color: colors.sub, textAlign: 'left', writingDirection: 'rtl', lineHeight: 16 },
    // محو (blur): متن تقریباً شفاف + سایه پخش‌شده؛ روی iOS و Android بدون کتابخانه اضافه کار می‌کند
    blur: {
        color: 'rgba(17,24,39,0.03)',
        textShadowColor: 'rgba(17,24,39,0.6)',
        textShadowOffset: { width: 0, height: 0 },
        textShadowRadius: 24,
    },
});
