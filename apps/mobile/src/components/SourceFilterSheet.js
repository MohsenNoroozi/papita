import React from 'react';
import {KeyboardAvoidingView, Modal, Platform, Pressable, StyleSheet, TextInput, View} from 'react-native';
import {useSafeAreaInsets} from 'react-native-safe-area-context';
import {Ionicons} from '@expo/vector-icons';
import Text from '@/components/AppText';
import Button from '@/components/Button';
import {LEVELS, levelLabel} from '@/leitner';
import {colors} from '@/theme';

export const STATUS_OPTIONS = [
    {key: 'new', label: 'جدید'},
    {key: 'due', label: 'آماده مرور '},
    {key: 'later', label: 'مرور در آینده'},
    {key: 'mastered', label: 'در حافظه من'},
];
export const LEVEL_OPTIONS = [{key: 0, label: 'زیر A1'}, ...LEVELS.map((l) => ({key: l, label: levelLabel(l)}))];

// گروه دکمه‌های انتخاب‌شونده؛ هر گزینه مستقل روشن/خاموش می‌شود
function ChipGroup({options, selected, onToggle}) {
    return (
        <View style={styles.chips}>
            {options.map((o) => {
                const on = selected.has(o.key);
                return (
                    <Pressable
                        key={String(o.key)}
                        onPress={() => onToggle(o.key)}
                        accessibilityRole="button"
                        accessibilityState={{selected: on}}
                        style={[styles.chip, on && styles.chipOn]}
                    >
                        <Text style={[styles.chipText, on && styles.chipTextOn]}>{o.label}</Text>
                    </Pressable>
                );
            })}
        </View>
    );
}

export default function SourceFilterSheet({visible, onClose, query, onQueryChange, statuses, onToggleStatus, levels, onToggleLevel, resultCount}) {
    const insets = useSafeAreaInsets();
    return (
        <Modal visible={visible} transparent animationType="slide" statusBarTranslucent onRequestClose={onClose}>
            <KeyboardAvoidingView style={styles.flex} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
                <Pressable style={styles.backdrop} onPress={onClose}/>
                <View style={[styles.sheet, {paddingBottom: insets.bottom + 16}]}>
                    <View style={styles.handle}/>
                    <View style={styles.searchBox}>
                        <Ionicons name="search" size={18} color={colors.sub}/>
                        <TextInput
                            style={styles.search}
                            value={query}
                            onChangeText={onQueryChange}
                            placeholder="جستجوی کلمه یا معنی"
                            placeholderTextColor={colors.sub}
                            autoCapitalize="none"
                            autoCorrect={false}
                            returnKeyType="search"
                        />
                        {!!query && (
                            <Pressable onPress={() => onQueryChange('')} hitSlop={8}>
                                <Ionicons name="close-circle" size={18} color={colors.sub}/>
                            </Pressable>
                        )}
                    </View>

                    <View>
                        <Text style={styles.label}>وضعیت کلمه</Text>
                        <ChipGroup options={STATUS_OPTIONS} selected={statuses} onToggle={onToggleStatus}/>
                    </View>

                    <View>
                        <Text style={styles.label}>سطح کلمه</Text>
                        <ChipGroup options={LEVEL_OPTIONS} selected={levels} onToggle={onToggleLevel}/>
                    </View>
                    <Button style={styles.confirmButton} title={`تأیید (${resultCount}کلمه)`} onPress={onClose}/>
                </View>
            </KeyboardAvoidingView>
        </Modal>
    );
}

const styles = StyleSheet.create({
    flex: {flex: 1},
    backdrop: {flex: 1, backgroundColor: 'rgba(17, 24, 39, 0.5)'},
    sheet: {
        backgroundColor: colors.card,
        borderTopLeftRadius: 28,
        borderTopRightRadius: 28,
        paddingHorizontal: 20,
        paddingTop: 10,
        gap: 12,
    },
    handle: {alignSelf: 'center', width: 40, height: 4, borderRadius: 2, backgroundColor: colors.border},
    searchBox: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 8,
        backgroundColor: colors.bg,
        borderRadius: 14,
        paddingHorizontal: 14,
    },
    search: {flex: 1, paddingVertical: 12, fontSize: 16, color: colors.text, textAlign: 'right'},
    label: {fontSize: 13, fontWeight: '700', color: colors.text, textAlign: 'left'},
    chips: {flexDirection: 'row', flexWrap: 'wrap', marginBottom: 8, gap: 6},
    chip: {paddingVertical: 4, paddingHorizontal: 8, borderRadius: 16, backgroundColor: colors.bg},
    chipOn: {backgroundColor: colors.primary},
    chipText: {fontSize: 13, fontWeight: '600', color: colors.text},
    chipTextOn: {color: '#FFFFFF'},
    count: {fontSize: 13, color: colors.sub, textAlign: 'center'},
    confirmButton: {paddingVertical: 8, marginTop: 8}
});
