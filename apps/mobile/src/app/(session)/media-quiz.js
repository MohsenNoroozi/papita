import React, { useMemo, useState } from 'react';
import { ActivityIndicator, StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useLocalSearchParams } from 'expo-router';

import Text from '@/components/AppText';
import Button from '@/components/Button';
import ScreenHeader from '@/components/ScreenHeader';
import FloatingTabs from '@/components/FloatingTabs';
import SentenceListeningModule from '@/components/mediaQuiz/SentenceListeningModule';
import SentenceSpeakingModule from '@/components/mediaQuiz/SentenceSpeakingModule';
import useFeaturedSentences from '@/hooks/useFeaturedSentences';
import { useProgress } from '@/context/ProgressContext';
import { PHRASE_TEST } from '@/lib/score';
import { sortForQuiz } from '@/lib/sentenceQuiz';
import { colors } from '@/theme';

const QUIZ_SIZE = 12;

const TABS = [
    { key: 'listening', label: 'تشخیص جمله', icon: 'headset-outline' },
    { key: 'speaking', label: 'تلفظ جمله', icon: 'mic-outline' },
];

// مسیر: /(session)/media-quiz?sourceId=<id> (همه مدیاهای منبع)  یا  /(session)/media-quiz?id=<media id> (یک مدیا)
export default function MediaQuizScreen() {
    const { id, sourceId } = useLocalSearchParams();
    const mediaId = Array.isArray(id) ? id[0] : id;
    const parsedMediaId = Number(mediaId);
    const singleMediaId = mediaId != null && mediaId !== '' && Number.isSafeInteger(parsedMediaId) && parsedMediaId > 0
        ? parsedMediaId
        : undefined;
    const { status, sentences, reload } = useFeaturedSentences({ mediaId: singleMediaId, sourceId });
    const [tab, setTab] = useState(0);
    const { getPhraseStat, getPhraseScore } = useProgress();

    // ترتیب هنگام بارگذاری و هر تغییر تب حساب می‌شود و حین آزمون ثابت می‌ماند؛ تلفظ ترجمه فارسی لازم دارد.
    const list = useMemo(() => {
        const listening = tab === 0;
        const pool = listening ? sentences : sentences.filter((sentence) => sentence.fa);
        const field = listening ? PHRASE_TEST.listening : PHRASE_TEST.speaking;
        return sortForQuiz(pool, field, { getPhraseStat, getPhraseScore }).slice(0, QUIZ_SIZE);
    }, [sentences, tab, getPhraseStat, getPhraseScore]);

    let body;
    if (status === 'loading') {
        body = <ActivityIndicator size="large" />;
    } else if (status === 'error') {
        body = (
            <>
                <Text style={styles.msg}>خواندن جمله‌ها انجام نشد</Text>
                <Button title="تلاش دوباره" onPress={reload} style={styles.btn} />
            </>
        );
    }

    return (
        <SafeAreaView style={styles.screen} edges={['top', 'bottom']}>
            <ScreenHeader title="آزمون مدیا" />
            <FloatingTabs tabs={TABS} value={tab} onChange={setTab} />
            <View style={styles.body}>
                {body ? (
                    <View style={styles.center}>{body}</View>
                ) : tab === 0 ? (
                    <SentenceListeningModule key="listening" sentences={list} />
                ) : (
                    <SentenceSpeakingModule key="speaking" sentences={list} />
                )}
            </View>
        </SafeAreaView>
    );
}

const styles = StyleSheet.create({
    screen: { flex: 1, backgroundColor: colors.bg },
    body: { flex: 1, marginTop: 8 },
    center: { flex: 1, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 32, gap: 12 },
    msg: { fontSize: 16, fontWeight: '700', color: colors.text, textAlign: 'center' },
    sub: { fontSize: 13, color: colors.sub, textAlign: 'center' },
    btn: { alignSelf: 'stretch' },
});