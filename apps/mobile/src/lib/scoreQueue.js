/**
 * صف امتیازها با debounce.
 * push فقط یک مقدار را در Map می‌گذارد (بدون I/O و بدون رندر)؛ برای هر فیلد بیشترین مقدار می‌ماند.
 * onFlush(items) => false یعنی هنوز آماده نیستیم؛ موارد در صف می‌مانند.
 * resetOnPush=true: هر push تایمر را از نو شروع می‌کند (debounce).
 * resetOnPush=false: تایمر از اولین push حساب می‌شود؛ حتی با push پیوسته هر delay یک‌بار ذخیره می‌شود.
 */
export function createScoreQueue(onFlush, delay = 500, resetOnPush = true) {
    const items = new Map(); // 'type:id:field' → { type, sourceId, id, field, value }
    let timer = null;

    const cancel = () => {
        clearTimeout(timer);
        timer = null;
    };

    const schedule = () => {
        if (resetOnPush) cancel();
        timer ??= setTimeout(flush, delay);
    };

    function flush() {
        cancel();
        if (items.size === 0) return;
        const batch = [...items.values()];
        items.clear();
        try {
            if (onFlush(batch) === false) {
                batch.forEach(add);
                schedule();
            }
        } catch (e) {
            console.warn('score save failed', e);
        }
    }

    function add(item) {
        const key = `${item.type}:${item.id}:${item.field}`;
        const queued = items.get(key);
        if (!queued || item.value > queued.value) items.set(key, item);
    }

    return {
        push(item) {
            add(item);
            schedule();
        },
        peek: (type, id, field) => items.get(`${type}:${id}:${field}`)?.value,
        flush,
        clear() {
            cancel();
            items.clear();
        },
    };
}