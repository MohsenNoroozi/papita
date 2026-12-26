import React, { useCallback, useMemo, useState } from 'react';
import { ActivityIndicator, Alert, Animated, Pressable, RefreshControl, StyleSheet, View } from 'react-native';
import { Image } from 'expo-image';
import { resolveAvatarUrl } from '@/lib/avatar';
import { useFocusEffect, useLocalSearchParams, useRouter } from 'expo-router';
import Text from '@/components/AppText';
import Button from '@/components/Button';
import FloatingBar, { useFloatingBarSpace } from '@/components/FloatingBar';
import ProgressBar from '@/components/ProgressBar';
import Notification from '@/components/Notification';
import ConfirmDialog from '@/components/ConfirmDialog';
import useCollapsingHeader from '@/hooks/useCollapsingHeader';
import useSelection from '@/hooks/useSelection';
import useSourceWords from '@/hooks/useSourceWords';
import ScreenHeader from '@/components/ScreenHeader';
import SelectionBar from '@/components/SelectionBar';
import DeckSizeMenu from '@/components/DeckSizeMenu';
import SourceFilterSheet, { STATUS_OPTIONS, LEVEL_OPTIONS } from '@/components/SourceFilterSheet';
import { useCatalog } from '@/context/CatalogContext';
import { useProgress } from '@/context/ProgressContext';
import { useSettings } from '@/context/SettingsContext';
import CollapsingHeader from '@/components/CollapsingHeader';
import MediaRow from '@/components/media/MediaRow';
import WordRow from '@/components/WordRow';
import { wordWeightedScore } from '@/lib/score';
import SourceScoreBadge from '@/components/SourceScoreBadge';
import { matchesSelectedLevel } from '@/lib/sourceWordLevel';
import { colors } from '@/theme';
import { Ionicons } from '@expo/vector-icons';

const DEFAULT_STATUSES = ['new', 'due', 'later'];
const statusKeyOf = (s) => s.kind === 'new' ? 'new' : s.kind === 'due' || s.kind === 'overdue' ? 'due' : s.kind === 'later' ? 'later' : 'mastered';
const toggleIn = (set, key) => {
    const next = new Set(set);
    if (next.has(key)) next.delete(key);
    else next.add(key);
    return next;
};
const keyExtractor = (r) => String(r.id);

