import React, { useCallback } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { Image } from 'expo-image';
import Text from '@/components/AppText';
import { Ionicons } from '@expo/vector-icons';
import { colors } from '@/theme';
import {resolveMediaUrl} from '@/lib/avatar';

const MediaRow = React.memo(function MediaRow({ id, type, title, description, thumb, thumbnailUrl, onPress, style }) {
    const press = useCallback(() => onPress(id), [onPress, id]);
    const [imageUri, setImageUri] = React.useState(thumb || null);
    React.useEffect(() => {
        let alive = true;
        if (thumb) {
            setImageUri(thumb);
        } else if (thumbnailUrl) {
            Promise.resolve(resolveMediaUrl(thumbnailUrl)).then((uri) => {
                if (alive) setImageUri(uri);
            });
        } else {
            setImageUri(null);
        }
        return () => { alive = false; };
    }, [thumb, thumbnailUrl]);
    return (
        <Pressable onPress={press} style={({ pressed }) => [styles.card, style, pressed && styles.pressed]}>
            <View style={styles.cover}>
                {imageUri ? <Image source={{ uri: imageUri }} style={StyleSheet.absoluteFill} contentFit="cover" cachePolicy="memory-disk" /> : (
                    <View style={styles.icon}><Ionicons name={type === 'audio' ? 'musical-notes' : 'videocam'} size={30} color={colors.primary} /></View>
                )}
            </View>
            <View style={styles.texts}>
                <Text style={styles.title} numberOfLines={2}>{title}</Text>
                {!!description && <Text style={styles.desc} numberOfLines={2}>{description}</Text>}
            </View>
        </Pressable>
    );
});

export default MediaRow;

const styles = StyleSheet.create({
    card: { direction: 'ltr', minWidth: 0, minHeight: 64, flexDirection: 'row', alignItems: 'center', overflow: 'hidden', backgroundColor: colors.card, borderRadius: 18, borderWidth: StyleSheet.hairlineWidth, borderColor: colors.border ?? 'rgba(0,0,0,0.08)' },
    pressed: { opacity: 0.88, transform: [{ scale: 0.985 }] },
    cover: { width: 64, height: 64, aspectRatio: 1, backgroundColor: colors.primarySoft, alignItems: 'center', justifyContent: 'center', overflow: 'hidden' },
    icon: { width: 54, height: 54, borderRadius: 18, backgroundColor: colors.card, alignItems: 'center', justifyContent: 'center' },
    play: { position: 'absolute', right: 10, bottom: 10, width: 34, height: 34, borderRadius: 17, backgroundColor: 'rgba(0,0,0,0.58)', alignItems: 'center', justifyContent: 'center' },
    texts: { flex: 1, minWidth: 0, paddingHorizontal: 12, paddingVertical: 11, gap: 4, justifyContent: 'center' },
    title: { fontSize: 15, fontWeight: '700', color: colors.text, textAlign: 'left', writingDirection: 'ltr' },
    desc: { fontSize: 12, lineHeight: 17, color: colors.sub, textAlign: 'left' },
});
