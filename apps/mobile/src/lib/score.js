import { WORD_TEST_WEIGHTS } from '@/constants';
export { WORD_TEST, PHRASE_TEST } from '@/constants';

const WORD_WEIGHTS = Object.entries(WORD_TEST_WEIGHTS);
const RECALL_ERRORS = [0, 20, 35, 60];
const SCRAMBLE_ERRORS = [0, 20, 40, 60]; // امتیاز منفی خطای چندم
const SCRAMBLE_HINTS = [0, 25, 40, 60]; // امتیاز منفی مشاهده راهنما

// آزمون‌های انجام‌نشده در میانگین حساب نمی‌شوند.
export function wordWeightedScore(stat) {
    let total = 0;
    let weights = 0;
    for (const [field, weight] of WORD_WEIGHTS) {
        if (!Number.isFinite(stat?.[field])) continue;
        total += stat[field] * weight;
        weights += weight;
    }
    return weights ? Math.round(total / weights) : null;
}

export const clampScore = n => Math.min(100, Math.max(0, Math.round(n)));

// جریمه بر اساس تعداد: table[0] = بدون خطا، آخرین خانه = «و بیشتر»
const byCount = (table, n = 0) => table[Math.min(n, table.length - 1)];

// جریمه زمان از ۳ تا ۱۵ ثانیه به‌صورت خطی از ۰ تا ۴۰ افزایش می‌یابد.
function choiceTimePenalty(ms) {
    return Math.max(0, Math.min(40, ((ms - 3000) / 12000) * 40));
}

export function choiceScore({ errors, ms }) {
    return clampScore(100 - byCount(RECALL_ERRORS, errors) - choiceTimePenalty(ms));
}

// جریمه زمان تطبیق از ۲ تا ۱۰ ثانیه به‌صورت خطی از ۰ تا ۲۰ افزایش می‌یابد.
function matchTimePenalty(ms) {
    return Math.max(0, Math.min(20, ((ms - 2000) / 8000) * 20));
}

// ms = زمان صرف‌شده برای همین جفت (از جفت درست قبلی)
export function matchScore({ errors, ms }) {
    return clampScore(100 - byCount(RECALL_ERRORS, errors) - matchTimePenalty(ms));
}

// جریمه زمان از نسبت ۱ تا ۳ به‌صورت خطی از ۰ تا ۲۰ افزایش می‌یابد.
function scrambleTimePenalty(ratio) {
    return Math.max(0, Math.min(20, (ratio - 1) * 10));
}

export function scrambleScore({ errors, hints, ms, length }) {
    const ratio = ms / 1000 / (2 + length * 0.4);
    return clampScore(
        100 - byCount(SCRAMBLE_ERRORS, errors) - byCount(SCRAMBLE_HINTS, hints) - scrambleTimePenalty(ratio)
    );
}

// جریمه تأخیر از ۳ تا ۶ ثانیه به‌صورت خطی از ۰ تا ۱۰ افزایش می‌یابد.
function speakDelayPenalty(delayMs) {
    return Math.max(0, Math.min(10, ((delayMs - 3000) / 3000) * 10));
}

// delayMs = از نمایش کارت تا شروع صحبت (اولین بار)
export function speakScore({ errors, hints, delayMs = 0 }) {
    return clampScore(100 - errors * 20 - (hints > 0 ? 35 : 0) - speakDelayPenalty(delayMs));
}

// ---------- آزمون‌های عبارت ----------
function listeningTimePenalty(ratio) {
    return Math.max(0, Math.min(20, (ratio - 1) * 10));
}

// hints = تعداد دفعات نمایش جمله
export function phraseListeningScore({ errors, hints, ms, wordCount, durationMs }) {
    // زمان تلفظ جمله از زمان مجاز چیدمان جدا می‌شود.
    const ratio = (Math.max(0, ms - durationMs) / 1000) / (wordCount * 0.5);
    return clampScore(
        100 - byCount(SCRAMBLE_ERRORS, errors) - byCount(SCRAMBLE_HINTS, hints) - listeningTimePenalty(ratio)
    );
}

// زیر ۳ ثانیه: ۰ | ۳ تا ۶ ثانیه: ۵ | بیشتر از ۶ ثانیه: ۱۰
function phraseDelayPenalty(delayMs) {
    return Math.max(0, Math.min(10, ((delayMs - 3000) / 3000) * 10));
}

// errors = تلاش‌های ناموفق ثبت‌شده، delayMs = از نمایش کارت تا اولین شروع صحبت
export function phraseSpeakingScore({ errors, hints, delayMs = 0 }) {
    return clampScore(100 - errors * 20 - (hints > 0 ? 35 : 0) - phraseDelayPenalty(delayMs));
}
