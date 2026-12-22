/**
 * نگهداری پیشرفت در حافظه با همان ساختار ذخیره‌سازی (تقسیم‌شده بر اساس منبع).
 * منطق خالص است و به AsyncStorage وابسته نیست.
 *
 * هر واژه/عبارت فقط در «یک» منبع ذخیره می‌شود (منبع خانه)؛ پس واژه مشترک بین چند منبع
 * یک وضعیت واحد دارد و کاربر آن را دو بار یاد نمی‌گیرد.
 */
export const UNKNOWN_SOURCE = 0; // وقتی منبع واژه هنوز معلوم نیست

const FIELD = { word: 'word_stat', phrase: 'phrase_stat' };
const emptySource = () => ({ word_stat: {}, phrase_stat: {} });

export function createProgressStore(sources = {}) {
    const home = { word: new Map(), phrase: new Map() }; // id → sourceId
    const dirty = new Set(); // منبع‌هایی که باید دوباره ذخیره شوند

    const get = (type, id) => {
        const sid = home[type].get(Number(id));
        return sid === undefined ? undefined : sources[sid]?.[FIELD[type]][id];
    };

    const set = (type, id, stat, sourceId) => {
        const key = Number(id);
        const prev = home[type].get(key);
        const sid = Number(sourceId ?? prev ?? UNKNOWN_SOURCE);
        if (prev !== undefined && prev !== sid) {
            delete sources[prev][FIELD[type]][key];
            dirty.add(prev);
        }
        (sources[sid] ??= emptySource())[FIELD[type]][key] = stat;
        home[type].set(key, sid);
        dirty.add(sid);
    };

    // ساخت ایندکس؛ اگر موردی در دو منبع بود، نسخه جدیدتر (u بزرگ‌تر) می‌ماند
    for (const [sid, data] of Object.entries(sources)) {
        for (const type of Object.keys(FIELD)) {
            for (const [id, stat] of Object.entries(data[FIELD[type]])) {
                const other = get(type, id);
                if (other && other.u >= stat.u) {
                    delete data[FIELD[type]][id];
                    dirty.add(Number(sid));
                    continue;
                }
                if (other) {
                    const otherSid = home[type].get(Number(id));
                    delete sources[otherSid][FIELD[type]][id];
                    dirty.add(otherSid);
                }
                home[type].set(Number(id), Number(sid));
            }
        }
    }

    return {
        get,
        set,
        sourceOf: (type, id) => home[type].get(Number(id)),
        ids: (type) => [...home[type].keys()],
        // منبع‌های تغییرکرده برای ذخیره
        flush() {
            const out = [...dirty].map((sid) => [sid, sources[sid] ?? emptySource()]);
            dirty.clear();
            return out;
        },
    };
}
