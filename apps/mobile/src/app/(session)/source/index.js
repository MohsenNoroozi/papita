import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { View, FlatList, RefreshControl, Switch, StyleSheet, ActivityIndicator, Alert } from 'react-native';
import Text from '@/components/AppText';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useRouter } from 'expo-router';

import { useCatalog } from '@/context/CatalogContext';
import { useProgress } from '@/context/ProgressContext';
import { useSettings } from '@/context/SettingsContext';
import { useBarInset } from '@/context/BarInsetContext';
import useRemoteSources from '@/hooks/useRemoteSources';
import { isRelevant } from '@/leitner';
import { colors } from '@/theme';
import Button from '@/components/Button';
import CollectionRow from '@/components/CollectionRow';

const keyExtractor = (s) => s.key;

// فهرست همه collectionها و منابع از سرور (نیاز به اینترنت)
export default function SourcesScreen() {
    const router = useRouter();
    const { getWordsOfSource, isDownloaded, registerRemote } = useCatalog();
    const { progress } = useProgress();
    const { level, hideEasySources, setHideEasySources } = useSettings();
    const barInset = useBarInset();
    const remote = useRemoteSources();
    const [pulling, setPulling] = useState(false);

    // صفحه منبعِ دریافت‌نشده عنوان و تصویرش را از همین فهرست می‌گیرد
    useEffect(() => {
        registerRemote(remote.sources);
    }, [remote.sources, registerRemote]);

    const onRefresh = useCallback(async () => {
        setPulling(true);
        const ok = await remote.reload();
        setPulling(false);
        if (!ok) Alert.alert('به‌روزرسانی نشد', 'اتصال به سرور برقرار نشد. اینترنت را بررسی کن.');
    }, [remote]);

    const allRows = useMemo(
        () =>
            remote.sources.map((s) => {
                const downloaded = isDownloaded(s.id);
                const words = downloaded ? getWordsOfSource(s.id) : [];
                const relevant = words.filter((w) => isRelevant(w, progress, level));
                // فقط منبع دریافت‌شده‌ای که همه کلماتش پایین‌تر از سطح کاربر است کم‌رنگ می‌شود
                return { source: s, downloaded, dimmed: words.length > 0 && relevant.length === 0 };
            }),
        [remote.sources, isDownloaded, getWordsOfSource, progress, level]
    );

    const hasDimmed = allRows.some((r) => r.dimmed);

    // گروه‌بندی بر اساس collection؛ منابع بدون collection در بخش «سایر»
    const sections = useMemo(() => {
        const rows = hideEasySources ? allRows.filter((r) => !r.dimmed) : allRows;
        const known = new Set(remote.collections.map((c) => c.id));
        const out = remote.collections.map((c) => ({
            key: `c${c.id}`,
            title: c.title,
            rows: rows.filter((r) => r.source.collectionId === c.id),
        }));
        const orphans = rows.filter((r) => !known.has(r.source.collectionId));
        if (orphans.length) out.push({ key: 'other', title: 'سایر', rows: orphans });
        return out.filter((s) => s.rows.length > 0);
    }, [allRows, remote.collections, hideEasySources]);

    const openSource = useCallback((id) => router.push(`/source/${id}`), [router]);

    let empty;
    if (remote.status === 'loading') {
        empty = <ActivityIndicator size="large" style={styles.loader} />;
    } else if (remote.status === 'error') {
        empty = (
            <View style={styles.errorBox}>
                <Text style={styles.empty}>برای مشاهده منابع باید به اینترنت وصل باشی</Text>
                <Button title="تلاش دوباره" onPress={remote.reload} />
            </View>
        );
    } else {
        empty = <Text style={styles.empty}>منبعی پیدا نشد</Text>;
    }

    return (
        <SafeAreaView style={styles.screen} edges={['top']}>
            <FlatList
                data={sections}
                keyExtractor={keyExtractor}
                refreshControl={<RefreshControl refreshing={pulling} onRefresh={onRefresh} />}
                contentContainerStyle={[styles.list, { paddingBottom: 16 + barInset }]}
                ItemSeparatorComponent={Separator}
                ListHeaderComponent={
                    <View style={styles.header}>
                        <Text style={styles.pageTitle}>منابع</Text>
                        {hasDimmed && (
                            <View style={styles.toggleRow}>
                                <Text style={styles.toggleText}>پنهان کردن منابع پایین‌تر از سطح من</Text>
                                <Switch value={hideEasySources} onValueChange={setHideEasySources} />
                            </View>
                        )}
                    </View>
                }
                ListEmptyComponent={empty}
                renderItem={({ item }) => (
                    <View style={styles.wrapper}>
                        <CollectionRow title={item.title} rows={item.rows} onOpenSource={openSource} />
                    </View>
                )}
            />
        </SafeAreaView>
    );
}

const Separator = () => <View style={styles.sep} />;

const styles = StyleSheet.create({
    screen: { flex: 1, backgroundColor: colors.bg },
    list: { paddingTop: 8 },
    header: { paddingHorizontal: 20, marginBottom: 16 },
    wrapper: { paddingHorizontal: 20, marginBottom: 16 },
    pageTitle: { fontSize: 32, fontWeight: '800', color: colors.text, marginBottom: 6 },
    toggleRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
    toggleText: { fontSize: 14, color: colors.sub },
    sep: { height: 8 },
    loader: { marginTop: 40 },
    errorBox: { paddingHorizontal: 20, gap: 16, marginTop: 40 },
    empty: { fontSize: 16, color: colors.sub, textAlign: 'center', marginTop: 40 },
});