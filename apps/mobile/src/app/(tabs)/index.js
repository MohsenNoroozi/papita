import React, {useCallback, useMemo} from 'react';
import { View, StyleSheet, ScrollView, RefreshControl, ActivityIndicator, Pressable, Image, StatusBar, Dimensions, Alert } from 'react-native';
import Text from '@/components/AppText';
import {useSafeAreaInsets} from 'react-native-safe-area-context';
import {useFocusEffect, useRouter} from 'expo-router';
import {Ionicons} from '@expo/vector-icons';

import {useProfile} from "@/context/ProfileContext";
import {useCatalog} from '@/context/CatalogContext';
import {useProgress} from '@/context/ProgressContext';
import {useSettings} from '@/context/SettingsContext';
import {useRefresh} from '@/context/RefreshContext';
import {getDueWords, countBoxes} from '@/leitner';
import CollectionRow from '@/components/CollectionRow';
import {isRelevant} from '@/leitner';
import {colors} from '@/theme';
import Button from '@/components/Button';
import {inspectStorage, wipeLocal} from '@/storage';
import {clearMediaCache} from '@/lib/mediaStore';
import Avatar from "@/components/Avatar";
import {useBarInset} from "@/context/BarInsetContext";


// عکس پس‌زمینه (Unsplash، گرادیان آبی تیره به بنفش، رایگان)
// برای پایداری بیشتر می‌توانید آن را دانلود و در assets بگذارید و با require() جایگزین کنید
const HERO_IMAGE = {
    uri: 'https://unsplash.com/photos/hQo6Uyo4nBg/download?force=true&w=1080',
};
const HERO_FALLBACK = '#3b2f8f'; // اگر عکس لود نشد، این رنگ دیده می‌شود
const OVERLAP = 104; // مقداری از کارت‌ها که روی بک‌گراند می‌افتد
const {height} = Dimensions.get('window');
const HERO_HEIGHT = Math.max(300, height * 0.4);

