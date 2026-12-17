import React, { memo, useCallback, useMemo, useRef, useState } from 'react';
import { Animated, PanResponder, Pressable, StyleSheet, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import Text from '@/components/AppText';
import { colors } from '@/theme';

const CHIP_HEIGHT = 44;
const DRAG_SLOP = 6; // حداقل جابه‌جایی (px) برای شروع درگ؛ کمتر از آن «لمس ساده» است
const ZONE_MARGIN = 16; // تلورانس رها کردن اطراف ناحیه پاسخ

// ---------- توابع کمکی ----------
// مرکز کلمه درگ‌شده (در مختصات پنجره)
const centerOf = (d, dx, dy) => ({ cx: d.x + d.w / 2 + dx, cy: d.y + d.h / 2 + dy });

function isInsideZone(d, dx, dy) {
    const { cx, cy } = centerOf(d, dx, dy);
    const z = d.zone;
    return cx >= z.x - ZONE_MARGIN && cx <= z.x + z.w + ZONE_MARGIN && cy >= z.y - ZONE_MARGIN && cy <= z.y + z.h + ZONE_MARGIN;
}

// اندیس درج: اولین کلمه‌ای که «قبل از نقطه رها کردن» نیست (ردیف‌ها بالا به پایین، ردیف‌ها چپ به راست)
function insertionIndex(ids, rects, px, py) {
    for (let i = 0; i < ids.length; i++) {
        const r = rects.get(ids[i]);
        if (!r) continue;
        const before = py > r.y + r.height ? true : py < r.y ? false : r.x + r.width / 2 < px;
        if (!before) return i;
    }
    return ids.length;
}

// ---------- یک کلمه قابل‌کشیدن ----------
const Chip = memo(function Chip({
                                    token,
                                    inAnswer,
                                    hidden,
                                    tone,
                                    disabled,
                                    onTap,
                                    onGrab,
                                    onDragStart,
                                    onDragMove,
                                    onDragEnd,
                                    onChipLayout,
                                }) {
    const ref = useRef(null);
    const dragging = useRef(false);
    const live = useRef({});
    live.current = { token, inAnswer, disabled, onTap, onGrab, onDragStart, onDragMove, onDragEnd };

    const responder = useRef(
        PanResponder.create({
            onStartShouldSetPanResponder: () => !live.current.disabled,
            onPanResponderTerminationRequest: () => false, // کشیدن کارت/اسکرول جلوی درگ را نگیرد
            onPanResponderGrant: () => {
                dragging.current = false;
                live.current.onGrab(true);
            },
            onPanResponderMove: (_, g) => {
                if (!dragging.current) {
                    if (Math.abs(g.dx) < DRAG_SLOP && Math.abs(g.dy) < DRAG_SLOP) return;
                    dragging.current = true;
                    ref.current?.measureInWindow((x, y, w, h) => {
                        if (dragging.current) live.current.onDragStart(live.current.token, live.current.inAnswer, { x, y, w, h });
                    });
                }
                live.current.onDragMove(g.dx, g.dy);
            },
            onPanResponderRelease: (_, g) => {
                const h = live.current;
                h.onGrab(false);
                if (dragging.current) {
                    dragging.current = false;
                    h.onDragEnd(g.dx, g.dy);
                } else {
                    h.onTap(h.token, h.inAnswer); // لمس ساده: جابه‌جایی سریع بین بانک و پاسخ
                }
            },
            onPanResponderTerminate: () => {
                live.current.onGrab(false);
                if (dragging.current) {
                    dragging.current = false;
                    live.current.onDragEnd(null, null);
                }
            },
        })
    ).current;

    const onLayout = useCallback((e) => onChipLayout(token.id, e.nativeEvent.layout), [onChipLayout, token.id]);

    return (
        <View
            ref={ref}
            collapsable={false}
            onLayout={inAnswer ? onLayout : undefined}
            {...responder.panHandlers}
            style={[styles.chip, styles[`chip_${tone}`], hidden && styles.chipHidden]}
        >
            <Text style={[styles.chipText, styles[`chipText_${tone}`]]}>{token.text}</Text>
        </View>
    );
});

/**
 * چیدن کلمه‌ها با کشیدن و رها کردن
 *
 * tokens          [{ id, text }] به ترتیب نامرتب (بانک)
 * placed          آرایه id کلمه‌های چیده‌شده در ناحیه پاسخ (به ترتیب)
 * onPlacedChange  (nextPlaced) => void
 * onGrab(bool)    لمس شروع/تمام شد (برای قفل‌کردن اسکرول والد)
 * status          idle | correct | wrong
 *
 * - کلمه را از بانک به ناحیه پاسخ بکش (در هر جایی بین کلمه‌ها رها کن)
 * - کلمه‌های ناحیه پاسخ را جابه‌جا کن یا بیرون از ناحیه رها کن تا به بانک برگردند
 * - لمس ساده یک کلمه هم آن را جابه‌جا می‌کند
 * مختصات‌ها با measureInWindow گرفته می‌شود و «کلمه شناور» جدا از چیدمان رندر می‌شود.
 */
export default function WordSorter({ tokens, placed, onPlacedChange, onGrab, disabled = false, status = 'idle' }) {
    const rootRef = useRef(null);
    const zoneRef = useRef(null);
    const rects = useRef(new Map()); // layout کلمه‌های ناحیه پاسخ (نسبت به ناحیه)
    const drag = useRef(null);
    const pending = useRef(0); // شناسه درگ در حال آماده‌سازی؛ ۰ = هیچ
    const seq = useRef(0);
    const hoverRef = useRef(false);

    const base = useRef(new Animated.ValueXY()).current; // جای اولیه کلمه شناور
    const delta = useRef(new Animated.ValueXY()).current; // جابه‌جایی انگشت
    const ghostX = useMemo(() => Animated.add(base.x, delta.x), [base, delta]);
    const ghostY = useMemo(() => Animated.add(base.y, delta.y), [base, delta]);

    const [ghost, setGhost] = useState(null); // { token, w, h }
    const [hover, setHover] = useState(false);
    const clearProgress = useRef(new Animated.Value(0)).current;

    const latest = useRef({});
    latest.current = { placed, onPlacedChange };

    const tokenById = useMemo(() => new Map(tokens.map((t) => [t.id, t])), [tokens]);
    const answerTokens = useMemo(() => placed.map((id) => tokenById.get(id)).filter(Boolean), [placed, tokenById]);
    const bankTokens = useMemo(() => {
        const used = new Set(placed);
        return tokens.filter((t) => !used.has(t.id));
    }, [tokens, placed]);

    React.useEffect(() => {
        Animated.timing(clearProgress, {
            toValue: placed.length > 0 ? 1 : 0,
            duration: 180,
            useNativeDriver: true,
        }).start();
    }, [clearProgress, placed.length]);

    const clearButtonStyle = {
        opacity: clearProgress,
        transform: [
            { scale: clearProgress.interpolate({ inputRange: [0, 1], outputRange: [0.75, 1] }) },
            { translateY: clearProgress.interpolate({ inputRange: [0, 1], outputRange: [-4, 0] }) },
        ],
    };

    const onChipLayout = useCallback((id, layout) => rects.current.set(id, layout), []);

    const onTap = useCallback((token, inAnswer) => {
        const { placed: cur, onPlacedChange: change } = latest.current;
        change(inAnswer ? cur.filter((id) => id !== token.id) : [...cur, token.id]);
    }, []);

    const onDragStart = useCallback(
        (token, inAnswer, rect) => {
            const sid = ++seq.current;
            pending.current = sid;
            rootRef.current?.measureInWindow((rx, ry) => {
                zoneRef.current?.measureInWindow((zx, zy, zw, zh) => {
                    if (pending.current !== sid) return; // قبل از آماده‌شدن رها شد
                    drag.current = { token, inAnswer, ...rect, zone: { x: zx, y: zy, w: zw, h: zh } };
                    base.setValue({ x: rect.x - rx, y: rect.y - ry });
                    setGhost({ token, w: rect.w, h: rect.h });
                });
            });
        },
        [base]
    );

    const onDragMove = useCallback(
        (dx, dy) => {
            delta.setValue({ x: dx, y: dy });
            const d = drag.current;
            if (!d) return;
            const over = isInsideZone(d, dx, dy);
            if (over !== hoverRef.current) {
                hoverRef.current = over;
                setHover(over);
            }
        },
        [delta]
    );

    const onDragEnd = useCallback(
        (dx, dy) => {
            pending.current = 0;
            const d = drag.current;
            drag.current = null;
            hoverRef.current = false;
            setHover(false);
            setGhost(null);
            delta.setValue({ x: 0, y: 0 });
            if (!d || dx == null) return; // لغو شد

            const { placed: cur, onPlacedChange: change } = latest.current;
            const without = d.inAnswer ? cur.filter((id) => id !== d.token.id) : cur;
            let next = without;
            if (isInsideZone(d, dx, dy)) {
                const { cx, cy } = centerOf(d, dx, dy);
                const at = insertionIndex(without, rects.current, cx - d.zone.x, cy - d.zone.y);
                next = [...without.slice(0, at), d.token.id, ...without.slice(at)];
            }
            const same = next.length === cur.length && next.every((id, i) => id === cur[i]);
            if (!same) change(next);
        },
        [delta]
    );

    const draggingId = ghost?.token.id;
    const answerTone = status === 'correct' ? 'success' : status === 'wrong' ? 'danger' : 'answer';
    const chipProps = { disabled, onTap, onGrab, onDragStart, onDragMove, onDragEnd, onChipLayout };

    return (
        <View ref={rootRef} collapsable={false} style={styles.root}>
            <View
                ref={zoneRef}
                collapsable={false}
                style={[
                    styles.zone,
                    hover && styles.zoneHover,
                    status === 'correct' && styles.zoneSuccess,
                    status === 'wrong' && styles.zoneDanger,
                ]}
            >
                <Animated.View
                    pointerEvents={placed.length > 0 ? 'auto' : 'none'}
                    style={[styles.clearButtonWrap, clearButtonStyle]}
                >
                    <Pressable
                        accessibilityRole="button"
                        accessibilityLabel="پاک کردن کلمه‌های چیده‌شده"
                        onPress={() => onPlacedChange([])}
                        style={({ pressed }) => [styles.clearButton, pressed && styles.clearButtonPressed]}
                    >
                        <Ionicons name="close" size={18} color={colors.sub} />
                    </Pressable>
                </Animated.View>
                {answerTokens.length === 0 && (
                    <View style={styles.placeholderWrap} pointerEvents="none">
                        <Text style={styles.placeholder}>کلمه‌ها را انتخاب کن و اینجا بچین</Text>
                    </View>
                )}
                {answerTokens.map((t) => (
                    <Chip key={t.id} token={t} inAnswer tone={answerTone} hidden={draggingId === t.id} {...chipProps} />
                ))}
            </View>

            <View style={styles.bank}>
                {bankTokens.map((t) => (
                    <Chip key={t.id} token={t} inAnswer={false} tone="bank" hidden={draggingId === t.id} {...chipProps} />
                ))}
            </View>

            {ghost ? (
                <Animated.View
                    pointerEvents="none"
                    style={[
                        styles.chip,
                        styles.chip_ghost,
                        { width: ghost.w, height: ghost.h, transform: [{ translateX: ghostX }, { translateY: ghostY }, { scale: 1.06 }] },
                    ]}
                >
                    <Text style={[styles.chipText, styles.chipText_ghost]}>{ghost.token.text}</Text>
                </Animated.View>
            ) : null}
        </View>
    );
}

const styles = StyleSheet.create({
    root: { direction: 'ltr', gap: 12 },
    zone: {
        position: 'relative',
        minHeight: CHIP_HEIGHT * 2 + 32,
        flexDirection: 'row',
        flexWrap: 'wrap',
        alignContent: 'flex-start',
        gap: 8,
        padding: 12,
        borderRadius: 20,
        borderWidth: 2,
        borderStyle: 'dashed',
        borderColor: colors.starEmpty,
    },
    zoneHover: { borderColor: colors.primary, backgroundColor: colors.primarySoft },
    zoneSuccess: { borderStyle: 'solid', borderColor: colors.success, backgroundColor: colors.successSoft },
    zoneDanger: { borderStyle: 'solid', borderColor: colors.danger, backgroundColor: colors.dangerSoft },
    placeholderWrap: { ...StyleSheet.absoluteFillObject, alignItems: 'center', justifyContent: 'center', width: '100%', height: CHIP_HEIGHT * 2 },
    placeholder: { fontSize: 14, textAlign: 'center', color: colors.sub },
    clearButtonWrap: { position: 'absolute', top: 6, right: 6, zIndex: 2, elevation: 2 },
    clearButton: {
        width: 32,
        height: 32,
        borderRadius: 16,
        alignItems: 'center',
        justifyContent: 'center',
        backgroundColor: colors.bg,
        borderWidth: 1,
        borderColor: colors.border,
    },
    clearButtonPressed: { opacity: 0.7, transform: [{ scale: 0.94 }] },
    bank: {
        minHeight: CHIP_HEIGHT + 24,
        flexDirection: 'row',
        flexWrap: 'wrap',
        justifyContent: 'center',
        gap: 4,
        padding: 12,
        borderRadius: 20,
        backgroundColor: colors.bg,
    },

    chip: {
        height: CHIP_HEIGHT,
        paddingHorizontal: 12,
        borderRadius: 14,
        borderWidth: 1.5,
        alignItems: 'center',
        justifyContent: 'center',
    },
    chipHidden: { opacity: 0.2 },
    chipText: { fontSize: 16, fontWeight: '700', writingDirection: 'ltr' },

    chip_bank: {
        backgroundColor: colors.card,
        borderColor: colors.border,
        elevation: 1,
        shadowColor: '#000',
        shadowOpacity: 0.08,
        shadowRadius: 3,
        shadowOffset: { width: 0, height: 1 },
    },
    chipText_bank: { color: colors.text },
    chip_answer: { backgroundColor: colors.primarySoft, borderColor: colors.primary },
    chipText_answer: { color: colors.primary },
    chip_success: { backgroundColor: colors.card, borderColor: colors.success },
    chipText_success: { color: colors.success },
    chip_danger: { backgroundColor: colors.card, borderColor: colors.danger },
    chipText_danger: { color: colors.danger },
    chip_ghost: {
        position: 'absolute',
        top: 0,
        left: 0,
        zIndex: 100,
        elevation: 12,
        backgroundColor: colors.primary,
        borderColor: colors.primary,
        shadowColor: '#000',
        shadowOpacity: 0.25,
        shadowRadius: 10,
        shadowOffset: { width: 0, height: 6 },
    },
    chipText_ghost: { color: '#FFFFFF' },
});