export default function SourceScreen() {
    const router = useRouter();
    const { id } = useLocalSearchParams();
    const sourceId = Number(id);
    const { getSource, getWordsOfSource, getMediaOfSource, downloadSource } = useCatalog();
    const source = getSource(sourceId);
    const words = useMemo(() => getWordsOfSource(sourceId), [getWordsOfSource, sourceId]);

    const { progress, ready, getWordStat, wordScoreVersion, personalLevels, setPersonalLevel, markMastered } = useProgress();
    const wordScores = useMemo(() => {
        if (!ready) return new Map();
        return new Map(words.map(({ id: wordId }) => [wordId, wordWeightedScore(getWordStat(wordId))]));
        // wordScoreVersion changes when the local word scores change.
    }, [words, ready, getWordStat, wordScoreVersion]);
    const { deckSize, setDeckSize, level } = useSettings();
    const [tab, setTab] = useState(0);
    const [menuOpen, setMenuOpen] = useState(false);
    const [successMessage, setSuccessMessage] = useState('');
    const [confirmKnown, setConfirmKnown] = useState(false);

    const header = useCollapsingHeader(2);
    const sel = useSelection();
    const { items: sourceItems, byId, dueCount, learnableCount } = useSourceWords(words, progress, level, personalLevels);
    const items = useMemo(() => [...sourceItems].sort((a, b) => Number(a.id) - Number(b.id)), [sourceItems]);

    // سطح فعلی کاربر و تمام سطح‌های بالاتر به طور پیش‌فرض انتخاب هستند.
    const [filterOpen, setFilterOpen] = useState(false);
    const [query, setQuery] = useState('');
    const [statusFilter, setStatusFilter] = useState(() => new Set(DEFAULT_STATUSES));
    const [levelFilterOverride, setLevelFilterOverride] = useState(null);
    const levelFilter = useMemo(
        () => levelFilterOverride ?? new Set(LEVEL_OPTIONS.map(({ key }) => key).filter((key) => level == null || key >= level)),
        [levelFilterOverride, level]
    );

    const filteredItems = useMemo(() => {
        const q = query.trim().toLowerCase();
        return items.filter((r) => {
            if (statusFilter.size && !statusFilter.has(statusKeyOf(r.status))) return false;
            if (!matchesSelectedLevel(r.level, levelFilter)) return false;
            if (q && !r.en.toLowerCase().includes(q) && !r.fa.includes(q)) return false;
            return true;
        });
    }, [items, query, statusFilter, levelFilter]);
    const onSwipeRight = useCallback((wordId) => {
        setPersonalLevel(wordId, Math.max(0, level - 1), sourceId);
    }, [setPersonalLevel, level, sourceId]);
    const onSwipeLeft = useCallback((wordId) => {
        setPersonalLevel(wordId, level, sourceId);
    }, [setPersonalLevel, level, sourceId]);

    // توضیح فیلترهای فعال برای حالت «کلمه‌ای پیدا نشد»
    const filterSummary = useMemo(() => {
        const labelsOf = (options, selected) =>
            options.filter((o) => selected.has(o.key)).map((o) => o.label).join('، ');
        const lines = [];
        const statuses = labelsOf(STATUS_OPTIONS, statusFilter);
        const levels = labelsOf(LEVEL_OPTIONS, levelFilter);
        if (statuses) lines.push(`وضعیت کلمه: ${statuses}`);
        if (levels) lines.push(`سطح کلمه: ${levels}`);
        if (query.trim()) lines.push(`جستجو: ${query.trim()}`);
        return lines.join('\n');
    }, [statusFilter, levelFilter, query]);

    const onToggleStatus = useCallback((k) => setStatusFilter((s) => toggleIn(s, k)), []);
    const onToggleLevel = useCallback((k) => setLevelFilterOverride((s) => toggleIn(s ?? new Set(LEVEL_OPTIONS.map(({ key }) => key).filter((key) => level == null || key >= level)), k)), [level]);
    const onOpenFilter = useCallback(() => {
        setMenuOpen(false);
        setFilterOpen(true);
    }, []);
    const onCloseFilter = useCallback(() => setFilterOpen(false), []);

    const { clear: clearSelection, toggle, selectAll } = sel;

    // مدیاها از نسخه محلی منبع می‌آیند (آفلاین)
    const mediaItems = useMemo(() => getMediaOfSource(sourceId), [getMediaOfSource, sourceId]);
    const tabs = useMemo(() => [
        { key: 'videos', label: 'مدیا', count: mediaItems.length },
        { key: 'words', label: 'واژه‌ها', count: filteredItems.length },
    ], [filteredItems.length, mediaItems.length]);

    // دریافت اطلاعات منبع (فقط وقتی هنوز دریافت نشده)
    const [dl, setDl] = useState({ busy: false, progress: 0 });
    // force=false: دریافت اولیه. force=true (کشیدن به پایین): همه‌چیز دوباره دریافت می‌شود،
    // حتی فایل‌های مدیایی که قبلاً روی گوشی بوده‌اند، بدون توجه به updated_at
    const runDownload = async (force) => {
        if (dl.busy) return;
        setDl({ busy: true, progress: 0 });
        try {
            const res = await downloadSource(sourceId, (p) => setDl({ busy: true, progress: p }), { force });
            if (!res.ok) Alert.alert('محتوایی وجود ندارد', 'برای این منبع هنوز واژه یا مدیایی ثبت نشده است.');
        } catch (e) {
            console.warn('source download failed:', e);
            Alert.alert(
                force ? 'به‌روزرسانی نشد' : 'دریافت نشد',
                'اتصال به سرور برقرار نشد یا دریافت کامل نشد. اینترنت را بررسی کن و دوباره تلاش کن.'
            );
        } finally {
            setDl({ busy: false, progress: 0 });
        }
    };
    const onDownload = () => runDownload(false);
    const onRefresh = () => runDownload(true);
    const onOpenMedia = useCallback((mid) => router.push(`/(session)/media?id=${mid}`), [router]);
    const renderMediaItem = useCallback(
        ({ item }) => (
            <MediaRow id={item.id} type={item.type} title={item.title} description={item.description} thumb={item.thumb} thumbnailUrl={item.thumbnail_url} onPress={onOpenMedia} style={styles.mediaCard} />
        ),
        [onOpenMedia]
    );

    // با ترک صفحه، منو بسته و انتخاب‌ها پاک شود
    useFocusEffect(
        useCallback(
            () => () => {
                setMenuOpen(false);
                clearSelection();
            },
            [clearSelection]
        )
    );

    // هر واژه انتخاب‌شده می‌تواند وارد یادگیری یا مرور شود.
    const picked = useMemo(() => {
        const learn = [];
        for (const wid of sel.selected) {
            const row = byId.get(wid);
            if (!row) continue;
            learn.push(wid);
        }
        return { learn };
    }, [sel.selected, byId]);

    const { active: selecting, selected } = sel;

    const renderItem = useCallback(
        ({ item }) => (
            <WordRow
                id={item.id}
                en={item.en}
                score={wordScores.get(item.id)}
                fa={item.fa}
                box={item.box}
                status={item.status}
                onSwipeRight={ready ? onSwipeRight : undefined}
                onSwipeLeft={ready ? onSwipeLeft : undefined}
                selected={selected.has(item.id)}
                selecting={selecting}
                onToggle={toggle}
            />
        ),
        [selected, selecting, toggle, ready, onSwipeRight, onSwipeLeft, wordScores]
    );

    const onSelectTab = useCallback(
        (i) => {
            setTab(i);
            setMenuOpen(false);
            header.animateToTab(i);
        },
        [header]
    );
    const onBack = useCallback(() => router.back(), [router]);
    const onToggleMenu = useCallback(() => setMenuOpen((o) => !o), []);
    const onCloseMenu = useCallback(() => setMenuOpen(false), []);
    const onChangeDeckSize = useCallback(
        (n) => {
            setDeckSize(n);
            setMenuOpen(false);
        },
        [setDeckSize]
    );
    const barSpace = useFloatingBarSpace(false);
    const scoreBadge = useMemo(() => <SourceScoreBadge sourceId={sourceId} />, [sourceId]);

    if (!source) {
        return (
            <View style={[styles.screen, { paddingTop: header.insets.top }]}>
                <ScreenHeader title="منبع" />
                <View style={styles.center}>
                    <Text style={styles.empty}>این منبع پیدا نشد</Text>
                </View>
            </View>
        );
    }

    // ---------- منبع هنوز دریافت نشده: نه واژه‌ای دارد نه مدیایی ----------
    if (words.length === 0 && mediaItems.length === 0) {
        return (
            <View style={[styles.screen, { paddingTop: header.insets.top }]}>
                <ScreenHeader title={source.title} />
                <View style={[styles.downloadWrap]}>
                    <View style={styles.cover}>
                        {source.imageUrl ? (
                            <Image
                                source={{ uri: resolveAvatarUrl(source.imageUrl) }}
                                contentFit="cover"
                                style={StyleSheet.absoluteFill}
                            />
                        ) : (
                            <Ionicons name="library" size={56} color={colors.primary} />
                        )}
                    </View>
                    <Text style={styles.sourceTitle}>{source.title}</Text>
                    {dl.busy ? (
                        <View style={styles.progressWrap}>
                            <ProgressBar value={dl.progress} />
                            <Text style={styles.downloadHint}>{`${Math.round(dl.progress * 100)}٪`}</Text>
                        </View>
                    ) : null}
                    <Button
                        title={dl.busy ? 'در حال دریافت...' : 'دریافت اطلاعات'}
                        disabled={dl.busy}
                        onPress={onDownload}
                        style={styles.downloadBtn}
                        icon={<Ionicons name="cloud-download-outline" size={24}/>}
                    />
                </View>
            </View>
        );
    }

    // ---------- دکمه‌ها ----------
    const learnCount = selecting ? Math.min(25, sel.count) : Math.min(deckSize, learnableCount);
    const reviewCount = selecting ? sel.count : dueCount;

    const onLearn = () => {
        setMenuOpen(false);
        const extra = selecting ? `&ids=${picked.learn.slice(0, 25).join(',')}` : '';
        router.push(`/(session)/learn?id=${source.id}${extra}`);
    };
    const onReview = () => {
        setMenuOpen(false);
        const extra = selecting ? `&ids=${[...sel.selected].join(',')}` : '';
        router.push(`/(review)/review?id=${source.id}${extra}`);
    };

    const onMarkKnown = () => {
        if (sel.count > 0) setConfirmKnown(true);
    };

    const onConfirmKnown = () => {
        const ids = [...sel.selected];
        setConfirmKnown(false);
        if (ids.length === 0) return;
        markMastered(ids);
        clearSelection();
        setSuccessMessage(`${ids.length} کلمه به فهرست واژه‌های یادگرفته‌شده منتقل شد`);
    };

    const isWordsTab = tab === 1;

    return (
        <View style={styles.screen}>
            <Animated.FlatList
                key={isWordsTab ? 'words-list' : 'media-list'}
                style={styles.flex}
                data={isWordsTab ? filteredItems : mediaItems}
                extraData={isWordsTab ? selected : mediaItems}
                keyExtractor={keyExtractor}
                renderItem={isWordsTab ? renderItem : renderMediaItem}
                numColumns={1}
                initialNumToRender={12}
                maxToRenderPerBatch={8}
                windowSize={7}
                onScroll={header.onScroll}
                scrollEventThrottle={16}
                refreshControl={
                    <RefreshControl
                        refreshing={dl.busy}
                        onRefresh={onRefresh}
                        progressViewOffset={header.headerBottom}
                        tintColor="transparent"
                        colors={['transparent']}
                        progressBackgroundColor="transparent"
                    />
                }
                scrollIndicatorInsets={{ top: header.scrollIndicatorTop }}
                contentContainerStyle={[
                    styles.list,
                    {
                        paddingTop: header.listTop,
                        paddingBottom: selecting ? 170 : 120,
                        minHeight: header.listMinHeight
                    },
                ]}
                ListEmptyComponent={
                    isWordsTab ? (
                        <View style={styles.emptyWrap}>
                            <Text style={styles.empty}>
                                {words.length > 0 ? 'کلمه‌ای با این فیلترها پیدا نشد!' : 'کلمه‌ای برای این منبع پیدا نشد!'}
                            </Text>
                            {words.length > 0 && !!filterSummary && (
                                <Text style={styles.emptyFilters}>{filterSummary}</Text>
                            )}
                        </View>
                    ) : (
                        <Text style={styles.empty}>برای این منبع هنوز مدیایی ثبت نشده</Text>
                    )
                }
            />

            <CollapsingHeader
                header={header}
                title={source.title}
                titleAccessory={scoreBadge}
                imageUrl={source.imageUrl}
                tabs={tabs}
                tab={tab}
                onSelectTab={onSelectTab}
                onBack={onBack}
            />

            {isWordsTab && selecting && !menuOpen && (
                <SelectionBar
                    count={sel.count}
                    bottom={barSpace + 52}
                    onSelectAll={() => selectAll(filteredItems.map((r) => r.id))}
                    onClear={clearSelection}
                />
            )}

            {isWordsTab && menuOpen && <Pressable style={StyleSheet.absoluteFill} onPress={onCloseMenu} />}

            {isWordsTab && (
                <FloatingBar
                    safeBottom={true}
                    style={{}}
                    items={[
                        {
                            key: 'settings',
                            icon: 'menu',
                            label: 'تنظیمات',
                            onPress: onOpenFilter,
                        },
                        {
                            key: 'learn',
                            icon: 'sparkles',
                            label: !selecting && learnCount > 0 ? `یادگیری (${learnCount})` : 'یادگیری',
                            disabled: learnCount === 0,
                            onPress: onLearn,
                            onLongPress: onToggleMenu, // نگه‌داشتن = انتخاب تعداد کلمات دسته
                        },
                        {
                            key: 'review',
                            icon: 'repeat',
                            label: !selecting && reviewCount > 0 ? `مرور (${reviewCount})` : 'مرور',
                            disabled: reviewCount === 0,
                            onPress: onReview,
                        },
                        {
                            key: 'known',
                            icon: 'checkmark-circle',
                            label: 'بلدم',
                            disabled: !selecting,
                            muted: !selecting,
                            onPress: onMarkKnown,
                        },
                    ]}
                />
            )}

            {isWordsTab && menuOpen && (
                <DeckSizeMenu style={{ bottom: barSpace + 6 }} value={deckSize} onSelect={onChangeDeckSize} />
            )}

            {/* نشانه لودینگ: زیر هدر دیده می‌شود (RefreshControl خودش زیر تصویر هدر پنهان می‌شود) */}
            {dl.busy && (
                <View pointerEvents="none" style={[styles.refreshPill, { top: header.headerBottom + 8 }]}>
                    <ActivityIndicator size="small" color={colors.primary} />
                    <Text style={styles.refreshText}>{`${Math.round(dl.progress * 100)}٪`}</Text>
                </View>
            )}

            <Notification
                message={successMessage}
                status="success"
                onHide={() => setSuccessMessage('')}
            />

            {isWordsTab && (
                <SourceFilterSheet
                    visible={filterOpen}
                    onClose={onCloseFilter}
                    query={query}
                    onQueryChange={setQuery}
                    statuses={statusFilter}
                    onToggleStatus={onToggleStatus}
                    levels={levelFilter}
                    onToggleLevel={onToggleLevel}
                    resultCount={filteredItems.length}
                />
            )}

            <ConfirmDialog
                visible={confirmKnown}
                title={`انتقال ${sel.count} کلمه به جعبه 5`}
                message="آیا مطمئنی نیاز به یادگیری این کلمات نداری؟"
                confirmText="بله"
                cancelText="خیر"
                onConfirm={onConfirmKnown}
                onCancel={() => setConfirmKnown(false)}
            />
        </View>
    );
}

