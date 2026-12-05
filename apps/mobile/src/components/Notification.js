import React, { useEffect, useState } from 'react';
import { Animated, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import Text from '@/components/AppText';
import { colors } from '@/theme';

const HEIGHT = 48;
const STATUS = {
    success: { color: colors.success, icon: 'checkmark-circle' },
    warning: { color: colors.warning, icon: 'warning' },
    error: { color: colors.danger, icon: 'close-circle' },
    info: { color: colors.info, icon: 'information-circle' },
};

export default function Notification({ message, status = 'info', duration = 2600, onHide }) {
    const insets = useSafeAreaInsets();
    const [position] = useState(() => new Animated.Value(-360));
    const appearance = STATUS[status] ?? STATUS.info;

    useEffect(() => {
        if (!message) return undefined;
        position.setValue(-360);
        const enter = Animated.spring(position, {
            toValue: 0,
            useNativeDriver: true,
            damping: 22,
            stiffness: 190,
            mass: 0.8,
        });
        enter.start();
        const timer = setTimeout(() => {
            Animated.timing(position, { toValue: -360, duration: 280, useNativeDriver: true }).start(({ finished }) => {
                if (finished) onHide?.();
            });
        }, Math.max(0, duration));
        return () => {
            clearTimeout(timer);
            position.stopAnimation();
        };
    }, [duration, message, onHide, position]);

    if (!message) return null;

    return (
        <Animated.View
            pointerEvents="none"
            accessibilityRole="alert"
            style={[styles.position, { top: insets.top + 10, transform: [{ translateX: position }] }]}
        >
            <View style={[styles.notification, { backgroundColor: appearance.color }]}>
                <Ionicons name={appearance.icon} size={19} color={colors.card} />
                <Text style={styles.message} numberOfLines={3}>{message}</Text>
            </View>
        </Animated.View>
    );
}

const styles = StyleSheet.create({
    position: { position: 'absolute', right: 14, maxWidth: '88%', zIndex: 30 },
    notification: {
        minHeight: HEIGHT,
        paddingHorizontal: 13,
        paddingVertical: 9,
        borderRadius: 13,
        flexDirection: 'row',
        alignItems: 'center',
        gap: 8,
        elevation: 8,
        shadowColor: '#000',
        shadowOpacity: 0.16,
        shadowRadius: 12,
        shadowOffset: { width: 0, height: 4 },
    },
    message: { flexShrink: 1, color: colors.card, fontSize: 12, fontWeight: '700', textAlign: 'right' },
});
