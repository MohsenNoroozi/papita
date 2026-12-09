import React, { useCallback, useMemo } from 'react';
import { View, FlatList, RefreshControl, Switch, StyleSheet } from 'react-native';
import Text from '@/components/AppText';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useRouter } from 'expo-router';

import { useCatalog } from '@/context/CatalogContext';
import { useProgress } from '@/context/ProgressContext';
import { useSettings } from '@/context/SettingsContext';
import { useBarInset } from '@/context/BarInsetContext';
import { useRefresh } from '@/context/RefreshContext';
import { isRelevant } from '@/leitner';
import { colors } from '@/theme';
import CollectionRow from '@/components/CollectionRow';

const keyExtractor = (s) => s.key;

export default function SourcesScreen() {
    const router = useRouter();
    const { sources, collections, getWordsOfSource } = useCatalog();
    const { progress } = useProgress();
    const { level, hideEasySources, setHideEasySources } = useSettings();
    const barInset = useBarInset();
    const { refreshing, refreshAll } = useRefresh();

    const allRows = useMemo(
        () =>
            sources.map((s) => {
                const words = getWordsOfSource(s.id);
                const relevant = words.filter((w) => isRelevant(w, progress, level));
                // همه کلمات منبع پایین‌تر از سطح کاربر است و هیچ‌کدام در جعبه نیست
                return { source: s, dimmed: words.length > 0 && relevant.length === 0 };
            }),
        [sources, getWordsOfSource, progress, level]
    );

    const hasDimmed = allRows.some((r) => r.dimmed);

    // گروه‌بندی بر اساس collection؛ منابع بدون collection در بخش «سایر»
    const sections = useMemo(() => {
        const rows = hideEasySources ? allRows.filter((r) => !r.dimmed) : allRows;
        const known = new Set(collections.map((c) => c.id));
        const out = collections
            .map((c) => ({
                key: `c${c.id}`,
                title: c.title,
                rows: rows.filter((r) => r.source.collectionId === c.id),
            }));
        const orphans = rows.filter((r) => !known.has(r.source.collectionId));
        if (orphans.length) out.push({ key: 'other', title: 'سایر', rows: orphans });
        return out.filter((s) => s.rows.length > 0);
    }, [allRows, collections, hideEasySources]);

    const openSource = useCallback((id) => router.push(`/source/${id}`), [router]);

    return (
        <SafeAreaView style={styles.screen} edges={['top']}>
            <FlatList
                data={sections}
                keyExtractor={keyExtractor}
                refreshControl={<RefreshControl refreshing={refreshing} onRefresh={refreshAll} />}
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
                ListEmptyComponent={<Text style={styles.empty}>منبعی پیدا نشد</Text>}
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
    empty: { fontSize: 16, color: colors.sub, textAlign: 'center', marginTop: 40 },
});