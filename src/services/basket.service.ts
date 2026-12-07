import { withVariantPricing } from '@/helpers/productPricing';
import type { ProductResult } from '@relewise/client';
import { computed, reactive } from 'vue';

export interface ILineItem {
    product: ProductResult;
    quantity: number;
}

export function lineTotal({ product, quantity }: ILineItem): number | null {
    return product.salesPrice == null ? null : product.salesPrice * quantity;
}

export interface IBasket {
    lineItems: ILineItem[];
    pricingContext?: string;
}

interface IBasketState {
    model: IBasket;
}

class BasketService {
    private state = reactive<IBasketState>({
        model: { lineItems: [] },
    });

    constructor() {
        const storedBasket = localStorage.getItem('basket');
        if (storedBasket !== null) {
            const basket = JSON.parse(storedBasket) as IBasket;
            // Stored rows may predate variant pricing. Reuse any SKU price available in their saved data.
            this.state.model = {
                ...basket,
                lineItems: basket.pricingContext ? basket.lineItems : basket.lineItems.map(item => ({ ...item, product: withVariantPricing(item.product) })),
            };
        }
    }

    usePricingContext(pricingContext?: string) {
        if (this.state.model.pricingContext === pricingContext) return;
        this.state.model = { pricingContext, lineItems: [] };
        this.basketModified();
    }

    get model() {
        return computed(() => this.state.model);
    }

    get lineItemsCount() {
        return computed(() => this.state.model.lineItems.length);
    }

    get itemsCount() {
        return computed(() => this.state.model.lineItems
            .reduce((sum, item) => sum + item.quantity, 0));
    }

    get subtotal() {
        return computed(() => {
            let subtotal = 0;
            for (const item of this.state.model.lineItems) {
                const total = lineTotal(item);
                // A partial sum would present an unpriced item as free.
                if (total == null) return null;
                subtotal += total;
            }
            return subtotal;
        });
    }

    get hasItems() {
        return computed(() => this.state.model.lineItems.length > 0);
    }

    async addProduct({ product, quantityDelta }: { product: ProductResult, quantityDelta: number }) {
        const { pricingContext } = this.state.model;
        if (pricingContext && quantityDelta > 0 && product.salesPrice == null) return;
        const productIndex = this.state.model.lineItems.findIndex(x => x.product.productId === product.productId
            && x.product.variant?.variantId === product.variant?.variantId);

        if (productIndex > -1) {
            const lineItem = this.state.model.lineItems[productIndex]!;
            // A regular-price result with only parent data must not replace a known SKU price.
            const updateVariantPrice = product.variant?.variantId
                && (product.variant.salesPrice != null || lineItem.product.variant?.salesPrice == null);
            lineItem.quantity = lineItem.quantity + quantityDelta;
            if (lineItem.quantity <= 0) {
                this.state.model.lineItems.splice(productIndex, 1);
            }
            else if (quantityDelta > 0 && product.salesPrice != null && (pricingContext || updateVariantPrice)) {
                lineItem.product = product;
            }
        } else {
            this.model.value.lineItems.push({ product, quantity: quantityDelta });
        }

        this.basketModified();
    }

    async remove(lineItem: ILineItem) {
        this.state.model.lineItems.splice(this.state.model.lineItems.indexOf(lineItem), 1);
        this.basketModified();
    }

    async clear() {
        this.state.model.lineItems = [];
        this.basketModified();
    }

    private basketModified() {
        localStorage.setItem('basket', JSON.stringify(this.model.value));
    }
}

export default new BasketService();
