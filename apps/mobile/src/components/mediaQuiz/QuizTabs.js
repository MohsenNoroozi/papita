import React, { useEffect, useRef, useState } from 'react';
import { Animated, Pressable, StyleSheet, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import Text from '@/components/AppText';
import { colors } from '@/theme';

const PAD = 4;

/**
 * تب‌های کپسولی با نشانگر متحرک.
 * tabs: [{ key, label, icon }] — تب اول سمت راست است (راست‌به‌چپ)
 * کانتینر عمداً direction: 'ltr' دارد تا ترجمه افقی نشانگر با چیدمان یکی باشد.
 */
export default function QuizTabs({ tabs, value, onChange }) {
    const [width, setWidth] = useState(0);
    const last = tabs.length - 1;
    const slot = useRef(new Animated.Value(last - value)).current; // جایگاه دیداری از چپ

    useEffect(() => {
        Animated.spring(slot, {
            toValue: last - value,
            useNativeDriver: true,
            damping: 18,
            stiffness: 220,
            mass: 0.8,
        }).start();
    }, [value, last, slot]);

    const tabWidth = width > 0 ? (width - PAD * 2) / tabs.length : 0;

    return (
        <View style={styles.track} onLayout={(e) => setWidth(e.nativeEvent.layout.width)}>
            {tabWidth > 0 && (
                <Animated.View
                    pointerEvents="none"
                    style={[styles.indicator, { width: tabWidth, transform: [{ translateX: Animated.multiply(slot, tabWidth) }] }]}
                />
            )}
            {tabs
                .map((t, i) => ({ t, i }))
                .reverse()
                .map(({ t, i }) => {
                    const on = i === value;
                    return (
                        <Pressable
                            key={t.key}
                            onPress={() => onChange(i)}
                            style={styles.tab}
                            accessibilityRole="tab"
                            accessibilityState={{ selected: on }}
                        >
                            <Ionicons name={t.icon} size={18} color={on ? colors.primary : colors.sub} />
                            <Text style={[styles.label, on && styles.labelOn]} numberOfLines={1}>
                                {t.label}
                            </Text>
                        </Pressable>
                    );
                })}
        </View>
    );
}

const styles = StyleSheet.create({
    track: {
        flexDirection: 'row',
        direction: 'ltr',
        marginHorizontal: 20,
        marginTop: 4,
        padding: PAD,
        borderRadius: 18,
        backgroundColor: colors.border,
    },
    indicator: {
        position: 'absolute',
        top: PAD,
        bottom: PAD,
        left: PAD,
        borderRadius: 14,
        backgroundColor: colors.card,
        elevation: 2,
        shadowColor: '#000',
        shadowOpacity: 0.1,
        shadowRadius: 6,
        shadowOffset: { width: 0, height: 2 },
    },
    tab: {
        flex: 1,
        height: 42,
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'center',
        gap: 6,
    },
    label: { fontSize: 14, fontWeight: '700', color: colors.sub },
    labelOn: { color: colors.primary },
});