export default function Home() {
    const router = useRouter();
    const insets = useSafeAreaInsets();
    const {words, sources, collections, getWordsOfSource, isDownloaded} = useCatalog();
    const {refreshing, refreshAll} = useRefresh();
    const {level} = useSettings();
    const {profile} = useProfile();
    const {ready, progress, reset, shiftDays, syncNow} = useProgress();
    const printStorage = () => inspectStorage();
    const confirmAction = (title, message, action) => Alert.alert(title, message, [
        {text: 'انصراف', style: 'cancel'},
        {text: 'ادامه', style: 'destructive', onPress: action},
    ]);
    const clearTestData = () => confirmAction(
        'پاک کردن همه داده‌های محلی؟',
        'پیشرفت، منابع و collectionهای دریافت‌شده، تنظیمات، کش مدیا و فایل‌های دانلودشده پاک می‌شوند.',
        async () => {
            await wipeLocal();
            await clearMediaCache();
            Alert.alert('پاک‌سازی انجام شد', 'برای بارگذاری دوباره داده‌های محلی، برنامه را یک‌بار ببند و باز کن.');
        }
    );
    const barInset = useBarInset();

    // متن نوار وضعیت روی عکس تیره باید روشن باشد
    useFocusEffect(
        useCallback(() => {
            StatusBar.setBarStyle('light-content', true);
            return () => StatusBar.setBarStyle('dark-content', true);
        }, [])
    );

    const stats = useMemo(() => {
        const boxes = countBoxes(words, progress, level);
        return {
            due: getDueWords(words, progress).length, // مرور: بدون فیلتر سطح
            fresh: boxes.fresh,
            boxes,
        };
    }, [words, progress, level]);

    const collectionRows = useMemo(() => {
        const allRows = sources.map((source) => {
            const sourceWords = getWordsOfSource(source.id);
            const relevant = sourceWords.filter((word) => isRelevant(word, progress, level));
            return {source, downloaded: isDownloaded(source.id), dimmed: sourceWords.length > 0 && relevant.length === 0};
        });
        const known = new Set(collections.map((collection) => collection.id));
        const grouped = collections.map((collection) => ({
            key: `c${collection.id}`,
            title: collection.title,
            rows: allRows.filter((row) => row.source.collectionId === collection.id),
        }));
        const orphans = allRows.filter((row) => !known.has(row.source.collectionId));
        if (orphans.length) grouped.push({key: 'other', title: 'سایر', rows: orphans});
        return grouped.filter((section) => section.rows.length).slice(0, 3);
    }, [sources, collections, getWordsOfSource, isDownloaded, progress, level]);
    const openSource = useCallback((id) => router.push(`/source/${id}`), [router]);

    if (!ready) {
        return (
            <View style={styles.center}>
                <ActivityIndicator size="large"/>
            </View>
        );
    }

    return (
        <View style={styles.screen}>
            <ScrollView
                showsVerticalScrollIndicator={false}
                refreshControl={<RefreshControl refreshing={refreshing} onRefresh={refreshAll}/>}
                contentContainerStyle={[styles.content, {paddingBottom: 8 + barInset}]}
            >
                <View style={styles.heroWrap}>
                    <View style={[styles.hero]}>
                        <Image
                            source={HERO_IMAGE}
                            resizeMode="cover"
                            style={StyleSheet.absoluteFill}
                        />
                        <View style={styles.tint} pointerEvents="none"/>
                        {/* دایره‌های تزئینی */}
                        <View style={[styles.bubble, styles.bubbleA]} pointerEvents="none"/>
                        <View style={[styles.bubble, styles.bubbleB]} pointerEvents="none"/>
                        <View style={[styles.bubble, styles.bubbleC]} pointerEvents="none"/>

                        <View style={[styles.header, {paddingTop: insets.top + 8}]}>
                            <Pressable onPress={() => router.push('/profile')} hitSlop={8}>
                                <Avatar uri={profile?.avatar_url} size={40} style={styles.ring}/>
                            </Pressable>
                        </View>
                    </View>
                </View>

                {/* ---------- دو کارت کنار هم: نیمی روی عکس، نیمی پایین آن ---------- */}
                <View style={styles.cardsRow}>
                    <View style={styles.card}>
                        <View style={styles.cardHead}>
                            <View style={styles.badge}>
                                <Ionicons name="repeat" size={20} color={colors.primary}/>
                            </View>
                            <View style={styles.headText}>
                                <Text style={styles.cardLabel}>مرور</Text>
                                <Text style={styles.big}>{stats.due}</Text>
                            </View>
                        </View>
                        <Text style={styles.cardSub} numberOfLines={2}>
                            {stats.due > 0 ? 'کلمه آماده مرور' : 'امروز مرور نداری'}
                        </Text>
                        <Button
                            title="شروع"
                            disabled={stats.due === 0}
                            onPress={() => router.push('/(review)/review')}
                            style={styles.cardBtn}
                        />
                    </View>

                    <View style={styles.card}>
                        <View style={styles.cardHead}>
                            <View style={styles.badge}>
                                <Ionicons name="sparkles" size={20} color={colors.primary}/>
                            </View>
                            <View style={styles.headText}>
                                <Text style={styles.cardLabel}>یادگیری</Text>
                                <Text style={styles.big}>{stats.fresh}</Text>
                            </View>
                        </View>
                        <Text style={styles.cardSub} numberOfLines={2}>
                            {stats.fresh > 0 ? 'کلمه جدید منتظر توست' : words.length === 0 ? 'ابتدا یک منبع دریافت کن' : 'همه را یاد گرفتی 🎉'}
                        </Text>
                        <Button
                            title="شروع"
                            disabled={stats.fresh === 0}
                            onPress={() => router.push('/(session)/learn')}
                            style={styles.cardBtn}
                        />
                    </View>
                </View>

                {/* ---------- پایین: آمار ---------- */}
                <View style={styles.body}>
                    {collectionRows.map((section) => <CollectionRow key={section.key} title={section.title} rows={section.rows} onOpenSource={openSource} />)}

                    {collectionRows.length === 0 && (
                        <View style={styles.emptyBox}>
                            <Ionicons name="cloud-download-outline" size={40} color={colors.sub}/>
                            <Text style={styles.emptyText}>هنوز هیچ منبعی دریافت نکرده‌ای. از بخش منابع یک منبع را دریافت کن.</Text>
                        </View>
                    )}

                    <Button
                        title="منابع"
                        onPress={() => router.push('/(session)/source')}
                        style={styles.cardBtn}
                    />

                    {__DEV__ && (
                        <View style={styles.dev}>
                            <View style={styles.devHeading}>
                                <View style={styles.devIcon}><Ionicons name="construct-outline" size={19} color={colors.primary}/></View>
                                <View style={styles.devHeadingText}>
                                    <Text style={styles.devTitle}>ابزار توسعه</Text>
                                    <Text style={styles.devSubtitle}>میان‌برهای بررسی و مدیریت داده‌های محلی</Text>
                                </View>
                            </View>
                            <View style={styles.devButtons}>
                                <Button title="یک روز جلو ببر" variant="outline" icon={<Ionicons name="play-forward-outline" size={17}/>} onPress={() => shiftDays(1)} style={styles.devButton}/>
                                <Button title="پاک کردن پیشرفت" variant="outline" icon={<Ionicons name="refresh-outline" size={17}/>} onPress={() => confirmAction('پاک کردن پیشرفت؟', 'همهٔ پیشرفت‌ها پاک و تغییرات حذف به سرور همگام می‌شود.', reset)} style={styles.devButton}/>
                                <Button title="همگام‌سازی" variant="outline" icon={<Ionicons name="sync-outline" size={17}/>} onPress={async () => { const ok = await syncNow(); Alert.alert(ok ? 'همگام‌سازی انجام شد' : 'همگام‌سازی ناموفق بود', ok ? 'داده‌ها با سرور همگام شدند.' : 'اتصال را بررسی کن و دوباره تلاش کن.'); }} style={styles.devButton}/>
                                <Button title="مشاهدهٔ داده‌ها" variant="outline" icon={<Ionicons name="server-outline" size={17}/>} onPress={printStorage} style={styles.devButton}/>
                                <Button title="پاک کردن همهٔ داده‌ها" variant="danger" icon={<Ionicons name="trash-outline" size={17}/>} onPress={clearTestData} style={[styles.devButton, styles.devWide]}/>
                            </View>
                        </View>
                    )}
                </View>
            </ScrollView>
        </View>
    );
}

