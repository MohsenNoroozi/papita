import React, { useCallback } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { Image } from 'expo-image';
import { Ionicons } from '@expo/vector-icons';
import Text from '@/components/AppText';
import { colors } from '@/theme';
import {resolveAvatarUrl} from "@/lib/avatar";

export const SOURCE_CARD_WIDTH = 148;
const COVER_HEIGHT = 148;

// کارت یک منبع: کاور + عنوان (حداکثر دو خط با ...)
const SourceCard = React.memo(function SourceCard({ id, title, imageUrl, dimmed, downloaded, onPress }) {
    const press = useCallback(() => onPress(id), [onPress, id]);

    return (
        <Pressable
            onPress={press}
            accessibilityRole="button"
            accessibilityLabel={title}
            style={({ pressed }) => [styles.card, dimmed && styles.dimmed, pressed && styles.pressed]}
        >
            <View style={styles.cover}>
                {imageUrl ? (
                    <Image
                        source={{ uri: resolveAvatarUrl(imageUrl) }}
                        contentFit="cover"
                        transition={200}
                        style={StyleSheet.absoluteFill}
                    />
                ) : (
                    <Ionicons name="library" size={44} color={colors.primary} style={styles.placeholder} />
                )}
                {downloaded ? (
                    <View style={styles.badge} accessibilityLabel="دریافت شده">
                        <Ionicons name="cloud-done" size={16} color={colors.primary} />
                    </View>
                ) : null}
            </View>
            <Text style={styles.title} numberOfLines={2} ellipsizeMode="tail">
                {title}
            </Text>
        </Pressable>
    );
});

export default SourceCard;

const styles = StyleSheet.create({
    card: {
        width: SOURCE_CARD_WIDTH,
        backgroundColor: colors.card,
        borderRadius: 20,
        overflow: 'hidden',
        shadowColor: '#000',
        shadowOpacity: 0.08,
        shadowRadius: 10,
        shadowOffset: { width: 0, height: 4 },
        elevation: 3,
    },
    cover: {
        width: '100%',
        height: COVER_HEIGHT,
        backgroundColor: colors.primarySoft,
        alignItems: 'center',
        justifyContent: 'center',
    },
    placeholder: { opacity: 0.6 },
    badge: {
        position: 'absolute',
        top: 8,
        right: 8,
        width: 28,
        height: 28,
        borderRadius: 14,
        backgroundColor: 'rgba(255,255,255,0.95)',
        alignItems: 'center',
        justifyContent: 'center',
        elevation: 2,
        shadowColor: '#000',
        shadowOpacity: 0.15,
        shadowRadius: 4,
        shadowOffset: { width: 0, height: 1 },
    },
    title: {
        minHeight: 52, // همیشه جای دو خط؛ کارت‌ها هم‌قد می‌مانند
        paddingHorizontal: 12,
        paddingVertical: 10,
        fontSize: 14,
        lineHeight: 20,
        fontWeight: '700',
        color: colors.text,
        textAlign: 'left',
        writingDirection: 'ltr',
    },
    dimmed: { opacity: 0.5 },
    pressed: { opacity: 0.9, transform: [{ scale: 0.97 }] },
});