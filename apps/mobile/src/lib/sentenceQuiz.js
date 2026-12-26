// منطق مشترک آزمون جمله‌ها: ترتیب جمله‌ها + مقایسه گفتار با جمله هدف + زمان‌بندی‌ها
import { phraseScore } from '@/lib/score';

// حداقل شباهت (۰ تا ۱) برای قبول‌شدن تلفظ جمله
export const SPEECH_PASS_SCORE = 0.85;

export const normalizeWord = (w) =>
    String(w ?? '')
        .toLowerCase()
        .replace(/[’‘`]/g, "'")
        .replace(/[^a-z0-9']/g, '');

// کلمه‌های نمایشی جمله (علامت‌های نگارشی به کلمه چسبیده می‌مانند)
export const splitWords = (sentence) => String(sentence ?? '').trim().split(/\s+/).filter(Boolean);

// یک اشتباه تایپی/شنیداری (حذف، اضافه یا تعویض یک حرف)
function withinOneEdit(a, b) {
    if (Math.abs(a.length - b.length) > 1) return false;
    let i = 0;
    let j = 0;
    let edits = 0;
    while (i < a.length && j < b.length) {
        if (a[i] === b[j]) {
            i++;
            j++;
            continue;
        }
        if (++edits > 1) return false;
        if (a.length > b.length) i++;
        else if (a.length < b.length) j++;
        else {
            i++;
            j++;
        }
    }
    return edits + (a.length - i) + (b.length - j) <= 1;
}

// کلمه‌های بلند یک غلط‌ جزئی را تحمل می‌کنند (مثلاً colour/color)
const sameToken = (a, b) => a === b || (a.length >= 5 && b.length >= 5 && withinOneEdit(a, b));

// بلندترین زیردنباله مشترک؛ matched[i] = کلمه i جمله هدف شنیده شده است
function align(target, spoken) {
    const n = target.length;
    const m = spoken.length;
    const dp = Array.from({ length: n + 1 }, () => new Uint8Array(m + 1));
    for (let i = 1; i <= n; i++) {
        for (let j = 1; j <= m; j++) {
            dp[i][j] = sameToken(target[i - 1], spoken[j - 1])
                ? dp[i - 1][j - 1] + 1
                : Math.max(dp[i - 1][j], dp[i][j - 1]);
        }
    }
    const matched = new Array(n).fill(false);
    let i = n;
    let j = m;
    while (i > 0 && j > 0) {
        if (sameToken(target[i - 1], spoken[j - 1]) && dp[i][j] === dp[i - 1][j - 1] + 1) {
            matched[i - 1] = true;
            i--;
            j--;
        } else if (dp[i - 1][j] >= dp[i][j - 1]) i--;
        else j--;
    }
    return { lcs: dp[n][m], matched };
}

/**
 * بهترین حدس تشخیص گفتار را با جمله هدف مقایسه می‌کند.
 * خروجی: { score: ۰..۱, hits: boolean[] (به ازای هر کلمه جمله هدف), spoken }
 */
export function evaluateSpeech(targetWords, alternatives) {
    const tokens = targetWords.map(normalizeWord);
    const scoredIdx = [];
    tokens.forEach((t, i) => t && scoredIdx.push(i));
    const core = scoredIdx.map((i) => tokens[i]);

    let best = { score: 0, hits: tokens.map((t) => !t), spoken: '' };
    if (core.length === 0) return best;

    for (const alt of alternatives) {
        const spoken = splitWords(alt).map(normalizeWord).filter(Boolean);
        if (spoken.length === 0) continue;
        const { lcs, matched } = align(core, spoken);
        const score = lcs / Math.max(core.length, spoken.length);
        if (score <= best.score) continue;
        const hits = tokens.map((t) => !t);
        matched.forEach((ok, k) => {
            if (ok) hits[scoredIdx[k]] = true;
        });
        best = { score, hits, spoken: alt };
    }
    return best;
}


// ---------- ترتیب آزمون ----------
/**
 * ترتیب: ۱) امتیاز عبارت در همین آزمون (field = 'q1' | 'q2') ۲) امتیاز کلی عبارت ۳) تعداد کلمات عبارت
 * همه صعودی؛ در تساوی کامل، ترتیب مدیا حفظ می‌شود.
 * getPhraseScore امتیاز در صف ذخیره را هم حساب می‌کند.
 */
export function sortForQuiz(sentences, field, { getPhraseStat, getPhraseScore }) {
    return sentences
        .map((sentence) => {
            const id = sentence.phraseId;
            const q1 = getPhraseScore(id, 'q1');
            const q2 = getPhraseScore(id, 'q2');
            return {
                sentence,
                test: (field === 'q1' ? q1 : q2) ?? 0,
                total: phraseScore({ ...getPhraseStat(id), q1, q2 }),
            };
        })
        .sort(
            (a, b) =>
                a.test - b.test ||
                a.total - b.total ||
                a.sentence.phraseWordCount - b.sentence.phraseWordCount
        )
        .map(({ sentence }) => sentence);
}

// ---------- زمان‌بندی ----------
const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));

// مدت انتظار برای شنیدن صدای کاربر، بر اساس مدت تلفظ جمله
export const listenTimeoutFor = (durationMs) => clamp((durationMs || 0) * 2 + 4000, 8000, 30000);

// مکث قبل از رفتن خودکار به کارت بعد (به اندازه پخش جمله)
export const autoAdvanceDelay = (durationMs) => Math.max(1600, (durationMs || 0) + 300);

// ---------- متن سؤال بر اساس تعداد جمله‌های عبارت ----------
const ORDINALS_FA = ['اول', 'دوم', 'سوم', 'چهارم', 'پنجم', 'ششم', 'هفتم', 'هشتم', 'نهم', 'دهم'];
export const ordinalFa = n => ORDINALS_FA[n - 1] ?? `${n}م`;