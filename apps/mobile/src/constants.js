// امتیاز آزمون‌های واژه
export const WORD_TEST = {
    choice: 'q1',
    match: 'q2',
    scramble: 'q3',
    speak: 'q4',
};

export const WORD_TEST_WEIGHTS = {
    q1: 4,
    q2: 4,
    q3: 7,
    q4: 10,
};

export const PHRASE_TEST = {
    listening: 'q1',
    speaking: 'q2',
};

export const PHRASE_TEST_WEIGHT = {
    q1: 7,
    q2: 10,
};

export const BOX_SCORE_WEIGHT = {
    1: 0,
    2: 33.33,
    3: 60,
    4: 80,
    5: 93.33,
    6: 100,
};

// سهم هر بخش در امتیاز کلمه و امتیاز مدیا/منبع
export const WORD_SCORE_PARTS = { box: 0.6, tests: 0.4 };
export const CONTENT_SCORE_PARTS = { phrases: 0.6, words: 0.4 };
export const POINTS_PER_VIEW = 3;