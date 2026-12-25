import React, {useCallback, useRef, useState} from 'react';
import {
    Animated, PanResponder, Pressable,
    StyleSheet, useWindowDimensions, View,
} from 'react-native';
import Text from '@/components/AppText';
import {Ionicons} from '@expo/vector-icons';
import {colors} from '@/theme';
import BoxStars from './BoxStars';
import DueBadge from './DueBadge';
import SpeakButton from './SpeakButton';
import ScoreBadge from './ScoreBadge';

const THRESHOLD = 0.45;

const WordRow = React.memo(
    function WordRow(
        {
            id, en, fa, box, status, score, selected, selecting,
            onToggle, onSwipeRight, onSwipeLeft,
        }) {
        const toggle = useCallback(() => onToggle?.(id), [onToggle, id]);
        const [, setSwiping] = useState(false);
        const translateX = useRef(new Animated.Value(0)).current;
        const {width} = useWindowDimensions();
        const maxShift = width * 0.32;
        const pass = maxShift * THRESHOLD;

        // ---- همه از translateX مشتق می‌شوند (native driver) ----
        // حرکت فیزیکی به راست (dx > 0)
        const knownOpacity = translateX.interpolate({
            inputRange: [0, pass], outputRange: [0, 1], extrapolate: 'clamp',
        });
        const knownScale = translateX.interpolate({
            inputRange: [0, pass], outputRange: [0.7, 1.15], extrapolate: 'clamp',
        });
        // حرکت فیزیکی به چپ (dx < 0)
        const unknownOpacity = translateX.interpolate({
            inputRange: [-pass, 0], outputRange: [1, 0], extrapolate: 'clamp',
        });
        const unknownScale = translateX.interpolate({
            inputRange: [-pass, 0], outputRange: [1.15, 0.7], extrapolate: 'clamp',
        });

        // فقط وقتی ردیف از حد عادی بیرون می‌رود (حین خروج) محو و کوچک می‌شود
        const rowOpacity = translateX.interpolate({
            inputRange: [-width, -maxShift, maxShift, width],
            outputRange: [0, 1, 1, 0],
            extrapolate: 'clamp',
        });
        const rowScale = translateX.interpolate({
            inputRange: [-width, -maxShift, maxShift, width],
            outputRange: [0.9, 1, 1, 0.9],
            extrapolate: 'clamp',
        });

        const springBack = () =>
            Animated.spring(translateX, {toValue: 0, useNativeDriver: true, speed: 24, bounciness: 2}).start();

        const responder = useRef(null);
        responder.current = PanResponder.create({
            onMoveShouldSetPanResponder: (_, g) =>
                !selecting && Math.abs(g.dx) > 8 && Math.abs(g.dx) > Math.abs(g.dy) * 1.2,
            onPanResponderGrant: () => setSwiping(true),
            onPanResponderMove: (_, g) => translateX.setValue(Math.min(maxShift, Math.max(-maxShift, g.dx))),
            onPanResponderRelease: (_, g) => {
                setSwiping(false);
                const dir = g.dx > pass ? 1 : g.dx < -pass ? -1 : 0;
                if (dir === 0) return springBack();

                (dir > 0 ? onSwipeRight : onSwipeLeft)?.(id);
                springBack();
            },
            onPanResponderTerminate: () => {
                setSwiping(false);
                springBack();
            },
        });

        return (
            <View style={styles.swipeWrap}>
                {/* با حرکت کارت به راست، راهنما در سمت چپ دیده می‌شود. */}
                <Animated.View
                    pointerEvents="none"
                    style={[styles.reveal, styles.revealKnown, {width: width, left: 0, opacity: knownOpacity}]}
                >
                    <Animated.View style={[styles.hint, styles.hintKnown, {width: maxShift, transform: [{scale: knownScale}]}]}>
                        <Text style={[styles.hintText, {color: colors.gold}]}>سطح کمتر</Text>
                        <Ionicons name="trophy-outline" size={22} color={colors.gold}/>
                    </Animated.View>
                </Animated.View>

                {/* چپ کشیدن: نیاز به تمرین */}
                <Animated.View
                    pointerEvents="none"
                    style={[styles.reveal, styles.revealUnknown, {width: width, right: 0, opacity: unknownOpacity}]}
                >
                    <Animated.View style={[styles.hint, styles.hintUnknown, {width: maxShift, transform: [{scale: unknownScale}]}]}>
                        <Ionicons name="reload-circle" size={22} color={colors.primary}/>
                        <Text style={[styles.hintText, {color: colors.primary}]}>سطح کاربر</Text>
                    </Animated.View>
                </Animated.View>

                <Animated.View
                    {...responder.current.panHandlers}
                    style={{opacity: rowOpacity, transform: [{translateX}, {scale: rowScale}]}}
                >
                    <Pressable
                        onPress={selecting ? toggle : undefined}
                        onLongPress={onToggle ? toggle : undefined}
                        style={[styles.row, selected && styles.selected]}
                    >
                        <SpeakButton text={en} size={18}/>
                        <View style={styles.wordCol}>
                            <View style={styles.wordTitle}>
                                <Text style={styles.en}>{en}</Text>
                                <ScoreBadge score={score} inline />
                            </View>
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
    swipeWrap: {position: 'relative', overflow: 'hidden', borderRadius: 12, direction: 'ltr'},
    // لایه‌ی رنگی پشت ردیف؛ تمام عرض تا هنگام خروج ردیف، جای خالی دیده نشود
    reveal: {position: 'absolute', top: 0, bottom: 0},
    revealKnown: {backgroundColor: colors.goldSoft, alignItems: 'flex-start'},
    revealUnknown: {backgroundColor: colors.primarySoft, alignItems: 'flex-end'},
    hint: {
        flex: 1,
        alignItems: 'center',
        justifyContent: 'center',
        flexDirection: 'row',
        gap: 5,
    },
    hintKnown: {},
    hintUnknown: {},
    hintText: {fontSize: 13, fontWeight: '700', textAlign: 'center'},
    row: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 12,
        backgroundColor: colors.card,
        borderRadius: 12,
        paddingVertical: 4,
        paddingHorizontal: 12,
        borderWidth: 2,
        borderColor: 'transparent',
        direction: 'ltr',
    },
    selected: {backgroundColor: colors.primarySoft, borderColor: colors.primary},
    wordCol: {flex: 1, gap: 4},
    wordTitle: {flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 6},
    en: {fontSize: 18, fontWeight: '700', color: colors.text, textAlign: 'left'},
    stars: {alignSelf: 'flex-start', justifyContent: 'flex-start'},
    faCol: {flex: 1, gap: 4, alignItems: 'flex-end'},
    fa: {fontSize: 16, color: colors.sub, textAlign: 'right', writingDirection: 'rtl'},
});