const styles = StyleSheet.create({
    screen: { flex: 1, backgroundColor: colors.bg },
    flex: { flex: 1 },
    center: { flex: 1, alignItems: 'center', justifyContent: 'center' },
    empty: { fontSize: 16, color: colors.sub, textAlign: 'center', marginTop: 24 },
    emptyWrap: { marginTop: 24, gap: 6, alignItems: 'center' },
    emptyFilters: { fontSize: 14, lineHeight: 28, color: colors.sub, textAlign: 'center' },
    list: { paddingHorizontal: 12, paddingBottom: 170, gap: 8 },
    mediaWrapper: {flex: 1, flexDirection: 'row', paddingHorizontal: 20},
    mediaCard: { width: '100%' },
    downloadWrap: { alignItems: 'center', justifyContent: 'center', paddingHorizontal: 24, paddingTop: 64, paddingBottom: 48, gap: 12 },
    downloadHint: { fontSize: 15, color: colors.sub, textAlign: 'center' },
    progressWrap: { alignSelf: 'stretch', paddingHorizontal: 24, gap: 8 },
    downloadBtn: { alignSelf: 'stretch', marginTop: 12 },
    cover: {
        width: 160,
        height: 160,
        borderRadius: 24,
        overflow: 'hidden',
        backgroundColor: colors.primarySoft,
        alignItems: 'center',
        justifyContent: 'center',
    },
    sourceTitle: { fontSize: 20, fontWeight: '800', color: colors.text, textAlign: 'center', writingDirection: 'ltr', marginBottom: 32 },
    refreshPill: {
        position: 'absolute',
        alignSelf: 'center',
        zIndex: 30,
        elevation: 12,
        flexDirection: 'row',
        alignItems: 'center',
        gap: 8,
        paddingHorizontal: 14,
        height: 40,
        borderRadius: 20,
        backgroundColor: colors.card,
        shadowColor: '#000',
        shadowOpacity: 0.2,
        shadowRadius: 8,
        shadowOffset: { width: 0, height: 3 },
    },
    refreshText: { fontSize: 12, fontWeight: '700', color: colors.text },
});