import React from 'react';
import { Pressable, StyleSheet } from 'react-native';
import Text from '@/components/AppText';
import { colors } from '@/theme';

export default function Button({ title, onPress, variant = 'primary', disabled, icon, style }) {
    return (
        <Pressable
            onPress={onPress}
            disabled={disabled}
            style={({ pressed }) => [
                styles.base,
                styles[variant],
                disabled && styles.disabled,
                pressed && { opacity: 0.85, transform: [{ scale: 0.98 }] },
                style,
            ]}
        >
            <>
                {icon ? <>{React.cloneElement(icon, { color: variant === 'primary' ? '#fff' : colors.primary })}</> : null}
                <Text style={[styles.text, styles[`${variant}Text`]]}>{title}</Text>
            </>
        </Pressable>
    );
}

const styles = StyleSheet.create({
    base: {
        paddingVertical: 16,
        paddingHorizontal: 20,
        borderRadius: 16,
        alignItems: 'center',
        justifyContent: 'center',
        flexDirection: 'row',
        gap: 8,
    },
    primary: { backgroundColor: colors.primary },
    soft: { backgroundColor: colors.primarySoft },
    ghost: { backgroundColor: 'transparent' },
    outline: { backgroundColor: 'transparent', borderWidth: 1, borderColor: colors.border },
    danger: { backgroundColor: colors.danger },
    disabled: { opacity: 0.4 },
    text: { color: '#fff', fontSize: 17, fontWeight: '700' },
    softText: { color: colors.primary },
    ghostText: { color: colors.sub, fontWeight: '600' },
    outlineText: { color: colors.primary },
    dangerText: { color: '#fff' },
});
