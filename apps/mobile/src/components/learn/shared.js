import React from 'react';
import { StyleSheet, View } from 'react-native';
import Text from '@/components/AppText';
import { Ionicons } from '@expo/vector-icons';
import { colors } from '@/theme';
import Button from '@/components/Button';

// دکمه‌های پایان هر قدم: مرحله بعد، تکرار همین مرحله، مرحله قبل
export function StepNav({ onNext, onPrev, onRestart, style }) {
    if (!onNext && !onPrev && !onRestart) return null;
    return (
        <View style={[styles.nav, style]}>
            {onNext || onRestart ? (
                <View style={styles.row}>
                    {onNext ? (
                        <Button
                            title="مرحله بعد"
                            onPress={onNext}
                            icon={<Ionicons name="arrow-back" size={18} />}
                            style={styles.half}
                        />
                    ) : null}
                    {onRestart ? (
                        <Button
                            title="تکرار مرحله"
                            variant="soft"
                            onPress={onRestart}
                            icon={<Ionicons name="refresh" size={18} />}
                            style={styles.half}
                        />
                    ) : null}
                </View>
            ) : null}
            {onPrev ? <Button title="مرحله قبل" variant="ghost" onPress={onPrev} /> : null}
        </View>
    );
}

export function ResultActions({ onNext, onRestart }) {
    if (!onNext && !onRestart) return null;
    return (
        <View style={styles.resultActions}>
            {onNext ? <Button title="مرحله بعد" icon={<Ionicons name="arrow-back-outline" size={20} />} onPress={onNext} /> : null}
            {onRestart ? <Button title="تکرار مرحله" variant="outline" icon={<Ionicons name="refresh-outline" size={20} />} onPress={onRestart} /> : null}
        </View>
    );
}

export function ModuleEmpty() {
    return (
        <View style={styles.center}>
            <Text style={styles.empty}>کلمه‌ای برای یادگیری انتخاب نشده</Text>
        </View>
    );
}

// صفحه پایان یک قدم؛ دکمه‌ها به پایین صفحه چسبیده‌اند
export function ModuleDone({ title = 'آفرین!', subtitle }) {
    return (
        <View style={styles.center}>
            <Text style={styles.emoji}>🎉</Text>
            <Text style={styles.title}>{title}</Text>
            {subtitle ? <Text style={styles.sub}>{subtitle}</Text> : null}
        </View>
    );
}

const styles = StyleSheet.create({
    resultActions: { gap: 12, marginTop: 24, alignSelf: 'stretch' },
    center: { flex: 1, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 24 },
    empty: { fontSize: 16, color: colors.sub },
    emoji: { fontSize: 56 },
    title: { fontSize: 24, fontWeight: '800', color: colors.text, marginTop: 12, textAlign: 'center' },
    sub: { fontSize: 15, color: colors.sub, marginTop: 6, textAlign: 'center' },
});
