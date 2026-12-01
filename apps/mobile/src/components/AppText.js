import React from 'react';
import {Text as NativeText} from 'react-native';

const PERSIAN_RE = /[\u0600-\u06FF\u0750-\u077F\u08A0-\u08FF\uFB50-\uFDFF\uFE70-\uFEFF]/;

function containsPersian(value) {
    if (typeof value === 'string' || typeof value === 'number') {
        return PERSIAN_RE.test(String(value));
    }
    if (Array.isArray(value)) return value.some(containsPersian);
    if (React.isValidElement(value)) return containsPersian(value.props.children);
    return false;
}

export default function AppText({style, children, ...props}) {
    const fontFamily = containsPersian(children) ? 'IranYekan' : 'Questrial';

    return (
        <NativeText {...props} style={[{fontFamily}, style]}>
            {children}
        </NativeText>
    );
}
