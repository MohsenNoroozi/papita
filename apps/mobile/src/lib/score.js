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

// غلط = ۰ ، درست بعد از اشتباه/راهنما = ۵۰ ، درست در بار اول = ۱۰۰
export const scoreOf = (correct, missed = false) => (!correct ? 0 : missed ? 50 : 100);
