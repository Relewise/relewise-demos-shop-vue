import contextStore from '@/stores/context.store';

type Price = string | number | null | undefined;

export function hasDisplayPrice(value: Price): boolean {
    if (value == null || (typeof value === 'string' && value.trim() === '')) return false;
    // Regular demos hide zero placeholders. A resolved contract can explicitly price a product at zero.
    return Number(value) !== 0 || contextStore.context.value?.b2bPricing === true;
}

export function formatPrice(value: Price): string {
    if (!hasDisplayPrice(value)) return '';

    try {
        return new Intl.NumberFormat(contextStore.language.value, {
            style: 'currency',
            currency: contextStore.currencyCode.value,
        }).format(Number(value));
    }
    catch {
        console.warn(`Could not format price using the currency: '${contextStore.currencyCode.value}'`);
        return String(value);
    }
}

export default {
    install: (app: any) => {
        app.config.globalProperties.$format = formatPrice;
    },
};
