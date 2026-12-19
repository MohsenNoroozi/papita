import React from 'react';
import { StyleSheet, View } from 'react-native';
import Text from '@/components/AppText';
import { colors } from '@/theme';
import { Ionicons } from '@expo/vector-icons';
import Button from '@/components/Button';

/**
 * صفحه پایانی هر مرحله (داخل SwipeCards نمایش داده می‌شود)
 * complete: مرحله کامل شده؟ فقط در این حالت «آفرین!» نمایش داده می‌شود
 * stats: [{ label, value }]؛ جدول آمار
 * emoji: ایموجی پایان مرحله
 * lines: جمله‌های نتیجه
 * sections: [{ title, words: [{id,en,fa}] }]؛ بخش‌های خالی نمایش داده نمی‌شوند
 */
export default function StepResult({ complete, emoji = '🎉', stats = [], lines = [], sections = [], onNext, onRestart }) {
    return (
        <View style={styles.wrap}>
            {complete ? (
                <View style={styles.successAlert}>
                    <Text style={styles.alertEmoji}>{emoji}</Text>
                    <View style={styles.alertContent}>
                        <Text style={styles.alertTitle}>آفرین!</Text>
                        <Text style={styles.alertMessage}>این مرحله تکمیل شد.</Text>
                    </View>
                </View>
            ) : (
                <Text style={styles.heading}>نتایج این مرحله</Text>
            )}

            {stats.length > 0 ? (
                <View style={styles.stats}>
                    {stats.map(({ label, value }) => (
                        <View key={label} style={styles.statRow}>
                            <Text style={styles.statLabel}>{label}</Text>
                            <View style={styles.badge}>
                                <Text style={styles.badgeText}>{value}</Text>
                            </View>
                        </View>
                    ))}
                </View>
            ) : null}

            {lines.map((l, i) => (
                <Text key={i} style={styles.line}>
                    {l}
                </Text>
            ))}

            {sections
                .filter((s) => s.words.length > 0)
                .map((s) => (
                    <View key={s.title} style={styles.section}>
                        <Text style={styles.sectionTitle}>{s.title}</Text>
                        {s.words.map((w) => (
                            <View key={w.id} style={styles.row}>
                                <Text style={styles.en}>{w.en}</Text>
                                <Text style={styles.fa}>{w.fa}</Text>
                            </View>
                        ))}
                    </View>
                ))}
            <ResultActions onNext={onNext} onRestart={onRestart} />
        </View>
    );
}

const styles = StyleSheet.create({
    stats: { alignSelf: 'stretch', gap: 12, paddingVertical: 8 },
    statRow: { direction: 'rtl', flexDirection: 'row', alignItems: 'center', gap: 8 },
    statLabel: { flex: 1, fontSize: 15, fontWeight: '700', color: colors.text, textAlign: 'left', writingDirection: 'rtl' },
    badge: { direction: 'ltr', width: '43%', backgroundColor: colors.primarySoft, borderRadius: 12, paddingVertical: 8, paddingHorizontal: 6, alignItems: 'center' },
    badgeText: { fontSize: 14, fontWeight: '700', color: colors.primary, textAlign: 'center', writingDirection: 'rtl' },
    wrap: { alignItems: 'center', gap: 8, paddingVertical: 8 },
    successAlert: {
        alignSelf: 'stretch',
        flexDirection: 'row',
        alignItems: 'center',
        gap: 12,
        backgroundColor: colors.successSoft,
        borderColor: colors.success,
        borderWidth: 1,
        borderRadius: 16,
        padding: 14,
    },
    alertEmoji: { fontSize: 32 },
    alertContent: { flex: 1, gap: 2 },
    alertTitle: { fontSize: 19, fontWeight: '800', color: colors.success, textAlign: 'left', writingDirection: 'rtl' },
    alertMessage: { fontSize: 15, color: colors.text, textAlign: 'left', writingDirection: 'rtl' },
    heading: { fontSize: 20, fontWeight: '800', color: colors.text, textAlign: 'center' },
    line: { fontSize: 15, color: colors.sub, textAlign: 'center' },
    section: { alignSelf: 'stretch', gap: 8, marginTop: 12 },
    sectionTitle: { fontSize: 14, fontWeight: '700', color: colors.sub, textAlign: 'center' },
    row: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 12,
        backgroundColor: colors.bg,
        borderRadius: 14,
        paddingVertical: 10,
        paddingHorizontal: 14,
    },
    en: { flex: 1, fontSize: 17, fontWeight: '700', color: colors.text, textAlign: 'left' },
    fa: { flex: 1, fontSize: 15, color: colors.sub, textAlign: 'right', writingDirection: 'rtl' },
});

export function resultStats(total, correct, wrong, questioned = total) {
    return [
        { label: 'تعداد کل کلمات', value: `${questioned} / ${total}` },
        { label: 'تعداد پاسخ‌های صحیح', value: correct },
        { label: 'تعداد پاسخ‌های غلط', value: wrong },
    ];
}

function ResultActions({ onNext, onRestart }) {
    if (!onNext && !onRestart) return null;
    return (
        <View style={actionStyles.root}>
            {onNext ? <Button title="مرحله بعد" icon={<Ionicons name="arrow-back-outline" size={20} />} onPress={onNext} /> : null}
            {onRestart ? <Button title="تکرار مرحله" variant="outline" icon={<Ionicons name="refresh-outline" size={20} />} onPress={onRestart} /> : null}
        </View>
    );
}

const actionStyles = StyleSheet.create({
    root: { gap: 12, marginTop: 24, alignSelf: 'stretch' },
});
