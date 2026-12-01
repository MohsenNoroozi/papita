import React from 'react';
import { Pressable, StyleSheet, Switch, View } from 'react-native';
import Text from '@/components/AppText';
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
    const automatic = value == null;
    const set = (v) => onChange(Math.min(max, Math.max(min, v)));
    const decrement = () => {
        if (automatic) return;
        if (value <= min) {
            onChange(null);
            return;
        }
        set(value - step);
    };
    const increment = () => automatic ? set(min) : set(value + step);
    return (
        <View style={styles.row}>
            <Text style={styles.label}>{label}</Text>
            <View style={styles.stepper}>
                <Pressable
                    hitSlop={8}
                    disabled={automatic}
                    onPress={decrement}
                    style={[styles.stepBtn, automatic && styles.off]}
                >
                    <Ionicons name="remove" size={18} color={colors.primary} />
                </Pressable>
                <Text style={styles.value}>{automatic ? 'خودکار' : fmt(value)}</Text>
                <Pressable
                    hitSlop={8}
                    disabled={!automatic && value >= max}
                    onPress={increment}
                    style={[styles.stepBtn, !automatic && value >= max && styles.off]}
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
        width: 280,
        maxWidth: '88%',
        backgroundColor: colors.card,
        borderRadius: 16,
        paddingVertical: 5,
        paddingHorizontal: 12,
        zIndex: 20,
        elevation: 10,
        shadowColor: '#000',
        shadowOpacity: 0.18,
        shadowRadius: 14,
        shadowOffset: { width: 0, height: 6 },
    },
    row: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingBottom: 2 },
    label: { fontSize: 14, color: colors.text },
    divider: { height: StyleSheet.hairlineWidth * 2, backgroundColor: colors.border, marginBottom: 12 },
    stepper: { flexDirection: 'row', alignItems: 'center', direction: 'ltr' },
    stepBtn: {
        width: 26,
        height: 26,
        borderRadius: 14,
        backgroundColor: colors.primarySoft,
        alignItems: 'center',
        justifyContent: 'center',
    },
    off: { opacity: 0.4 },
    value: { minWidth: 68, textAlign: 'center', fontSize: 12, fontWeight: '700', color: colors.text },
});
