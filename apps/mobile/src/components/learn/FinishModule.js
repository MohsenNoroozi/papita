import React from 'react';
import { FlatList, StyleSheet, View } from 'react-native';
import Text from '@/components/AppText';
import { colors } from '@/theme';
import Button from '@/components/Button';
import SpeakButton from '@/components/SpeakButton';
import { ModuleEmpty } from './shared';

/**
 * قدم «پایان»: فهرست کلمات و دکمه ثابت «همه را یاد گرفتم»
 * addCount: تعداد کلماتی که هنوز در جعبه نیستند
 * onLearnedAll: افزودن کلمات به جعبه ۱
 */
export default function FinishModule({ words, addCount = 0, onLearnedAll }) {
    if (words.length === 0) return <ModuleEmpty />;

    return (
        <View style={styles.screen}>
            <FlatList
                style={styles.list}
                contentContainerStyle={styles.root}
                data={words}
                keyExtractor={(word) => String(word.id)}
                ListHeaderComponent={<Text style={styles.title}>کلمات این دسته</Text>}
                renderItem={({ item: word }) => (
                    <View style={styles.row}>
                        <SpeakButton text={word.en} size={16} />
                        <Text style={styles.en}>{word.en}</Text>
                        <Text style={styles.fa}>{word.fa}</Text>
                    </View>
                )}
            />

            <View style={styles.footer}>
                {addCount === 0 ? (
                    <Text style={styles.note}>همه این کلمات از قبل در جعبه‌های حافظه وجود دارند!</Text>
                ) : null}
                <Button
                    title="همه را یاد گرفتم"
                    disabled={addCount === 0}
                    onPress={onLearnedAll}
                />
            </View>
        </View>
    );
}

const styles = StyleSheet.create({
    screen: { flex: 1 },
    list: { flex: 1 },
    root: { padding: 20, gap: 8 },
    footer: {
        paddingHorizontal: 20,
        paddingTop: 12,
        paddingBottom: 4,
        gap: 8,
        backgroundColor: colors.bg,
        borderTopWidth: StyleSheet.hairlineWidth,
        borderTopColor: colors.border,
    },
    title: { fontSize: 20, fontWeight: '800', color: colors.text, textAlign: 'center', marginBottom: 8 },
    row: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 12,
        backgroundColor: colors.card,
        borderRadius: 14,
        paddingVertical: 10,
        paddingHorizontal: 14,
    },
    en: { flex: 1, fontSize: 17, fontWeight: '700', color: colors.text, textAlign: 'left' },
    fa: { flex: 1, fontSize: 15, color: colors.sub, textAlign: 'right', writingDirection: 'rtl' },
    note: { fontSize: 13, color: colors.sub, textAlign: 'center' },
});