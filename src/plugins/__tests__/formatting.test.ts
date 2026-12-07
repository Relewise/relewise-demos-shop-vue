import { beforeEach, describe, expect, it, vi } from 'vitest';
import contextStore from '@/stores/context.store';
import { formatPrice } from '../formatting';
import basket, { lineTotal } from '@/services/basket.service';

vi.mock('@/stores/context.store', () => ({
    default: { context: { value: { b2bPricing: false } }, language: { value: 'da' }, currencyCode: { value: 'DKK' } },
}));

describe('displaying missing and zero prices', () => {
    beforeEach(async() => {
        contextStore.context.value.b2bPricing = false;
        await basket.clear();
    });

    it('keeps missing values blank in either mode and displays an explicit contract zero', () => {
        expect(formatPrice(0)).toBe('');
        for (const enabled of [false, true]) {
            contextStore.context.value.b2bPricing = enabled;
            for (const missing of [undefined, null, '', ' ']) expect(formatPrice(missing)).toBe('');
        }
        expect(formatPrice(0)).toBe(new Intl.NumberFormat('da', { style: 'currency', currency: 'DKK' }).format(0));
    });

    it('leaves the total unknown when a line is missing a price and preserves a zero total', async() => {
        await basket.addProduct({ product: { rank: 1, productId: 'sample', salesPrice: 0 }, quantityDelta: 2 });
        expect(basket.subtotal.value).toBe(0);
        await basket.addProduct({ product: { rank: 1, productId: 'paid', salesPrice: 125 }, quantityDelta: 1 });
        expect(basket.subtotal.value).toBe(125);
        await basket.addProduct({ product: { rank: 1, productId: 'unpriced' }, quantityDelta: 1 });
        expect(lineTotal(basket.model.value.lineItems[2]!)).toBeNull();
        expect(basket.subtotal.value).toBeNull();
    });
});
