import React from 'react';
import { FlatList, StyleSheet, View } from 'react-native';
import Text from '@/components/AppText';
import { colors } from '@/theme';
import SourceCard from '@/components/SourceCard';

const keyExtractor = (r) => String(r.source.id);
const Gap = () => <View style={styles.gap} />;

// عنوان collection + اسکرول افقی منابع (چپ‌به‌راست، مستقل از RTL بودن اپ)
export default function CollectionRow({ title, rows, onOpenSource }) {
    return (
        <View style={styles.section}>
            <View style={styles.head}>
                <Text style={styles.count}>{rows.length}</Text>
                <Text style={styles.title} numberOfLines={1}>{title}</Text>
            </View>

            <FlatList
                horizontal
                data={rows}
                keyExtractor={keyExtractor}
                showsHorizontalScrollIndicator={false}
                ItemSeparatorComponent={Gap}
                style={styles.list}
                contentContainerStyle={styles.content}
                renderItem={({ item }) => (
                    <SourceCard
                        id={item.source.id}
                        title={item.source.title}
                        imageUrl={item.source.image_url}
                        dimmed={item.dimmed}
                        downloaded={item.downloaded}
                        onPress={onOpenSource}
                    />
                )}
            />
        </View>
    );
}

const styles = StyleSheet.create({
    section: { gap: 12 },
    head: {
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'space-between',
        paddingHorizontal: 20,
    },
    title: { flex: 1, fontSize: 18, fontWeight: '800', color: colors.text, textAlign: 'right' },
    count: {
        minWidth: 26,
        paddingHorizontal: 8,
        paddingVertical: 2,
        borderRadius: 12,
        overflow: 'hidden',
        textAlign: 'center',
        fontSize: 12,
        fontWeight: '700',
        color: colors.primary,
        backgroundColor: colors.primarySoft,
    },
    // direction: 'ltr' => شروع از چپ و اسکرول به راست
    list: { direction: 'ltr' },
    content: { paddingHorizontal: 0, paddingBottom: 14 }, // جا برای سایه کارت
    gap: { width: 12 },
});