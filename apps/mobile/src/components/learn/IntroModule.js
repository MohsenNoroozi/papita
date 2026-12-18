import React, { useEffect, useState } from 'react';
import { ScrollView, StyleSheet, View } from 'react-native';
import Text from '@/components/AppText';
import { useSettings } from '@/context/SettingsContext';
import { speak, speakSequence } from '@/speech';
import { colors } from '@/theme';
import Button from '@/components/Button';
import SwipeCards from './SwipeCards';
import { ModuleEmpty } from './shared';
import {Ionicons} from "@expo/vector-icons";

// زمان‌بندی تلفظ خودکار (میلی‌ثانیه)
const PAUSE_BETWEEN_WORDS = 700;
const PAUSE_BEFORE_EXAMPLE = 1200;

/**
 * قدم «آشنایی»: یک کارت برای هر کلمه + صفحه پایانی
 * words: آرایه {id,en,fa,example?,exampleFa?}
 * saved / onSave: ذخیره پیشرفت (کلمات دیده‌شده) تا با رفتن به مرحله دیگر از بین نرود
 * کشیدن به راست = بعدی، کشیدن به چپ = قبلی (داخل SwipeCards)
 * «دیدن» هر کارت مثل جواب درست حساب می‌شود
 */
export default function IntroModule({ words, saved, onSave, onComplete, onRestart, onNext }) {
    const { autoSpeak } = useSettings();
    const [index, setIndex] = useState(() => Math.min((saved?.last ?? -1) + 1, words.length));
    const [viewed, setViewed] = useState(() => {
        const initial = new Set(saved?.viewed ?? []);
        if (words[index]) initial.add(words[index].id);
        return initial;
    });

    const word = words[index]; // undefined = صفحه پایانی
    const isResult = words.length > 0 && index >= words.length;
    const complete = words.length > 0 && viewed.size === words.length;

    // تا کاربر جابه‌جا نشده، تلفظ خودکار نداریم (کلمه اول هنگام ورود به صفحه خوانده نمی‌شود)
    const [hasMoved, setHasMoved] = useState(false);

    useEffect(() => {
        onSave?.({ viewed: [...viewed], last: Math.min(index, words.length - 1) });
    }, [viewed, index, words.length, onSave]);

    useEffect(() => {
        if (complete) onComplete?.();
    }, [complete, onComplete]);

    // ---------- تلفظ خودکار: کلمه دو بار، بعد جمله مثال ----------
    useEffect(() => {
        if (!word || !hasMoved || !autoSpeak) return;
        return speakSequence([
            { text: word.en },
            { text: word.en, pause: PAUSE_BETWEEN_WORDS },
            ...(word.example ? [{ text: word.example, pause: PAUSE_BEFORE_EXAMPLE }] : []),
        ]);
    }, [word, hasMoved, autoSpeak]);

    const go = (i) => {
        setHasMoved(true);
        if (words[i]) setViewed((v) => v.has(words[i].id) ? v : new Set(v).add(words[i].id));
        setIndex(i);
    };

    if (words.length === 0) return <ModuleEmpty />;

    return (
        <View style={styles.flex}>
            <ScrollView
                style={styles.flex}
                contentContainerStyle={styles.content}
                showsVerticalScrollIndicator={false}
            >
                <SwipeCards
                    count={words.length + 1}
                    dotCount={words.length}
                    index={index}
                    onChange={go}
                    style={isResult ? styles.resultCard : styles.card}
                >
                    {isResult ? (
                        <ScrollView
                            style={styles.wordList}
                            nestedScrollEnabled
                            showsVerticalScrollIndicator
                        >
                            {words.filter((item) => viewed.has(item.id)).map((item) => (
                                <View key={item.id} style={styles.wordRow}>
                                    <Text style={styles.listEn}>{item.en}</Text>
                                    <Text style={styles.listFa}>{item.fa}</Text>
                                </View>
                            ))}
                        </ScrollView>
                    ) : (
                        <>
                            <Text style={styles.question}>این واژه را به همراه معنی به خاطر بسپار</Text>
                            <View style={styles.enRow}>
                                <Text
                                    onPress={() => speak(word.en)}
                                    accessibilityRole="button"
                                    accessibilityLabel={`پخش تلفظ ${word.en}`}
                                    style={styles.en}
                                >
                                    {word.en}
                                </Text>
                            </View>

                            <View style={styles.faBox}>
                                <Text style={styles.fa}>{word.fa}</Text>
                            </View>

                            {word.example ? (
                                <View style={styles.exampleBox}>
                                    <Text
                                        onPress={() => speak(word.example)}
                                        accessibilityRole="button"
                                        accessibilityLabel={`پخش تلفظ ${word.example}`}
                                        style={styles.exampleEn}
                                    >
                                        {word.example}
                                    </Text>
                                    {word.exampleFa ? (
                                        <Text style={styles.exampleFa}>{word.exampleFa}</Text>
                                    ) : null}
                                </View>
                            ) : null}
                        </>
                    )}
                </SwipeCards>
                {isResult ? (
                    <View style={styles.actions}>
                        {onNext ? <Button title="مرحله بعد" icon={<Ionicons name="arrow-back-outline" size={20}/>} onPress={onNext} /> : null}
                        {onRestart ? <Button title="تکرار مرحله" variant="outline" icon={<Ionicons name="refresh-outline" size={20}/>} onPress={onRestart} /> : null}
                    </View>
                ) : null}
            </ScrollView>

        </View>
    );
}

const styles = StyleSheet.create({
    flex: { flex: 1 },
    content: { paddingHorizontal: 20, paddingTop: 4, paddingBottom: 16 },
    instruction: { fontSize: 16, fontWeight: '700', color: colors.text, textAlign: 'center', writingDirection: 'rtl', marginBottom: 12 },
    // روی استایل پایه SwipeCards اعمال می‌شود
    card: { gap: 16, minHeight: 365 },
    enRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', paddingTop: 16, marginBottom: 8 },
    en: { fontSize: 36, fontWeight: '800', color: colors.text, textAlign: 'center', flexShrink: 1 },
    resultCard: { padding: 14 },
    wordList: { maxHeight: 320, flexGrow: 0 },
    wordRow: {direction: 'ltr', flexDirection: 'row', alignItems: 'center', gap: 8, paddingVertical: 8, paddingHorizontal: 8, borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: colors.border },
    listEn: { flex: 1, fontSize: 17, fontWeight: '700', color: colors.text, textAlign: 'left' },
    listFa: { flex: 1, fontSize: 15, color: colors.text, textAlign: 'right', writingDirection: 'rtl' },
    question: { fontSize: 16, color: colors.sub, textAlign: 'center' },
    actions: { gap: 12, marginTop: 24 },
    faBox: {
        backgroundColor: colors.bg,
        borderRadius: 18,
        paddingVertical: 20,
        paddingHorizontal: 16,
        alignItems: 'center',
    },
    fa: { fontSize: 26, fontWeight: '700', color: colors.text, textAlign: 'center', writingDirection: 'rtl' },
    // فاصله بیشتر بین معنی و مثال (علاوه بر gap کارت)
    exampleBox: {
        direction: 'ltr',
        gap: 8,
        marginTop: 36,
        padding: 14,
        borderWidth: 1,
        borderStyle: 'dashed',
        borderColor: colors.sub,
        borderRadius: 14,
    },
    exampleEn: { flexShrink: 1, fontSize: 18, color: colors.text, textAlign: 'left', lineHeight: 26 },
    exampleFa: { fontSize: 16, color: colors.sub, textAlign: 'right', writingDirection: 'rtl' },
});
