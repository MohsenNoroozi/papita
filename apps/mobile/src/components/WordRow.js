import React, {useCallback, useRef, useState} from 'react';
import {PanResponder, Pressable, StyleSheet, useWindowDimensions, View} from 'react-native';
import {Animated} from 'react-native';
import Text from '@/components/AppText';
import {Ionicons} from '@expo/vector-icons';
import {colors} from '@/theme';
import BoxStars from './BoxStars';
import DueBadge from './DueBadge';
import SpeakButton from './SpeakButton';

// فقط با تغییر propهای خودش دوباره رندر می‌شود (همه propها primitive یا آبجکت ثابت‌اند)
const WordRow = React.memo(
    function WordRow(
        {
            id,
            en,
            fa,
            box,
            status,
            dimmed,
            selected,
            selecting,
            onToggle,
            onMarkKnown,
            onMarkUnknown
        }) {
        const toggle = useCallback(() => onToggle?.(id), [onToggle, id]);
        const [, setSwiping] = useState(false);
        const translateX = useRef(new Animated.Value(0)).current;
        const {width} = useWindowDimensions();
        const maxShift = width * 0.32;
        const responder = useRef(null);
        responder.current = PanResponder.create({
            onMoveShouldSetPanResponder: (_, gesture) => !selecting && Math.abs(gesture.dx) > 8 && Math.abs(gesture.dx) > Math.abs(gesture.dy) * 1.2,
            onPanResponderGrant: () => setSwiping(true),
            onPanResponderMove: (_, gesture) => translateX.setValue(Math.min(maxShift, Math.max(-maxShift, gesture.dx))),
            onPanResponderRelease: (_, gesture) => {
                setSwiping(false);
                if (gesture.dx > maxShift * 0.45) onMarkKnown?.([id]);
                else if (gesture.dx < -maxShift * 0.45) onMarkUnknown?.([id]);
                Animated.spring(translateX, {toValue: 0, useNativeDriver: true, speed: 24, bounciness: 2}).start();
            },
            onPanResponderTerminate: () => {
                setSwiping(false);
                Animated.spring(translateX, {toValue: 0, useNativeDriver: true, speed: 24, bounciness: 2}).start();
            },
        });
        return (
            <View style={styles.swipeWrap}>
                <View pointerEvents="none" style={[styles.knownReveal, {width: maxShift, right: 0}]}>
                    <Ionicons name="checkmark-circle" size={19} color="#888"/>
                    <Text style={styles.knownHint}>بلدم</Text>
                </View>
                <View pointerEvents="none" style={[styles.knownReveal, {width: maxShift, left: 0}]}>
                    <Ionicons name="close-circle" size={19} color="#888"/>
                    <Text style={styles.knownHint}>نیاز به تمرین</Text>
                </View>
                <Animated.View {...responder.current.panHandlers} style={{transform: [{translateX}]}}>
                    <Pressable
                        onPress={selecting ? toggle : undefined}
                        onLongPress={onToggle ? toggle : undefined}
                        style={[styles.row, dimmed && styles.dimmed, selected && styles.selected]}
                    >
                        <SpeakButton text={en} size={18}/>
                        <View style={styles.wordCol}>
                            <Text style={styles.en}>{en}</Text>
                            <BoxStars box={box} size={14} style={styles.stars}/>
                        </View>
                        <View style={styles.faCol}>
                            <Text style={styles.fa}>{fa}</Text>
                            {status ? <DueBadge status={status}/> : null}
                        </View>
                    </Pressable>
                </Animated.View>
            </View>
        );
    });

export default WordRow;

const styles = StyleSheet.create({
    swipeWrap: {position: 'relative', overflow: 'hidden', borderRadius: 8},
    knownReveal: {
        position: 'absolute',
        top: 0,
        bottom: 0,
        right: 0,
        alignItems: 'center',
        justifyContent: 'center',
        flexDirection: 'row',
        gap: 5
    },
    row: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 12,
        backgroundColor: colors.card,
        borderRadius: 8,
        paddingVertical: 4,
        paddingHorizontal: 12,
        borderWidth: 2,
        borderColor: 'transparent',
    },
    dimmed: {opacity: 0.45},
    selected: {backgroundColor: colors.primarySoft, borderColor: colors.primary},
    wordCol: {flex: 1, gap: 4},
    en: {fontSize: 18, fontWeight: '700', color: colors.text, textAlign: 'left'},
    stars: {alignSelf: 'flex-start', justifyContent: 'flex-start'},
    faCol: {flex: 1, gap: 4, alignItems: 'flex-end'},
    fa: {fontSize: 16, color: colors.sub, textAlign: 'right', writingDirection: 'rtl'},
    knownHint: {fontSize: 13, color: '#888', textAlign: 'center'},
});
