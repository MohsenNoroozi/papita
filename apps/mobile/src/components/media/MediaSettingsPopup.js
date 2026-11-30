import React from 'react';
import { Pressable, StyleSheet, Switch, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { colors } from '@/theme';

const fmt = (ms) => `${+(ms / 1000).toFixed(2)} ثانیه`;

function SwitchRow({ label, value, onChange }) {
    return (
        <Pressable onPress={() => onChange(!value)} style={styles.row} accessibilityRole="switch" accessibilityState={{ checked: value }}>
            <Text style={styles.label}>{label}</Text>
            <Switch value={value} onValueChange={onChange} pointerEvents="none" />
        </Pressable>
    );
}

function DelayRow({ label, value, step, min, max, onChange }) {
    const set = (v) => onChange(Math.min(max, Math.max(min, v)));
    return (
        <View style={styles.row}>
            <Text style={styles.label}>{label}</Text>
            <View style={styles.stepper}>
                <Pressable
                    hitSlop={8}
                    disabled={value <= min}
                    onPress={() => set(value - step)}
                    style={[styles.stepBtn, value <= min && styles.off]}
                >
                    <Ionicons name="remove" size={18} color={colors.primary} />
                </Pressable>
                <Text style={styles.value}>{fmt(value)}</Text>
                <Pressable
                    hitSlop={8}
                    disabled={value >= max}
                    onPress={() => set(value + step)}
                    style={[styles.stepBtn, value >= max && styles.off]}
                >
                    <Ionicons name="add" size={18} color={colors.primary} />
                </Pressable>
            </View>
        </View>
    );
}

/**
 * پنجره بازشوی تنظیمات؛ فرزند مستقیم صفحه (position: absolute) تا روی لیست بیاید.
 * top: فاصله از بالای صفحه (زیر دکمه‌ها)
 */
export default function MediaSettingsPopup({ visible, top, settings, onChange, onClose }) {
    if (!visible) return null;
    return (
        <>
            <Pressable style={StyleSheet.absoluteFill} onPress={onClose} />
            <View style={[styles.card, { top }]}>
                <SwitchRow label="متن انگلیسی" value={settings.mediaShowEn} onChange={(v) => onChange({ mediaShowEn: v })} />
                <SwitchRow label="متن فارسی" value={settings.mediaShowFa} onChange={(v) => onChange({ mediaShowFa: v })} />
                <SwitchRow label="اسکرول خودکار" value={settings.mediaAutoScroll} onChange={(v) => onChange({ mediaAutoScroll: v })} />
                <View style={styles.divider} />
                <DelayRow
                    label="مکث بین تکرارها"
                    value={settings.mediaRepeatDelay}
                    step={250}
                    min={0}
                    max={5000}
                    onChange={(v) => onChange({ mediaRepeatDelay: v })}
                />
            </View>
        </>
    );
}

const styles = StyleSheet.create({
    card: {
        position: 'absolute',
        left: 16,
        right: 16,
        backgroundColor: colors.card,
        borderRadius: 20,
        paddingVertical: 8,
        paddingHorizontal: 16,
        zIndex: 20,
        elevation: 10,
        shadowColor: '#000',
        shadowOpacity: 0.18,
        shadowRadius: 14,
        shadowOffset: { width: 0, height: 6 },
    },
    row: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingVertical: 8 },
    label: { fontSize: 15, color: colors.text },
    divider: { height: StyleSheet.hairlineWidth * 2, backgroundColor: colors.border, marginVertical: 4 },
    stepper: { flexDirection: 'row', alignItems: 'center', gap: 10, direction: 'ltr' },
    stepBtn: {
        width: 30,
        height: 30,
        borderRadius: 15,
        backgroundColor: colors.primarySoft,
        alignItems: 'center',
        justifyContent: 'center',
    },
    off: { opacity: 0.4 },
    value: { minWidth: 76, textAlign: 'center', fontSize: 14, fontWeight: '700', color: colors.text },
});
