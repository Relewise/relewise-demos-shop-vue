import { mount, RouterLinkStub } from '@vue/test-utils';
import { nextTick } from 'vue';
import { expect, it, vi } from 'vitest';
import Cart from '@/views/Cart.vue';
import basket from '@/services/basket.service';
import contextStore from '@/stores/context.store';

vi.mock('@/router', () => ({ default: {} }));
vi.mock('@/services/tracking.service', () => ({ default: {} }));
vi.mock('@/stores/context.store', async() => {
    const { ref } = await import('vue');
    return { default: {
        user: ref({ classifications: { channel: 'B2B' } }),
        context: ref({ B2bRecommendations: false }),
        tracking: ref({ enabled: false }),
        defaultSettings: { displayedAtLocation: 'Cart' },
        numberOfProductsToRecommend: 8,
    } };
});

it('uses native cart sliders and reconnects only when the set of products changes', async() => {
    const view = mount(Cart, {
        global: {
            stubs: { RouterLink: RouterLinkStub, Image: true, Breadcrumb: true },
            mocks: { $format: String },
        },
    });
    const items = basket.model.value.lineItems;
    try {
        const row = () => view.get('[slider][slider-controls][slider-markers]');
        expect(row().element.localName).toBe('relewise-personal-products');
        expect(row().get('[slot="before-results"]').text()).toBe('Recommended for you');
        items.push({ product: { productId: 'a', rank: 1 }, quantity: 1 });
        await nextTick();
        const purchased = row().element;
        expect(purchased.localName).toBe('relewise-purchased-with-multiple-products');
        expect(row().get('product-and-variant-id').attributes('product-id')).toBe('a');
        items[0]!.quantity++;
        await nextTick();
        expect(row().element).toBe(purchased);
        items.push({ product: { productId: 'b', rank: 2 }, quantity: 1 });
        await nextTick();
        expect(row().element).not.toBe(purchased);
        expect(row().findAll('product-and-variant-id')).toHaveLength(2);
        contextStore.context.value.B2bRecommendations = true;
        await nextTick();
        expect(row().element.localName).toBe('relewise-popular-products');
        expect(row().attributes('target')).toBe('cart-b2b');
        expect(row().get('[slot="before-results"]').text()).toBe('People also buy');
    } finally {
        view.unmount();
        items.length = 0;
        contextStore.context.value.B2bRecommendations = false;
    }
});
