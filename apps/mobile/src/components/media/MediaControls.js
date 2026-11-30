import React from 'react';
import { StyleSheet, View } from 'react-native';
import RoundIconButton from '@/components/RoundIconButton';
import {colors} from "@/theme";

// ردیف دکمه‌ها؛ مثل پلیرها همیشه چپ‌به‌راست (direction: ltr)
// [حالت پخش] [قبلی] [play] [بعدی] [تنظیمات]
export default function MediaControls({
    playing,
    phraseMode,
    settingsOpen,
    disabled,
    onTogglePlay,
    onNext,
    onPrev,
    onToggleMode,
    onOpenSettings,
}) {
    return (
        <View style={styles.row}>
            <RoundIconButton
                icon="repeat"
                size={52}
                filled={phraseMode} // فشرده = عبارت‌به‌عبارت، آزاد = پیوسته
                muted={!phraseMode}
                disabled={disabled}
                onPress={onToggleMode}
                accessibilityLabel={phraseMode ? 'حالت عبارت‌به‌عبارت' : 'حالت پیوسته'}
                accessibilityState={{ selected: phraseMode }}
            />
            <RoundIconButton
                icon="play-skip-back"
                size={52}
                disabled={disabled}
                onPress={onPrev}
                accessibilityLabel="عبارت قبلی"
            />
            <RoundIconButton
                style={styles.playButton}
                icon={playing ? 'pause' : 'play'}
                size={72}
                filled
                disabled={disabled}
                onPress={onTogglePlay}
                accessibilityLabel={playing ? 'توقف' : 'پخش'}
            />
            <RoundIconButton
                icon="play-skip-forward"
                size={52}
                disabled={disabled}
                onPress={onNext}
                accessibilityLabel="عبارت بعدی"
            />
            <RoundIconButton
                icon="settings-outline"
                size={52}
                filled={settingsOpen}
                muted={!settingsOpen}
                onPress={onOpenSettings}
                accessibilityLabel="تنظیمات"
            />
        </View>
    );
}

const styles = StyleSheet.create({
    row: {
        height: 64,
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'space-between',
        direction: 'ltr',
        paddingHorizontal: 20,
        paddingBottom: 0,
        paddingTop: 2,
        backgroundColor: colors.card,
        borderBottomLeftRadius: 24,
        borderBottomRightRadius: 24,
        zIndex: 9,
        shadowColor: '#1b1050',
        shadowOpacity: 0.25,
        shadowRadius: 24,
        shadowOffset: {width: 0, height: 2},
        elevation: 2,
    },
    playButton: {
        position: 'relative',
        top: '-8',
        shadowColor: '#000',
        shadowOpacity: 0.9,
        shadowRadius: 8,
        shadowOffset: {width: 0, height: '-8'},
        elevation: 4,
        zIndex: 9,
    }
});
