// امتیاز آزمون‌ها (۰ تا ۱۰۰). آزمون انجام‌نشده فیلدی ندارد.
export const WORD_TEST = {
    choice: 'q1', // یادآوری (۴ گزینه‌ای)
    match: 'q2', // تطبیق
    scramble: 'q3', // تثبیت (کلمات درهم)
    speak: 'q4', // تسلط (تلفظ)
};

export const PHRASE_TEST = {
    listening: 'q1', // تشخیص جمله
    speaking: 'q2', // تلفظ جمله
};

export const clampScore = (n) => Math.min(100, Math.max(0, Math.round(n)));

// جریمه بر اساس تعداد: table[0] = بدون خطا، آخرین خانه = «و بیشتر»
const byCount = (table, n = 0) => table[Math.min(n, table.length - 1)];

export function choiceScore({ errors, ms }) {
    const s = ms / 1000;
    const time = s < 3 ? 0 : s < 6 ? 10 : s < 10 ? 15 : s <= 15 ? 25 : 40;
    return clampScore(100 - byCount([0, 20, 35, 60], errors) - time);
}

// ms = زمان صرف‌شده برای همین جفت (از جفت درست قبلی)
export function matchScore({ errors, ms }) {
    const s = ms / 1000;
    const time = s < 2 ? 0 : s < 4 ? 10 : s <= 8 ? 15 : 20;
    return clampScore(100 - byCount([0, 20, 35, 60], errors) - time);
}

export function scrambleScore({ errors, hints, ms, length }) {
    const ratio = ms / 1000 / (2 + length * 0.4);
    const time = ratio <= 1 ? 0 : ratio <= 1.5 ? 5 : ratio <= 2 ? 10 : ratio <= 3 ? 15 : 20;
    return clampScore(100 - byCount([0, 20, 40, 60], errors) - byCount([0, 25, 40, 60], hints) - time);
}

// delayMs = از نمایش کارت تا شروع صحبت (اولین بار)
export function speakScore({ errors, hints, delayMs = 0 }) {
    const s = delayMs / 1000;
    const delay = s > 6 ? 10 : s >= 3 ? 5 : 0;
    return clampScore(100 - errors * 20 - (hints > 0 ? 35 : 0) - delay);
}

// آزمون‌های جمله: غلط = ۰ ، درست بعد از اشتباه/راهنما = ۵۰ ، درست در بار اول = ۱۰۰
export const scoreOf = (correct, missed = false) => (!correct ? 0 : missed ? 50 : 100);
