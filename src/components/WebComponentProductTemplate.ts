import { withContractPricing } from '@/helpers/contractPricing';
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
    const product = withContractPricing(rawProduct, pricing);
    if (pricing && product.salesPrice == null) return html``;
    let path = `/product/${product.productId}`;

    if (product.variant?.variantId) {
        path += `/variant/${product.variant.variantId}`;
    }

    return html`
        <style>
            a {
                width: 250px;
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
                overflow: hidden; 
                position: relative; 

                flex-direction: column; 
                background-color: #ffffff; 
            }

            .image-container {
                display: flex; 
                overflow: hidden; 
                position: relative; 
                justify-content: center; 
                height: 275px;
            }
            .image-container:after {
                height: 275px;
                background-image: radial-gradient(ellipse, #bcb6b300, hsla(20, 6%, 72%, .125) 70%);
                bottom: 0;
                content: "";
                left: 0;
                position: absolute;
                right: 0;
                top: 0;}

            .image {
                object-fit: cover;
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

            .padding {
                margin-top: 0.25rem; 
            }

            .text-left {
                text-align: left;
            }

            .brand {
                color: #71717a;
                font-size: 0.875rem;
                line-height: 1.25rem; 
            }

            .display-name {
                height: 43px; 
                font-weight: 600; 
                letter-spacing: -0.025em; 
                line-height: 1.25rem; 
                font-size: 18px;
                margin-top: 0.0rem;
                margin-bottom: 0;
                text-overflow: ellipsis;
                overflow: hidden;
            }

            .price-container {
                display: flex; 
                margin-top: 0; 
                justify-content: space-between; 
                align-items: center; 
            }

            .sales-price {
                color: #000;
                margin-right: 0.25rem; 
                font-size: 1.125rem;
                line-height: 1.75rem; 
                font-weight: 600; 
                line-height: 1; 
            }
            
            .list-price {
                text-decoration: line-through; 
            }
        </style>
        <a href="${path}" class="product-link">
            <app-product-favorite-button floating .product=${product}></app-product-favorite-button>
            <div class="image-container">
                <app-image-with-fallback
                    .src=${findImage(product)}
                    .fallback=${placeholder}
                    .alt=${product.displayName ?? ''}
                    image-class="image"
                    placeholder-class="image-placeholder"
                ></app-image-with-fallback>
                ${product.salesPrice !== product.listPrice && product.listPrice !== null && product.listPrice !== undefined ? html`<span class="on-sale">ON SALE</span>` : html``}
                ${product.data && product.data.SoldOut && product.data.SoldOut.value === 'true' ? html`<span class="sold-out">SOLD OUT</span>` : html``}
            </div>
            <div class="padding">
                <div class="text-left">
                    ${product.brand ? html`<span class="brand">${product.brand.displayName}</span>` : ''}
                    <h5 class="display-name">
                        ${product.displayName}
                    </h5>
                </div>
                <div class="price-container">
                    <p>
                        <span class="sales-price">${formatPrice(product.salesPrice)}</span>
                        ${product.salesPrice !== product.listPrice && product.listPrice !== null && product.listPrice !== undefined ? html`<span class="list-price">${formatPrice(product.listPrice)}</span>` : ''}
                    </p>
                </div>
            </div>
        </a>
    `;
};
