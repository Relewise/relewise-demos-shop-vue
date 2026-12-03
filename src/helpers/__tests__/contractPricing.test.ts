import { DataValueFactory as value, type ProductResult } from '@relewise/client';
import { describe, expect, it } from 'vitest';
import { contractAmount, priceScopeIds, withContractPricing } from '../contractPricing';
import { keyValuesFromDataRecord, keyValueArrayToDataRecord } from '../keyValueMetadata';
import basket from '@/services/basket.service';

const context = { accessibleScopeIds: ['default', 'buyer'], currency: 'DKK', nowUnixMs: 1000 };
function price(scope: string, amount: number, currency = 'DKK', from = 1000, to = 1000) {
    return {
        ScopeId: value.string(scope), Amount: value.number(amount), Currency: value.string(currency),
        Source: value.string('PriceList'), DateFrom: value.number(from), DateTo: value.number(to),
    };
}
const product: ProductResult = {
    rank: 1, productId: 'wrench', salesPrice: 100, listPrice: 110,
    variant: { rank: 1, variantId: 'blue', salesPrice: 77 },
    data: { Prices: value.objectCollection([
        price('default', 100), price('buyer', 80), price('buyer', 15, 'EUR'),
        price('buyer', 10, 'DKK', 0, 999), price('buyer', 20, 'DKK', 1001, 2000), price('other', 5),
    ]) },
};

describe('product-level contract pricing', () => {
    it('combines direct, selected company and ancestor scopes, even with cyclic parents', () => {
        const a = { id: 'a', parent: { id: 'parent' }, data: { PriceListIds: value.string('["buyer"]') } };
        const parent = { id: 'parent', parent: { id: 'a' }, data: { PriceListIds: value.stringCollection(['parent-price']) } };
        const b = { id: 'b', data: { PriceListIds: value.string('["other"]') } };
        const user = { companyIds: ['a', 'b'], data: { AgreedOrderScopeIds: value.stringCollection(['direct']) } };
        expect(priceScopeIds(user, a, [a, b, parent])).toEqual(['default', 'direct', 'buyer', 'parent-price']);
        expect(priceScopeIds(user, undefined, [a, b])).toEqual(['default', 'direct']);
    });

    it('preserves imported scope lists when editing company settings', () => {
        const data = keyValueArrayToDataRecord(keyValuesFromDataRecord({
            PriceListIds: value.stringCollection(['Buyer', 'Partner']),
        }));
        expect(priceScopeIds(undefined, { id: 'a', data }, [])).toEqual(['default', 'Buyer', 'Partner']);
    });

    it('uses the cheapest active product amount at inclusive bounds and allows zero', () => {
        expect(withContractPricing(product, context)).toMatchObject({ salesPrice: 80, listPrice: 80 });
        expect(withContractPricing(product)).toBe(product);
        expect(contractAmount({ ...product, data: { Prices: value.objectCollection([price('buyer', 0)]) } }, context)).toBe(0);
        expect(contractAmount(product, { ...context, currency: 'GBP' })).toBeNull();
    });

    it('uses the displayed contract price for additions and quantity changes, and clears stale lines', async() => {
        basket.usePricingContext('company-a');
        const displayed = withContractPricing(product, context);
        // The basket only needs the resolved unit price, even when the variant carries its own price.
        await basket.addProduct({ product: { ...displayed, data: {} }, quantityDelta: 1 });
        await basket.addProduct({ product: basket.model.value.lineItems[0]!.product, quantityDelta: 1 });
        expect(basket.subtotal.value).toBe(160);
        const stored = JSON.parse(localStorage.getItem('basket')!);
        expect(stored.lineItems[0].product.salesPrice).toBe(80);
        basket.usePricingContext('company-a');
        expect(basket.itemsCount.value).toBe(2);
        basket.usePricingContext('company-b');
        expect(basket.itemsCount.value).toBe(0);
        const unavailable = withContractPricing(product, { ...context, currency: 'GBP' });
        await basket.addProduct({ product: unavailable, quantityDelta: 1 });
        expect(basket.itemsCount.value).toBe(0);
        basket.usePricingContext();
    });
});
