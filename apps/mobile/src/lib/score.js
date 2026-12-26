import {
    BOX_SCORE_WEIGHT,
    CONTENT_SCORE_PARTS,
    PHRASE_TEST_WEIGHT,
    POINTS_PER_VIEW,
    WORD_SCORE_PARTS,
    WORD_TEST_WEIGHTS,
} from '@/constants';
import { isForLevel } from '@/leitner';
export { WORD_TEST, PHRASE_TEST } from '@/constants';

const WORD_WEIGHTS = Object.entries(WORD_TEST_WEIGHTS);
const PHRASE_WEIGHTS = Object.entries(PHRASE_TEST_WEIGHT);
const totalWeight = (entries) => entries.reduce((sum, [, weight]) => sum + weight, 0);
const WORD_WEIGHT_TOTAL = totalWeight(WORD_WEIGHTS);
const PHRASE_WEIGHT_TOTAL = totalWeight(PHRASE_WEIGHTS);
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

// ================= امتیاز کلمه، عبارت، مدیا و منبع (۰ تا ۱۰۰) =================
// توابع خالص: stat‌ها همان word_stat / phrase_stat ذخیره‌شده در progress:v1:source:<id> هستند.
// فیلد ناموجود یا null = صفر. گرد کردن فقط در خروجی نهایی انجام می‌شود.

const num = v => (Number.isFinite(v) ? v : 0);

// میانگین وزنی همه آزمون‌ها (آزمون انجام‌نشده = صفر)
function testsAverage(stat, weights, total) {
    let sum = 0;
    for (const [field, weight] of weights) sum += num(stat?.[field]) * weight;
    return sum / total;
}

const rawWordScore = (stat) =>
    num(BOX_SCORE_WEIGHT[stat?.box]) * WORD_SCORE_PARTS.box +
    testsAverage(stat, WORD_WEIGHTS, WORD_WEIGHT_TOTAL) * WORD_SCORE_PARTS.tests;

const rawPhraseScore = (stat) =>
    Math.min(100, testsAverage(stat, PHRASE_WEIGHTS, PHRASE_WEIGHT_TOTAL) + num(stat?.views) * POINTS_PER_VIEW);

export const wordScore = (stat) => Math.round(rawWordScore(stat));
export const phraseScore = (stat) => Math.round(rawPhraseScore(stat));

const isFeatured = phrase => phrase.isFeatured ?? phrase.sentences?.some(sentence => sentence.isFeatured === true) ?? false;

// عبارت‌های مؤثر در امتیاز یک مدیا: عبارت‌های ویژه.
// اگر مدیا هیچ عبارت ویژه‌ای ندارد، همه عبارت‌ها (هم‌خوان با آزمون مدیا)
function scoringPhrases(phrases) {
    const spoken = phrases.filter(phrase => !phrase.isInstruction);
    const featured = spoken.filter(isFeatured);
    return featured.length ? featured : spoken;
}

// میانگین کلمات هم‌سطح کاربر یا بالاتر (personal_level ?? level)؛ null = کلمه‌ای نیست
function wordsAverage(words, userLevel, getWordStat) {
    let sum = 0;
    let count = 0;
    for (const word of words) {
        if (!isForLevel(word, userLevel, getWordStat)) continue;
        sum += rawWordScore(getWordStat(word.id));
        count += 1;
    }
    return count ? sum / count : null;
}

// mediaPhrases: آرایه‌ای از آرایه عبارت‌ها (برای هر مدیا یکی)؛ null = عبارتی نیست
function phrasesAverage(mediaPhrases, getPhraseStat) {
    let sum = 0;
    let count = 0;
    for (const phrases of mediaPhrases) {
        for (const phrase of scoringPhrases(phrases)) {
            sum += rawPhraseScore(getPhraseStat(phrase.id));
            count += 1;
        }
    }
    return count ? sum / count : null;
}

// اگر یکی از دو بخش اصلاً محتوایی ندارد (مثلاً منبع بدون مدیا)، امتیاز فقط از بخش دیگر است
function contentScore(phrases, words) {
    if (phrases == null) return Math.round(words ?? 0);
    if (words == null) return Math.round(phrases);
    return Math.round(phrases * CONTENT_SCORE_PARTS.phrases + words * CONTENT_SCORE_PARTS.words);
}

/**
 * words: کلمات منبعِ مدیا | wordIds: همان media.wordIds | phrases: عبارت‌های مدیا
 */
export function mediaScore({ words, wordIds, phrases, userLevel, getWordStat, getPhraseStat }) {
    const ids = new Set(wordIds);
    return contentScore(
        phrasesAverage([phrases], getPhraseStat),
        wordsAverage(words.filter((word) => ids.has(word.id)), userLevel, getWordStat)
    );
}

/**
 * words: همه کلمات منبع | mediaPhrases: [عبارت‌های مدیای ۱, عبارت‌های مدیای ۲, ...]
 */
export function sourceScore({ words, mediaPhrases, userLevel, getWordStat, getPhraseStat }) {
    console.log('execute sourceScore, words.length: ', words.length)
    return contentScore(
        phrasesAverage(mediaPhrases, getPhraseStat),
        wordsAverage(words, userLevel, getWordStat)
    );
}