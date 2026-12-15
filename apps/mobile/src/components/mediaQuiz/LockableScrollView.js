import React, { forwardRef, useImperativeHandle, useState } from 'react';
import { ScrollView } from 'react-native';

/**
 * ScrollView که از بیرون قفل می‌شود (ref.setLocked(true)) تا هنگام درگ‌کردن کلمه‌ها اسکرول نشود.
 * state فقط داخل همین wrapper است و children همان المان‌های قبلی‌اند، پس محتوا دوباره رندر نمی‌شود.
 */
const LockableScrollView = forwardRef(function LockableScrollView({ children, ...props }, ref) {
    const [locked, setLocked] = useState(false);
    useImperativeHandle(ref, () => ({ setLocked }), []);
    return (
        <ScrollView {...props} scrollEnabled={!locked}>
            {children}
        </ScrollView>
    );
});

export default LockableScrollView;