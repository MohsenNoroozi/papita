import React, { useCallback, useEffect, useRef } from 'react';
import { Animated, Easing, Pressable, StyleSheet, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { SLOW_RATE } from '@/hooks/useSegmentPlayer';
import { colors } from '@/theme';

// دکمه پخش بازه مدیا؛ لمس = پخش/توقف، نگه‌داشتن = پخش آهسته
const SegmentPlayButton = React.memo(function SegmentPlayButton({ playing, onPlay, onStop, size = 64, disabled }) {
    const pulse = useRef(new Animated.Value(0)).current;

    useEffect(() => {
        if (!playing) {
            pulse.stopAnimation();
            pulse.setValue(0);
            return undefined;
        }
        const loop = Animated.loop(
            Animated.timing(pulse, {
                toValue: 1,
                duration: 1200,
                easing: Easing.out(Easing.quad),
                useNativeDriver: true,
            })
        );
        loop.start();
        return () => loop.stop();
    }, [playing, pulse]);

    const press = useCallback(() => (playing ? onStop() : onPlay()), [playing, onPlay, onStop]);
    const longPress = useCallback(() => onPlay(SLOW_RATE), [onPlay]);

    const ringScale = pulse.interpolate({ inputRange: [0, 1], outputRange: [1, 1.6] });
    const ringOpacity = pulse.interpolate({ inputRange: [0, 1], outputRange: [0.35, 0] });
    const box = size + 16;

    return (
        <View style={[styles.wrap, { width: box, height: box }]}>
            {playing ? (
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
                onPress={press}
                onLongPress={longPress}
                delayLongPress={350}
                disabled={disabled}
                hitSlop={8}
                accessibilityRole="button"
                accessibilityLabel={playing ? 'توقف' : 'پخش عبارت'}
                accessibilityHint="برای پخش آهسته‌تر نگه دار"
                style={({ pressed }) => [
                    styles.btn,
                    { width: size, height: size, borderRadius: size / 2 },
                    playing && styles.btnOn,
                    disabled && styles.disabled,
                    pressed && styles.pressed,
                ]}
            >
                <Ionicons name={playing ? 'stop' : 'volume-high'} size={size * 0.46} color={playing ? '#FFFFFF' : colors.primary} />
            </Pressable>
        </View>
    );
});

export default SegmentPlayButton;

const styles = StyleSheet.create({
    wrap: { alignItems: 'center', justifyContent: 'center' },
    ring: { position: 'absolute', backgroundColor: colors.primary },
    btn: { backgroundColor: colors.primarySoft, alignItems: 'center', justifyContent: 'center' },
    btnOn: { backgroundColor: colors.primary },
    disabled: { opacity: 0.4 },
    pressed: { opacity: 0.85, transform: [{ scale: 0.96 }] },
});