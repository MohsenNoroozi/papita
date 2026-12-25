import React, { useCallback, useEffect, useRef, useState } from 'react';
import { ActivityIndicator, Alert, Animated, FlatList, PanResponder, Pressable, StyleSheet, View, useWindowDimensions } from 'react-native';
import Text from '@/components/AppText';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { PROGRESS_PREFIX } from '@/storage';

import { useSettings } from '@/context/SettingsContext';
import { useProgress } from '@/context/ProgressContext';
import useMediaData from '@/hooks/useMediaData';
import usePhraseSession from '@/hooks/usePhraseSession';
import { colors } from '@/theme';
import Button from '@/components/Button';
import ProgressBar from '@/components/ProgressBar';
import ScreenHeader from '@/components/ScreenHeader';
import MediaPlayerView from '@/components/media/MediaPlayerView';
import MediaControls from '@/components/media/MediaControls';
import MediaSettingsPopup from '@/components/media/MediaSettingsPopup';
import PhraseItem from '@/components/media/PhraseItem';
import FloatingBar from '@/components/FloatingBar';

const keyExtractor = (p) => String(p.id);
const NO_PHRASES = []; // ثابت: تا قبل از بارگذاری، هر رندر آرایه جدید نسازد
const PULL_TRIGGER = 50; // جابه‌جایی آیکون (px) که دانلود را شروع می‌کند
const PULL_RESISTANCE = 0.25; // آیکون ۰٫۲۵ مسافت انگشت را جلو می‌رود؛ یعنی باید ۲۰۰px بکشی (برای کمتر/بیشتر، عدد را بزرگ/کوچک کن)
const INDICATOR_HIDDEN_Y = -56; // جای آیکون بیرون از بالای صفحه
const INDICATOR_SHOWN_Y = 20; // جای آیکون وقتی کامل پایین آمده
const VIEWABILITY = { itemVisiblePercentThreshold: 80 };

