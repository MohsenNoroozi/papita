import React, { useCallback, useRef, useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import Text from '@/components/AppText';
import { Ionicons } from '@expo/vector-icons';
import { colors } from '@/theme';

// فقط با تغییر propهای خودش دوباره رندر می‌شود
const DOUBLE_PRESS_MS = 300;

const PhraseItem = React.memo(function PhraseItem({ index, en, fa, active, showEn, showFa, onPress, onDoublePress }) {
    const lastPressAt = useRef(0);
    const press = useCallback(() => {
        const now = Date.now();
        if (now - lastPressAt.current <= DOUBLE_PRESS_MS) {
            lastPressAt.current = 0;
            onDoublePress(index);
            return;
        }
        lastPressAt.current = now;
        onPress(index);
    }, [onPress, onDoublePress, index]);
    const [temporarilyRevealed, setTemporarilyRevealed] = useState(false);
    const canReveal = !showEn || (!showFa && !!fa);
    const enRevealed = showEn || temporarilyRevealed;
    const faRevealed = showFa || temporarilyRevealed;
    const toggleReveal = useCallback(() => {
        setTemporarilyRevealed((value) => !value);
    }, []);

    return (
        <View style={styles.row}>
            {canReveal && (
                <Pressable
                    onPress={toggleReveal}
                    accessibilityRole="button"
                    accessibilityLabel={temporarilyRevealed ? 'مخفی کردن متن' : 'نمایش متن مخفی'}
                    style={({ pressed }) => [styles.revealButton, pressed && styles.revealButtonPressed]}
                    hitSlop={4}
                >
                    <Ionicons name={temporarilyRevealed ? 'eye-off' : 'eye'} size={20} color={colors.sub} />
                </Pressable>
            )}
            <Pressable
                onPress={press}
                accessibilityRole="button"
                style={[styles.box, active && styles.active]}
            >
                <Text style={[styles.en, !enRevealed && styles.blur]}>{en}</Text>
                {faRevealed && !!fa ? <Text style={styles.fa}>{fa}</Text> : null}
            </Pressable>
        </View>
    );
});

export default PhraseItem;

const styles = StyleSheet.create({
    row: { flexDirection: 'row', alignItems: 'center', gap: 2 },
    box: {
        flex: 1,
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
    revealedFa: { overflow: 'hidden' },
    revealButton: {
        width: 48,
        height: 48,
        borderRadius: 24,
        alignItems: 'center',
        justifyContent: 'center',
        backgroundColor: colors.card,
        borderWidth: 1,
        borderColor: colors.primarySoft,
    },
    revealButtonPressed: { backgroundColor: colors.primarySoft },
    // محو (blur): متن تقریباً شفاف + سایه پخش‌شده؛ روی iOS و Android بدون کتابخانه اضافه کار می‌کند
    blur: {
        color: 'rgba(17,24,39,0.03)',
        textShadowColor: 'rgba(17,24,39,0.6)',
        textShadowOffset: { width: 0, height: 0 },
        textShadowRadius: 24,
    },
});
