import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { View, FlatList, RefreshControl, StyleSheet, ActivityIndicator, Alert } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useRouter } from 'expo-router';
import { useCatalog } from '@/context/CatalogContext';
import { useBarInset } from '@/context/BarInsetContext';
import useRemoteSources from '@/hooks/useRemoteSources';
import Text from '@/components/AppText';
import Button from '@/components/Button';
import CollectionRow from '@/components/CollectionRow';
import { colors } from '@/theme';

const keyExtractor = (s) => s.key;

// فهرست همه collectionها و منابع از سرور (نیاز به اینترنت)
export default function SourcesScreen() {
    const router = useRouter();
    const { registerRemote } = useCatalog();
    const barInset = useBarInset();
    const { status, collections, sources, reload } = useRemoteSources();
    const [pulling, setPulling] = useState(false);

    // صفحه منبعِ دریافت‌نشده عنوان و تصویرش را از همین فهرست می‌گیرد
    useEffect(() => {
        registerRemote(sources);
    }, [sources, registerRemote]);

    const onRefresh = useCallback(async () => {
        setPulling(true);
        const ok = await reload();
        setPulling(false);
        if (!ok) Alert.alert('به‌روزرسانی نشد', 'اتصال به سرور برقرار نشد. اینترنت را بررسی کن.');
    }, [reload]);

    // گروه‌بندی بر اساس collection؛ منابع بدون collection در بخش «سایر»
    const sections = useMemo(() => {
        const rows = sources.map((s) => ({ source: s }));
        const known = new Set(collections.map((c) => c.id));
        const out = collections.map((c) => ({
            key: `c${c.id}`,
            title: c.title,
            rows: rows.filter((r) => r.source.collectionId === c.id),
        }));
        const orphans = rows.filter((r) => !known.has(r.source.collectionId));
        if (orphans.length) out.push({ key: 'other', title: 'سایر', rows: orphans });
        return out.filter((s) => s.rows.length > 0);
    }, [sources, collections]);

    const openSource = useCallback((id) => router.push(`/source/${id}`), [router]);

    let empty;
    if (status === 'loading') {
        empty = <ActivityIndicator size="large" style={styles.loader} />;
    } else if (status === 'error') {
        empty = (
            <View style={styles.errorBox}>
                <Text style={styles.empty}>برای مشاهده منابع باید به اینترنت وصل باشی</Text>
                <Button title="تلاش دوباره" onPress={reload} />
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
    sep: { height: 8 },
    loader: { marginTop: 40 },
    errorBox: { paddingHorizontal: 20, gap: 16, marginTop: 40 },
    empty: { fontSize: 16, color: colors.sub, textAlign: 'center', marginTop: 40 },
});