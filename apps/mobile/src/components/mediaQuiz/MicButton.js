import React, { useEffect, useRef } from 'react';
import { Animated, Easing, Pressable, StyleSheet, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { colors } from '@/theme';

// دکمه میکروفون؛ وقتی میکروفون واقعاً در حال ضبط است حلقه‌ای ضربان می‌زند
const MicButton = React.memo(function MicButton({ listening, ready, disabled, onPress, size = 84 }) {
    const pulse = useRef(new Animated.Value(0)).current;

    useEffect(() => {
        if (!ready) {
            pulse.stopAnimation();
            pulse.setValue(0);
            return undefined;
        }
        const loop = Animated.loop(
            Animated.timing(pulse, {
                toValue: 1,
                duration: 1300,
                easing: Easing.out(Easing.quad),
                useNativeDriver: true,
            })
        );
        loop.start();
        return () => loop.stop();
    }, [ready, pulse]);

    const ringScale = pulse.interpolate({ inputRange: [0, 1], outputRange: [1, 1.75] });
    const ringOpacity = pulse.interpolate({ inputRange: [0, 1], outputRange: [0.4, 0] });
    const box = size * 1.8;

    return (
        <View style={[styles.wrap, { width: box, height: box }]}>
            {ready ? (
                <Animated.View
                    pointerEvents="none"
                    style={[
                        styles.ring,
                        {
                            width: size,
                            height: size,
                            borderRadius: size / 2,
                            opacity: ringOpacity,
                            transform: [{ scale: ringScale }],
                        },
                    ]}
                />
            ) : null}
            <Pressable
                onPress={onPress}
                disabled={disabled}
                accessibilityRole="button"
                accessibilityLabel={listening ? 'توقف' : 'شروع تلفظ'}
                style={({ pressed }) => [
                    styles.mic,
                    { width: size, height: size, borderRadius: size / 2 },
                    listening && styles.micOn,
                    disabled && styles.micOff,
                    pressed && { opacity: 0.85, transform: [{ scale: 0.96 }] },
                ]}
            >
                <Ionicons name={listening ? 'stop' : 'mic'} size={size * 0.42} color={listening ? '#FFFFFF' : colors.primary} />
            </Pressable>
        </View>
    );
});

export default MicButton;

const styles = StyleSheet.create({
    wrap: { alignItems: 'center', justifyContent: 'center' },
    ring: { position: 'absolute', backgroundColor: colors.danger },
    mic: { backgroundColor: colors.primarySoft, alignItems: 'center', justifyContent: 'center' },
    micOn: { backgroundColor: colors.danger },
    micOff: { opacity: 0.4 },
});