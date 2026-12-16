import { describe, expect, it, vi } from 'vitest';
import { html, render } from 'lit';
import type { ProductResult } from '@relewise/client';
import type { ProductTemplateExtensions } from '@relewise/web-components';
import { WebComponentProductTemplate } from '../WebComponentProductTemplate';

vi.mock('@/stores/context.store', () => ({
    default: { context: { value: {} }, language: { value: 'en-US' }, currencyCode: { value: 'USD' } },
}));

function card(fields: Partial<ProductResult>) {
    const container = document.createElement('div');
    render(WebComponentProductTemplate({ rank: 1, productId: 'sample', ...fields }, { html } as ProductTemplateExtensions), container);
    return container;
}

describe('recommendation cards', () => {
    it('keeps the brand line and omits unavailable prices and discounts', () => {
        const tile = card({ listPrice: 20 });
        expect(tile.querySelector('.brand')?.textContent).toBe('');
        expect(tile.querySelector('.display-name')?.textContent).toBe('sample');
        expect(tile.querySelector('.price-container, .on-sale')).toBeNull();
    });

    it('displays the selected variant price and discount', () => {
        const tile = card({ variant: { rank: 1, variantId: 'blue', salesPrice: 10, listPrice: 15 } });
        expect(tile.querySelector('.sales-price')?.textContent).toBe('$10.00');
        expect(tile.querySelector('.list-price')?.textContent).toBe('$15.00');
        expect(tile.querySelector('.on-sale')).toBeTruthy();
    });
});
