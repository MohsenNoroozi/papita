import React, { useCallback, useRef, useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import Text from '@/components/AppText';
import { Ionicons } from '@expo/vector-icons';
import { colors } from '@/theme';

// فقط با تغییر propهای خودش دوباره رندر می‌شود
const DOUBLE_PRESS_MS = 300;

const PhraseItem = React.memo(function PhraseItem({ index, en, fa, isInstruction, active, showEn, showFa, onPress, onDoublePress, devStats }) {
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
                style={[styles.box, isInstruction && styles.instructionBox, active && styles.active]}
            >
                {__DEV__ && devStats != null && (
                    <View style={styles.devBadges}>
                        {['views', 'q1', 'q2'].map((field) => (
                            <View key={field} style={styles.devBadge}>
                                <Text style={styles.devBadgeText}>{`${field}: ${devStats[field] ?? '—'}`}</Text>
                            </View>
                        ))}
                    </View>
                )}
                <Text style={[styles.en, isInstruction && styles.instructionEn, !enRevealed && styles.blur]}>{en}</Text>
                {faRevealed && !!fa ? <Text style={[isInstruction ? styles.instructionFa : styles.fa]}>{fa}</Text> : null}
            </Pressable>
        </View>
    );
});

export default PhraseItem;

const styles = StyleSheet.create({
    devBadges: { flexDirection: 'row', flexWrap: 'wrap', gap: 4, alignSelf: 'flex-start' },
    devBadge: { alignSelf: 'flex-start', borderRadius: 8, paddingHorizontal: 6, paddingVertical: 2, backgroundColor: colors.primarySoft },
    devBadgeText: { fontSize: 11, color: colors.primary, fontWeight: '700' },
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
    instructionBox: { backgroundColor: 'transparent', borderColor: colors.barInactive, borderWidth: 0.7, borderStyle: 'dashed' },
    instructionLabel: { alignSelf: 'center', color: colors.primary, fontSize: 11, fontWeight: '700' },
    en: { fontSize: 14, fontWeight: '600', color: colors.text, textAlign: 'right', writingDirection: 'ltr', lineHeight: 16, paddingBottom: 4 },
    instructionEn: { textAlign: 'center', fontStyle: 'italic', lineHeight: 12 },
    fa: { fontSize: 14, fontWeight: 'bold', color: colors.sub, textAlign: 'left', writingDirection: 'rtl', lineHeight: 16 },
    instructionFa: { fontSize: 12,  color: colors.sub, textAlign: 'center', writingDirection: 'rtl', lineHeight: 12 },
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