const styles = StyleSheet.create({
    screen: {flex: 1, backgroundColor: colors.bg},
    center: {flex: 1, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.bg},
    content: {paddingBottom: 28},

    // --- hero ---
    heroWrap: {
        height: HERO_HEIGHT,
        backgroundColor: HERO_FALLBACK,
        borderBottomLeftRadius: 36,
        borderBottomRightRadius: 36,
        overflow: 'hidden',
    },
    ring: {borderWidth: 2, borderColor: 'rgba(255,255,255,0.8)'},
    hero: {flex: 1, position: 'relative', overflow: 'hidden', paddingHorizontal: 24, paddingBottom: OVERLAP + 16},
    tint: {...StyleSheet.absoluteFillObject, backgroundColor: 'rgba(24, 14, 70, 0.30)'},
    bubble: {position: 'absolute', backgroundColor: 'rgba(255,255,255,0.10)'},
    bubbleA: {width: 180, height: 180, borderRadius: 90, top: -50, left: -60},
    bubbleB: {width: 90, height: 90, borderRadius: 45, top: 90, right: -30},
    bubbleC: {width: 56, height: 56, borderRadius: 28, bottom: OVERLAP + 40, left: 40},
    hello: {fontSize: 16, color: 'rgba(255,255,255,0.9)', fontWeight: '600', textAlign: 'right'},
    title: {
        fontSize: 42,
        fontWeight: '800',
        color: '#fff',
        textAlign: 'right',
        marginTop: 2,
        textShadowColor: 'rgba(0,0,0,0.25)',
        textShadowRadius: 8,
        textShadowOffset: {width: 0, height: 2},
    },
    date: {fontSize: 15, color: 'rgba(255,255,255,0.85)', textAlign: 'right', marginTop: 2},

    // --- cards ---
    cardsRow: {
        flexDirection: 'row',
        gap: 12,
        paddingHorizontal: 20,
        marginTop: -OVERLAP,
    },
    card: {
        flex: 1,
        backgroundColor: colors.card,
        borderRadius: 24,
        padding: 16,
        shadowColor: '#1b1050',
        shadowOpacity: 0.18,
        shadowRadius: 16,
        shadowOffset: {width: 0, height: 8},
        elevation: 8,
    },
    cardHead: {flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between'},
    badge: {
        width: 38,
        height: 38,
        borderRadius: 19,
        backgroundColor: colors.primarySoft,
        alignItems: 'center',
        justifyContent: 'center',
    },
    headText: {alignItems: 'flex-end'},
    cardLabel: {fontSize: 14, fontWeight: '700', color: colors.primary, textAlign: 'right'},
    big: {fontSize: 36, fontWeight: '800', color: colors.text, textAlign: 'right', lineHeight: 42},
    cardSub: {fontSize: 13, color: colors.sub, textAlign: 'right', marginTop: 4, marginBottom: 10, minHeight: 36},
    cardBtn: {alignSelf: 'stretch', height: 36, minHeight: 0, paddingVertical: 0},

    // --- body ---
    body: {paddingHorizontal: 20, paddingTop: 18, gap: 12},
    emptyBox: {alignItems: 'center', gap: 8, paddingVertical: 12},
    emptyText: {fontSize: 14, color: colors.sub, textAlign: 'center'},
    stat: {flex: 1, backgroundColor: colors.card, borderRadius: 18, padding: 16, alignItems: 'center', gap: 2},
    boxesSection: {gap: 8},
    boxesTitle: {fontSize: 15, fontWeight: '700', color: colors.text, textAlign: 'right'},

    dev: {
        marginTop: 4,
        padding: 16,
        borderRadius: 20,
        borderWidth: 1,
        borderColor: '#DCE5F5',
        backgroundColor: '#F9FBFF',
        gap: 14,
    },
    devHeading: {flexDirection: 'row', alignItems: 'center', gap: 10},
    devIcon: {width: 38, height: 38, borderRadius: 12, backgroundColor: colors.primarySoft, alignItems: 'center', justifyContent: 'center'},
    devHeadingText: {flex: 1, gap: 2},
    devTitle: {fontSize: 15, color: colors.text, fontWeight: '800', textAlign: 'right'},
    devSubtitle: {fontSize: 12, color: colors.sub, textAlign: 'right'},
    devButtons: {flexDirection: 'row', flexWrap: 'wrap', gap: 8},
    devButton: {flexGrow: 1, flexBasis: '47%', minHeight: 44, paddingVertical: 10, paddingHorizontal: 10, borderRadius: 13},
    devWide: {flexBasis: '100%'},
    header: {
        position: 'absolute',
        top: 0,
        left: 0,
        right: 0,
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'space-between',
        paddingHorizontal: 20,
        zIndex: 100000,
    },
});