// مسیر: /(session)/media?id=<media id>
export default function MediaScreen() {
    const { id } = useLocalSearchParams();
    const router = useRouter();
    const { width, height } = useWindowDimensions();
    const videoPlayerH = Math.round(Math.min((width * 9) / 16, height * 0.32));
    const { status, media, phrases, url, thumb, progress, refreshing, refresh, reload } = useMediaData(Number(id));
    const isVideo = media?.type === 'video';
    const mediaId = Array.isArray(id) ? id[0] : id;
    const mediaBarItems = React.useMemo(() => [
        { key: 'phrases', icon: 'chatbubbles-outline', label: 'عبارات', disabled: true },
        { key: 'dictation', icon: 'create-outline', label: 'دیکته', disabled: true },
        { key: 'review', icon: 'repeat-outline', label: 'مرور', disabled: true },
        {
            key: 'quiz', icon: 'extension-puzzle-outline', label: 'آزمون', filled: true,
            disabled: !mediaId || status !== 'ok',
            onPress: () => router.push({ pathname: '/(session)/media-quiz', params: { id: mediaId } }),
        },
    ], [mediaId, phrases, router, status]);
    const playerH = isVideo ? videoPlayerH : Math.round(videoPlayerH / 2);
    const settings = useSettings();
    const {
        mediaPhraseMode, mediaShowEn, mediaShowFa, mediaAutoScroll, mediaRepeatDelay, updateSettings,
    } = settings;

    const { recordPhraseView } = useProgress();
    const sourceId = media?.source_id;
    const onRepeat = useCallback((phrase) => {
        if (phrase && !phrase.isInstruction && sourceId != null) {
            recordPhraseView(phrase.id, sourceId);
        }
    }, [sourceId, recordPhraseView]);

    const session = usePhraseSession({
        type: media?.type,
        url,
        phrases: phrases ?? NO_PHRASES,
        mode: mediaPhraseMode ? 'phrase' : 'continuous',
        repeatDelay: mediaRepeatDelay,
        onRepeat,
    });
    const { activeIndex, playAt, togglePlayAt } = session;

    const [devPhraseStats, setDevPhraseStats] = useState({});
    useEffect(() => {
        if (!__DEV__ || media?.source_id == null) return undefined;
        let cancelled = false;
        const readViews = async () => {
            try {
                const raw = await AsyncStorage.getItem(`${PROGRESS_PREFIX}${media.source_id}`);
                const stats = raw ? JSON.parse(raw)?.phrase_stat ?? {} : {};
                if (!cancelled) setDevPhraseStats(stats);
            } catch {
                if (!cancelled) setDevPhraseStats({});
            }
        };
        readViews();
        // مشاهده‌ها در پس‌زمینه به‌صورت دسته‌ای ذخیره می‌شوند.
        const interval = session.playing ? setInterval(readViews, 6000) : null;
        return () => { cancelled = true; clearInterval(interval); };
    }, [media?.source_id, session.playing]);

    // ثبت مشاهده هنگام تغییر عبارت فعال؛ تکرار در onRepeat ثبت می‌شود.
    const lastViewed = useRef(null);
    useEffect(() => {
        const phrase = phrases?.[activeIndex];
        if (!session.playing || !phrase || phrase.isInstruction || lastViewed.current === phrase.id) return;
        lastViewed.current = phrase.id;
        recordPhraseView(phrase.id, media.source_id);
    }, [session.playing, activeIndex, phrases, media, recordPhraseView]);

    const [settingsOpen, setSettingsOpen] = useState(false);
    const [popupTop, setPopupTop] = useState(0);
    const [autoPaused, setAutoPaused] = useState(false); // کاربر دستی اسکرول کرده
    const [visibleIndices, setVisibleIndices] = useState([]);

    // ---------- اسکرول خودکار ----------
    const listRef = useRef(null);
    const visible = useRef(new Set());
    const currentVisible = visibleIndices.includes(activeIndex);
    const onViewable = useCallback(({ viewableItems }) => {
        const indices = viewableItems.map((v) => v.index);
        visible.current = new Set(indices);
        setVisibleIndices(indices);
    }, []);

    const scrollTo = useCallback((index) => {
        listRef.current?.scrollToIndex({ index, viewPosition: 0.5, animated: true });
    }, []);

    useEffect(() => {
        if (!mediaAutoScroll || autoPaused || status !== 'ok') return;
        // هر phrase فعال را به مرکز لیست نزدیک می‌کنیم، حتی اگر از قبل قابل مشاهده باشد.
        scrollTo(activeIndex);
    }, [activeIndex, mediaAutoScroll, autoPaused, status, scrollTo]);

    useEffect(() => {
        if (mediaAutoScroll) setAutoPaused(false);
    }, [mediaAutoScroll]);

    // ارتفاع ردیف‌ها متغیر است؛ اگر هنوز رندر نشده، اول نزدیک آن می‌رویم و دوباره تلاش می‌کنیم
    const onScrollToIndexFailed = useCallback(({ index, averageItemLength }) => {
        listRef.current?.scrollToOffset({ offset: index * averageItemLength, animated: false });
        setTimeout(() => scrollTo(index), 80);
    }, [scrollTo]);

    const resumeAuto = useCallback(() => setAutoPaused(false), []);
    const backToCurrent = useCallback(() => {
        setAutoPaused(false);
        scrollTo(activeIndex);
    }, [activeIndex, scrollTo]);

    // ---------- دستورها (هرکدام اسکرول خودکار را هم برمی‌گرداند) ----------
    const onPhrase = useCallback((i) => { resumeAuto(); playAt(i); }, [resumeAuto, playAt]);
    const onTogglePlay = () => { resumeAuto(); session.togglePlay(); };
    const onDoublePhrase = useCallback((i) => {
        resumeAuto();
        togglePlayAt(i);
    }, [resumeAuto, togglePlayAt]);
    const onNext = () => { resumeAuto(); session.next(); };
    const onPrev = () => { resumeAuto(); session.prev(); };
    const onToggleMode = () => updateSettings({ mediaPhraseMode: !mediaPhraseMode });

    // کشیدن از بالا: دانلود مجدد فایل و متن؛ اگر خطا بدهد نسخه قبلی می‌ماند
    const { stop } = session;
    const onRefresh = useCallback(async () => {
        stop(); // فایل قدیمی بعد از دانلود پاک می‌شود، پس پخش اول متوقف شود
        const ok = await refresh();
        if (!ok) Alert.alert('به‌روزرسانی نشد', 'اتصال به سرور برقرار نشد. اینترنت را بررسی کن.');
    }, [stop, refresh]);

    // ---------- کشیدن از بالا (کل صفحه: هدر، player، دکمه‌ها، لیست) ----------
    // یک PanResponder روی کل صفحه؛ تنها نشانه لودینگ، یک آیکون است که از بالای صفحه پایین می‌آید.
    const pullY = useRef(new Animated.Value(0)).current; // ۰ تا PULL_TRIGGER (ماندگار تا پایان دانلود)
    const onRefreshRef = useRef(onRefresh);
    const refreshingRef = useRef(refreshing);
    const blockedRef = useRef(false);
    const listWrapRef = useRef(null);
    const listTopRef = useRef(0); // بالای لیست در مختصات صفحه
    const listOffsetRef = useRef(0);
    onRefreshRef.current = onRefresh;
    refreshingRef.current = refreshing;
    blockedRef.current = settingsOpen;

    const pull = useRef(
        PanResponder.create({
            // Capture: از روی هر فرزندی (ویدیو، دکمه، ردیف لیست) کشیدنِ رو به پایین گرفته می‌شود؛ لمس ساده دست‌نخورده می‌ماند.
            // روی لیست فقط وقتی لیست بالای خودش است (وگرنه اسکرول عادی است)
            onMoveShouldSetPanResponderCapture: (_, g) => {
                if (refreshingRef.current || blockedRef.current) return false;
                if (!(g.dy > 8 && g.dy > Math.abs(g.dx) * 1.5)) return false;
                const inList = g.y0 >= listTopRef.current;
                return !inList || listOffsetRef.current <= 0;
            },
            onPanResponderMove: (_, g) => pullY.setValue(Math.min(PULL_TRIGGER * 1.6, Math.max(0, g.dy) * PULL_RESISTANCE)),
            onPanResponderRelease: (_, g) => {
                if (g.dy * PULL_RESISTANCE >= PULL_TRIGGER) {
                    Animated.spring(pullY, { toValue: PULL_TRIGGER, useNativeDriver: true }).start();
                    onRefreshRef.current();
                } else {
                    Animated.spring(pullY, { toValue: 0, useNativeDriver: true }).start();
                }
            },
            onPanResponderTerminate: () => Animated.spring(pullY, { toValue: 0, useNativeDriver: true }).start(),
        })
    ).current;

    // دانلود تمام شد (موفق یا ناموفق): آیکون به بالا برمی‌گردد
    useEffect(() => {
        if (!refreshing) Animated.spring(pullY, { toValue: 0, useNativeDriver: true }).start();
    }, [refreshing, pullY]);

    const renderItem = useCallback(
        ({ item, index }) => (
            <PhraseItem
                index={index}
                en={item.en}
                fa={item.fa}
                isInstruction={item.isInstruction}
                devStats={__DEV__ && !item.isInstruction ? {
                    views: devPhraseStats[item.id]?.views ?? 0,
                    q1: devPhraseStats[item.id]?.q1 ?? null,
                    q2: devPhraseStats[item.id]?.q2 ?? null,
                } : undefined}
                active={index === activeIndex}
                showEn={mediaShowEn}
                showFa={mediaShowFa}
                onPress={onPhrase}
                onDoublePress={onDoublePhrase}
            />
        ),
        [activeIndex, mediaShowEn, mediaShowFa, onPhrase, onDoublePhrase, devPhraseStats]
    );

    // ---------- حالت‌های بارگذاری / خطا ----------
    if (status !== 'ok') {
        return (
                <SafeAreaView style={styles.screen} edges={['top', 'bottom']}>
                <ScreenHeader title={media?.title ?? 'مدیا'} />
                <View style={styles.center}>
                    {status === 'loading'
                        ? (<ActivityIndicator size="large" />)
                        : status === 'downloading' ? (
                        <>
                            <Text style={styles.msg}>در حال دانلود مدیا (فقط بار اول)</Text>
                            <View style={styles.progressWrap}>
                                <ProgressBar value={progress} />
                            </View>
                            <Text style={styles.msg}>{`${Math.round(progress * 100)}٪`}</Text>
                        </>
                    ) : (
                        <>
                            <Text style={styles.msg}>
                                {status === 'missing'
                                    ? 'این مدیا در دسترس نیست'
                                    : 'برای دریافت این مدیا، بار اول باید به اینترنت وصل باشی'}
                            </Text>
                            {status !== 'missing' && <Button title="تلاش دوباره" onPress={reload} style={styles.btn} />}
                        </>
                    )}
                </View>
            </SafeAreaView>
        );
    }

    return (
        <SafeAreaView style={styles.screen} edges={['top']}>
            <View style={styles.flex} {...pull.panHandlers}>
                <ScreenHeader title={media.title} />

                <MediaPlayerView
                    isVideo={isVideo}
                    player={session.videoPlayer}
                    thumb={thumb}
                    height={playerH}
                    positionMs={session.positionMs}
                    durationMs={session.durationMs}
                    playing={session.playing}
                    repeatPause={session.repeatPause}
                    onSeek={session.seekTo}
                    onTogglePlay={onTogglePlay}
                />

                <View
                    onLayout={(e) => setPopupTop(e.nativeEvent.layout.y + e.nativeEvent.layout.height)}
                    style={styles.controls}
                >
                    <MediaControls
                        playing={session.playing}
                        phraseMode={mediaPhraseMode}
                        settingsOpen={settingsOpen}
                        // disabled={!session.ready || phrases.length === 0}
                        onTogglePlay={onTogglePlay}
                        onNext={onNext}
                        onPrev={onPrev}
                        onToggleMode={onToggleMode}
                        onOpenSettings={() => setSettingsOpen((o) => !o)}
                        // onLayout={(e) => setPopupTop(e.nativeEvent.layout.y)}
                    />
                </View>

                <View
                    ref={listWrapRef}
                    style={styles.flex}
                    onLayout={() => listWrapRef.current?.measureInWindow((x, y) => { listTopRef.current = y; })}
                >
                    <FlatList
                        ref={listRef}
                        style={styles.flex}
                        data={phrases}
                        extraData={activeIndex}
                        keyExtractor={keyExtractor}
                        renderItem={renderItem}
                        contentContainerStyle={styles.list}
                        ItemSeparatorComponent={Separator}
                        bounces={false} // تا bounce سیستم با کشیدن صفحه قاطی نشود
                        overScrollMode="never"
                        scrollEventThrottle={16}
                        onScroll={(e) => { listOffsetRef.current = e.nativeEvent.contentOffset.y; }}
                        onScrollBeginDrag={() => setAutoPaused(true)} // فقط لمس کاربر؛ اسکرول برنامه‌ای این را صدا نمی‌زند
                        onScrollToIndexFailed={onScrollToIndexFailed}
                        onViewableItemsChanged={onViewable}
                        viewabilityConfig={VIEWABILITY}
                        initialNumToRender={10}
                        windowSize={9}
                        ListEmptyComponent={<Text style={styles.msg}>برای این مدیا هنوز متنی ثبت نشده</Text>}
                    />

                    {mediaAutoScroll && autoPaused && !currentVisible && (
                        <Pressable
                            onPress={backToCurrent}
                            style={styles.backBtn}
                            accessibilityRole="button"
                            accessibilityLabel="بازگشت به جمله فعلی"
                        >
                            <Ionicons name="locate" size={22} color="#fff" />
                        </Pressable>
                    )}
                </View>

                <MediaSettingsPopup
                    visible={settingsOpen}
                    top={popupTop}
                    settings={settings}
                    onChange={updateSettings}
                    onClose={() => setSettingsOpen(false)}
                />

                <FloatingBar safeBottom items={mediaBarItems} />

                {/* تنها نشانه لودینگ صفحه: از بالای صفحه پایین می‌آید و تا پایان دانلود می‌ماند */}
                <Animated.View
                    pointerEvents="none"
                    style={[
                        styles.indicator,
                        {
                            opacity: pullY.interpolate({ inputRange: [0, 12, PULL_TRIGGER], outputRange: [0, 1, 1], extrapolate: 'clamp' }),
                            transform: [{
                                translateY: pullY.interpolate({
                                    inputRange: [0, PULL_TRIGGER],
                                    outputRange: [INDICATOR_HIDDEN_Y, INDICATOR_SHOWN_Y],
                                    extrapolate: 'clamp',
                                }),
                            }],
                        },
                    ]}
                >
                    <ActivityIndicator size="small" color={colors.primary} />
                </Animated.View>
            </View>
        </SafeAreaView>
    );
}

