import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { Animated, PanResponder, Pressable, StyleSheet, View } from 'react-native';
import Text from '@/components/AppText';
import { Image } from 'expo-image';
import { VideoView } from 'expo-video';
import { Ionicons } from '@expo/vector-icons';
import { colors } from '@/theme';

const formatTime = (ms) => {
    const seconds = Math.floor((ms || 0) / 1000);
    return `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, '0')}`;
};

function Timeline({ positionMs, durationMs, onSeek }) {
    const [width, setWidth] = useState(0);
    const seekAt = useCallback((x) => {
        if (width > 0 && durationMs > 0) onSeek(Math.max(0, Math.min(durationMs, (x / width) * durationMs)));
    }, [width, durationMs, onSeek]);
    const responder = useMemo(() => PanResponder.create({
        onStartShouldSetPanResponder: () => true,
        onMoveShouldSetPanResponder: () => true,
        onPanResponderGrant: (e) => seekAt(e.nativeEvent.locationX),
        onPanResponderMove: (e) => seekAt(e.nativeEvent.locationX),
    }), [seekAt]);
    const progress = durationMs > 0 ? Math.min(1, positionMs / durationMs) : 0;

    return (
        <View style={styles.timeline}>
            <Text style={styles.time}>{formatTime(durationMs)}</Text>
            <View
                {...responder.panHandlers}
                onLayout={(e) => setWidth(e.nativeEvent.layout.width)}
                style={styles.trackWrap}
                accessibilityRole="adjustable"
                accessibilityLabel="موقعیت پخش"
                accessibilityValue={{ min: 0, max: durationMs, now: positionMs }}
            >
                <View style={styles.track} />
                <View style={[styles.fill, { width: `${progress * 100}%` }]} />
                <View style={[styles.thumb, { left: `${progress * 100}%` }]} />
            </View>
            <Text style={styles.time}>{formatTime(positionMs)}</Text>
        </View>
    );
}

export default function MediaPlayerView({ isVideo, player, thumb, height, positionMs, durationMs, playing, repeatPause, onSeek, onTogglePlay }) {
    const [opacity] = useState(() => new Animated.Value(0.35));
    const showPauseIndicator = playing && repeatPause;
    useEffect(() => {
        if (!showPauseIndicator) {
            opacity.stopAnimation();
            opacity.setValue(0);
            return;
        }
        opacity.stopAnimation();
        opacity.setValue(0);
        const blink = Animated.loop(Animated.sequence([
            Animated.timing(opacity, { toValue: 0.8, duration: 900, useNativeDriver: true }),
            Animated.timing(opacity, { toValue: 0.12, duration: 900, useNativeDriver: true }),
        ]));
        blink.start();
        return () => blink.stop();
    }, [showPauseIndicator, opacity]);

    const timeline = <Timeline positionMs={positionMs} durationMs={durationMs} onSeek={onSeek} />;
    const pauseIndicator = showPauseIndicator && (
        <Animated.View pointerEvents="none" style={[styles.pauseIndicator, { opacity }]}>
            <Ionicons name="pause-circle" size={14} color="#fff" />
        </Animated.View>
    );
    if (isVideo) {
        return (
            <View style={[styles.videoWrap, { height }]}>
                <VideoView
                    player={player}
                    nativeControls={false}
                    contentFit="contain"
                    allowsPictureInPicture={false}
                    style={StyleSheet.absoluteFill}
                />
                {pauseIndicator}
                <Pressable
                    style={styles.videoTapTarget}
                    onPress={onTogglePlay}
                    accessibilityRole="button"
                    accessibilityLabel="تغییر وضعیت پخش"
                />
                {timeline}
            </View>
        );
    }

    const size = height - 24;
    return (
        <View style={[styles.audio, { height }]}>
            <Pressable
                style={[styles.cover, { width: size, height: size }]}
                onPress={onTogglePlay}
                accessibilityRole="button"
                accessibilityLabel="تغییر وضعیت پخش"
            >
                {thumb ? (
                    <Image source={{ uri: thumb }} contentFit="cover" style={StyleSheet.absoluteFill} />
                ) : (
                    <Ionicons name="musical-notes" size={size * 0.4} color={colors.primary} />
                )}
            </Pressable>
            {pauseIndicator}
            {timeline}
        </View>
    );
}

const styles = StyleSheet.create({
    videoWrap: { width: '100%', backgroundColor: '#000' },
    videoTapTarget: { ...StyleSheet.absoluteFillObject, bottom: 42 },
    audio: { width: '100%', alignItems: 'center', justifyContent: 'center', backgroundColor: colors.primarySoft },
    timeline: { position: 'absolute', left: 18, right: 18, bottom: 10, height: 28, flexDirection: 'row', alignItems: 'center', gap: 8, writingDirection: 'ltr' },
    pauseIndicator: { position: 'absolute', right: 18, bottom: 40, zIndex: 2 },
    time: { color: '#fff', fontSize: 11, fontVariant: ['tabular-nums'], textShadowColor: 'rgba(0,0,0,0.45)', textShadowOffset: { width: 1, height: 1 }, textShadowRadius: 4 },
    trackWrap: { flex: 1, height: 28, justifyContent: 'center', direction: 'ltr' },
    track: { height: 4, borderRadius: 2, backgroundColor: 'rgba(255,255,255,0.42)' },
    fill: { position: 'absolute', left: 0, height: 4, borderRadius: 2, backgroundColor: colors.primary },
    thumb: { position: 'absolute', width: 12, height: 12, marginLeft: -6, borderRadius: 6, backgroundColor: colors.primary },
    cover: {
        borderRadius: 24,
        overflow: 'hidden',
        backgroundColor: colors.primarySoft,
        alignItems: 'center',
        justifyContent: 'center',
        elevation: 4,
        shadowColor: '#000',
        shadowOpacity: 0.15,
        shadowRadius: 12,
        shadowOffset: { width: 0, height: 4 },
    },
});
