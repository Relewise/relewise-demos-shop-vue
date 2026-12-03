import { withVariantPricing } from '@/helpers/productPricing';
import type { ProductResult } from '@relewise/client';
import { computed, reactive } from 'vue';
import { withContractPricing, type PricingContext } from '@/helpers/contractPricing';

export interface ILineItem {
    product: ProductResult;
    quantity: number;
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
        return computed(() => this.state.model.lineItems
            .reduce((sum, item) => sum + (item.product.salesPrice ?? 0) * item.quantity, 0));
    }

    get hasItems() {
        return computed(() => this.state.model.lineItems.length > 0);
    }

    async addProduct({ product, quantityDelta, pricing }: { product: ProductResult, quantityDelta: number, pricing?: PricingContext }) {
        const pricedProduct = pricing ? withContractPricing(product, pricing) : withVariantPricing(product);
        if (pricing && pricedProduct.salesPrice == null && quantityDelta > 0) return false;
        const productIndex = this.state.model.lineItems.findIndex(x => x.product.productId === product.productId
            && x.product.variant?.variantId === product.variant?.variantId);

        if (productIndex > -1) {
            const lineItem = this.state.model.lineItems[productIndex]!;
            lineItem.quantity = lineItem.quantity + quantityDelta;
            if (lineItem.quantity <= 0) {
                this.state.model.lineItems.splice(productIndex, 1);
            }
            else if (pricing && quantityDelta > 0) {
                lineItem.product = pricedProduct;
            }
            else if (!pricing && quantityDelta > 0 && product.variant?.variantId && pricedProduct.salesPrice != null
                && (product.variant.salesPrice != null || lineItem.product.variant?.salesPrice == null)) {
                // A later result can supply a SKU price that was missing when this line was added.
                // Keep a known SKU price when the later result only carries product-level prices.
                lineItem.product = pricedProduct;
            }
        } else {
            this.model.value.lineItems.push({ product: pricedProduct, quantity: quantityDelta });
        }

        this.basketModified();
        return true;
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
