import React, { useCallback, useMemo, useState } from 'react';
import { Animated, Pressable, StyleSheet, View } from 'react-native';
import Text from '@/components/AppText';
import { useFocusEffect, useLocalSearchParams, useRouter } from 'expo-router';

import { useCatalog } from '@/context/CatalogContext';
import { useProgress } from '@/context/ProgressContext';
import { useSettings } from '@/context/SettingsContext';
import { colors } from '@/theme';
import useCollapsingHeader from '@/hooks/useCollapsingHeader';
import useSelection from '@/hooks/useSelection';
import useSourceWords from '@/hooks/useSourceWords';
import CollapsingHeader from '@/components/CollapsingHeader';
import ScreenHeader from '@/components/ScreenHeader';
import SelectionBar from '@/components/SelectionBar';
import FloatingBar, { useFloatingBarSpace } from '@/components/FloatingBar';
import DeckSizeMenu from '@/components/DeckSizeMenu';
import useSourceMedia from '@/hooks/useSourceMedia';
import MediaRow from '@/components/media/MediaRow';
import WordRow from '@/components/WordRow';
import Notification from '@/components/Notification';
import ConfirmDialog from '@/components/ConfirmDialog';

const TABS = [
    { key: 'words', label: 'واژه‌ها' },
    { key: 'videos', label: 'مدیا' },
];
const keyExtractor = (r) => String(r.id);

export default function SourceScreen() {
    const router = useRouter();
    const { id } = useLocalSearchParams();
    const sourceId = Number(id);
    const { getSource, getWordsOfSource } = useCatalog();
    const source = getSource(sourceId);
    const words = useMemo(() => getWordsOfSource(sourceId), [getWordsOfSource, sourceId]);

    const { progress, markMastered } = useProgress();
    const { deckSize, setDeckSize, level } = useSettings();
    const [tab, setTab] = useState(0);
    const [menuOpen, setMenuOpen] = useState(false);
    const [successMessage, setSuccessMessage] = useState('');
    const [confirmKnown, setConfirmKnown] = useState(false);

    const header = useCollapsingHeader(TABS.length);
    const sel = useSelection();
    const { items, byId, dueCount, learnableCount } = useSourceWords(words, progress, level);

    const { clear: clearSelection, toggle, selectAll } = sel;

    const media = useSourceMedia(sourceId, tab === 1);
    const onOpenMedia = useCallback((mid) => router.push(`/(session)/media?id=${mid}`), [router]);
    const renderMediaItem = useCallback(
        ({ item }) => (
            <MediaRow id={item.id} type={item.type} title={item.title} description={item.description} onPress={onOpenMedia} />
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
                fa={item.fa}
                box={item.box}
                status={item.status}
                dimmed={item.dimmed}
                selected={selected.has(item.id)}
                selecting={selecting}
                onToggle={toggle}
            />
        ),
        [selected, selecting, toggle]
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

    const isWordsTab = tab === 0;

    return (
        <View style={styles.screen}>
            <Animated.FlatList
                style={styles.flex}
                data={isWordsTab ? items : media.items}
                extraData={isWordsTab ? selected : media.items}
                keyExtractor={keyExtractor}
                renderItem={isWordsTab ? renderItem : renderMediaItem}
                initialNumToRender={12}
                maxToRenderPerBatch={8}
                windowSize={7}
                onScroll={header.onScroll}
                scrollEventThrottle={16}
                scrollIndicatorInsets={{ top: header.scrollIndicatorTop }}
                contentContainerStyle={[
                    styles.list,
                    { paddingTop: header.listTop, minHeight: header.listMinHeight },
                ]}
                ListEmptyComponent={
                    <Text style={styles.empty} onPress={!isWordsTab && media.status === 'error' ? media.reload : undefined}>
                        {isWordsTab
                            ? 'کلمه‌ای برای این منبع پیدا نشد'
                            : media.status === 'error'
                                ? 'مدیا بارگذاری نشد. برای تلاش دوباره لمس کن'
                                : media.status === 'ok'
                                    ? 'برای این منبع هنوز مدیایی ثبت نشده'
                                    : 'در حال بارگذاری...'}
                    </Text>
                }
            />

            <CollapsingHeader
                header={header}
                title={source.title}
                imageUrl={source.image_url}
                tabs={TABS}
                tab={tab}
                onSelectTab={onSelectTab}
                onBack={onBack}
            />

            {isWordsTab && selecting && !menuOpen && (
                <SelectionBar
                    count={sel.count}
                    bottom={barSpace + 52}
                    onSelectAll={() => selectAll(items.map((r) => r.id))}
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

            <Notification
                message={successMessage}
                status="success"
                onHide={() => setSuccessMessage('')}
            />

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
    list: { paddingHorizontal: 8, paddingVertical: 8, gap: 2 },
});
