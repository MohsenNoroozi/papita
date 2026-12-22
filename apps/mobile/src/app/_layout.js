import React, {useEffect} from 'react';
import {useFonts} from 'expo-font';
import { View, ActivityIndicator, StyleSheet, I18nManager } from 'react-native';
import {Stack} from 'expo-router';
import {AuthProvider, useAuth} from '@/context/AuthContext';
import {SettingsProvider} from '@/context/SettingsContext';
import {ProgressProvider, useProgress} from '@/context/ProgressContext';
import {CatalogProvider, useCatalog} from '@/context/CatalogContext';
import {ProfileProvider} from '@/context/ProfileContext';
import {RefreshProvider} from '@/context/RefreshContext';
import LoginScreen from '@/components/LoginScreen';
import {colors} from '@/theme';

// این برنامه فارسی‌محور است؛ جهت RTL را پیش از رندر مسیرها فعال می‌کنیم.
I18nManager.allowRTL(true);
I18nManager.forceRTL(true);

// فقط تا خواندن نسخه محلی (بدون اینترنت) صبر می‌کنیم؛ هیچ منبعی خودکار دریافت نمی‌شود
function CatalogGate({children}) {
    const {ready} = useCatalog();

    if (ready) return children;

    return (
        <View style={styles.center}>
            <ActivityIndicator size="large"/>
        </View>
    );
}

// منبع هر واژه را به ProgressProvider می‌دهد (کاتالوگ زیرمجموعه آن است)
function ProgressSourceBridge() {
    const {words} = useCatalog();
    const {ready, registerWordSources} = useProgress();

    useEffect(() => {
        if (ready) registerWordSources(new Map(words.map((w) => [w.id, w.sourceId])));
    }, [ready, words, registerWordSources]);

    return null;
}

function Root() {
    const {ready, session} = useAuth();

    if (!ready) {
        return (
            <View style={styles.center}>
                <ActivityIndicator size="large"/>
            </View>
        );
    }
    if (!session) return <LoginScreen/>;

    // key: با عوض شدن کاربر، همه providerهای زیرین از نو ساخته می‌شوند
    return (
        <SettingsProvider key={session.user.id}>
            <ProgressProvider>
                <ProfileProvider>
                    <CatalogProvider>
                        <ProgressSourceBridge/>
                        <RefreshProvider>
                            <CatalogGate>
                                <Stack screenOptions={{headerShown: false}}>
                                    <Stack.Screen name="(tabs)" options={{headerShown: false}}/>
                                    <Stack.Screen name="(session)" options={{headerShown: false}}/>
                                    <Stack.Screen name="(review)" options={{headerShown: false}}/>
                                </Stack>
                            </CatalogGate>
                        </RefreshProvider>
                    </CatalogProvider>
                </ProfileProvider>
            </ProgressProvider>
        </SettingsProvider>
    );
}

export default function RootLayout() {
    const [fontsLoaded] = useFonts({
        Questrial: require('../../assets/fonts/Questrial-Regular.ttf'),
    });

    if (!fontsLoaded) return null;

    return (
        <AuthProvider>
            <Root/>
        </AuthProvider>
    );
}

const styles = StyleSheet.create({
    center: {
        flex: 1,
        alignItems: 'center',
        justifyContent: 'center',
        padding: 24,
        gap: 12,
        backgroundColor: colors.bg,
    },
    text: {fontSize: 16, color: colors.text, textAlign: 'center'},
    btn: {alignSelf: 'stretch'},
});