const Separator = () => <View style={styles.sep} />;

const styles = StyleSheet.create({
    screen: { flex: 1, backgroundColor: colors.bg },
    flex: { flex: 1 },
    center: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: 24, gap: 12 },
    msg: { fontSize: 15, color: colors.sub, textAlign: 'center', marginTop: 24 },
    btn: { alignSelf: 'stretch' },
    progressWrap: { alignSelf: 'stretch', paddingHorizontal: 24 },
    indicator: {
        position: 'absolute',
        top: 0,
        alignSelf: 'center',
        zIndex: 30,
        elevation: 12,
        flexDirection: 'row',
        alignItems: 'center',
        width: 44,
        height: 44,
        justifyContent: 'center',
        borderRadius: 22,
        backgroundColor: colors.card,
        shadowColor: '#000',
        shadowOpacity: 0.2,
        shadowRadius: 8,
        shadowOffset: { width: 0, height: 3 },
    },
    controls: {
        backgroundColor: 'transparent',
        paddingBottom: 0,
    },
    list: { paddingHorizontal: 16, paddingTop: 12, paddingBottom: 120

    },
    sep: { height: 8 },
    backBtn: {
        position: 'absolute',
        left: 20,
        bottom: 120,
        width: 44,
        height: 44,
        alignItems: 'center',
        justifyContent: 'center',
        borderRadius: 22,
        backgroundColor: colors.primary,
        elevation: 6,
        shadowColor: '#000',
        shadowOpacity: 0.2,
        shadowRadius: 8,
        shadowOffset: { width: 0, height: 3 },
    },
    backText: { color: '#fff', fontSize: 13, fontWeight: '700' },
});
