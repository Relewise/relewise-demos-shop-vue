import { withContractPricing } from '@/helpers/contractPricing';
import { withVariantPricing } from '@/helpers/productPricing';
import contextStore from '@/stores/context.store';
import { findImage } from '@/helpers/imageHelper';
import { formatPrice } from '@/plugins/formatting';
import type { ProductResult } from '@relewise/client';
import type { ProductTemplateExtensions } from '@relewise/web-components';

export const WebComponentProductTemplate = (
    rawProduct: ProductResult,
    { html }: ProductTemplateExtensions,
    placeholder?: string,
) => {
    const pricing = contextStore.pricingContext;
    const product = pricing ? withContractPricing(rawProduct, pricing) : withVariantPricing(rawProduct);
    if (pricing && product.salesPrice == null) return html``;
    const displayName = product.displayName?.trim() || product.productId;
    const price = formatPrice(product.salesPrice);
    const originalPrice = price && product.listPrice != null && product.salesPrice != null && product.listPrice > product.salesPrice
        ? formatPrice(product.listPrice)
        : '';

    let path = `/product/${product.productId}`;

    if (product.variant?.variantId) {
        path += `/variant/${product.variant.variantId}`;
    }

    return html`
        <style>
            a {
                width: 100%;
                box-sizing: border-box;
                padding: 8px;
                text-decoration: none;
                color: inherit;
            }

             a:hover {
                color: var(--color-brand-700, #1A44BD);
            }

            img {
                max-width: 100%;
                height: auto;
                display: block;
                vertical-align: middle;
            }

            .product-link {
                display: flex;
                flex-direction: column;
                height: 100%;
                overflow: hidden;
                position: relative;
                background-color: #fff;
                text-align: left;
            }

            .image-container {
                display: flex; 
                overflow: hidden; 
                position: relative; 
                justify-content: center; 
                height: clamp(9rem, 23vw, 17.1875rem);
            }
            .image-container:after {
                height: clamp(9rem, 23vw, 17.1875rem);
                background-image: radial-gradient(ellipse, #bcb6b300, hsla(20, 6%, 72%, .125) 70%);
                bottom: 0;
                content: "";
                left: 0;
                position: absolute;
                right: 0;
                top: 0;}

            .image {
                object-fit: contain;
            }

            app-image-with-fallback {
                display: contents;
            }

            .image-placeholder {
                width: 100%;
                height: 100%;
                color: #cbd5e1;
            }

            .on-sale {
                position: absolute; 
                top: 0; 
                left: 0; 
                padding-left: 0.5rem;
                padding-right: 0.5rem; 
                margin: 0.5rem; 
                border-radius: 9999px; 
                font-size: 0.875rem;
                line-height: 1.25rem; 
                font-weight: 500; 
                text-align: center; 
                color: #7f1d1d; 
                background-color: #fecaca; 
            }

             .sold-out {
                position: absolute; 
                top: 0; 
                left: 0; 
                padding-left: 0.5rem;
                padding-right: 0.5rem; 
                margin: 0.5rem; 
                border-radius: 9999px; 
                font-size: 0.875rem;
                line-height: 1.25rem; 
                font-weight: 500; 
                text-align: center; 
                color: #fff; 
                background-color: #000; 
            }

            .brand {
                margin-top: 0.5rem;
                height: 1.25rem;
                line-height: 1.25rem;
                color: #71717a;
                font-size: 0.875rem;
                white-space: nowrap;
                overflow: hidden;
                text-overflow: ellipsis;
            }

            .display-name {
                margin: 0;
                font-weight: 600;
                letter-spacing: -0.025em;
                line-height: 1.25rem;
                font-size: 18px;
                display: -webkit-box;
                -webkit-box-orient: vertical;
                -webkit-line-clamp: 2;
                overflow: hidden;
            }

            .price-container {
                display: flex;
                flex-wrap: wrap;
                align-items: baseline;
                gap: 0.25rem;
                margin-top: auto;
                padding-top: 0.5rem;
            }

            .sales-price {
                color: #000;
                font-size: 1.125rem;
                line-height: 1.5rem;
                font-weight: 600;
            }

            .list-price {
                line-height: 1.25rem;
                text-decoration: line-through; 
            }
        </style>
        <a href="${path}" class="product-link">
            <app-product-favorite-button floating .product=${product}></app-product-favorite-button>
            <div class="image-container">
                <app-image-with-fallback
                    .src=${findImage(product)}
                    .fallback=${placeholder}
                    .alt=${displayName}
                    image-class="image"
                    placeholder-class="image-placeholder"
                ></app-image-with-fallback>
                ${originalPrice ? html`<span class="on-sale">ON SALE</span>` : html``}
                ${product.data && product.data.SoldOut && product.data.SoldOut.value === 'true' ? html`<span class="sold-out">SOLD OUT</span>` : html``}
            </div>
            <span class="brand">${product.brand?.displayName ?? ''}</span>
            <h5 class="display-name">${displayName}</h5>
            ${price ? html`
                <div class="price-container">
                    <span class="sales-price">${price}</span>
                    ${originalPrice ? html`<span class="list-price">${originalPrice}</span>` : ''}
                </div>
            ` : ''}
        </a>
    `;
};
