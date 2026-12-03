import type { PricingContext } from './contractPricing';
import {
    DataValueFactory,
    type DataObjectFilterConditionBuilder,
    type FacetBuilder,
    type FilterBuilder,
    type ProductSortingBuilder,
} from '@relewise/client';

const PRICES_KEY = 'Prices';
const AMOUNT_KEY = 'Amount';
const PRICE_SOURCES = ['PriceList', 'AgreedOrder'];

export function addScopedPriceEligibilityFilter(filterBuilder: FilterBuilder, context: PricingContext | undefined) {
    if (!context) {
        return;
    }

    filterBuilder.addProductDataFilter(PRICES_KEY, conditions => conditions.addDataObjectCondition(
        objectConditions => addEligiblePriceConditions(objectConditions, context),
    ));
}

export function addBestPriceFacet(
    facetBuilder: FacetBuilder,
    filters: Record<string, string | string[]>,
    context: PricingContext,
) {
    const lower = getPriceBound(filters.price, 0);
    const upper = getPriceBound(filters.price, 1);

    facetBuilder.addProductDataObjectFacet(
        PRICES_KEY,
        'Product',
        builder => builder.addNumberRangeFacet(AMOUNT_KEY, lower, upper),
        { conditions: builder => addBestPriceConditions(builder, context) },
    );
}

export function sortByBestPrice(
    sortingBuilder: ProductSortingBuilder,
    order: 'Ascending' | 'Descending',
    context: PricingContext | undefined,
) {
    if (!context) {
        sortingBuilder.sortByProductAttribute('SalesPrice', order);
        return;
    }

    sortingBuilder.sortByProductDataObject(
        'Product',
        order,
        valueSelector => valueSelector.select(PRICES_KEY, {
            filter: { conditions: builder => addBestPriceConditions(builder, context) },
            childSelector: childSelector => childSelector.select(AMOUNT_KEY),
        }),
        thenBy => thenBy.sortByProductRelevance(),
        'Numerical',
    );
}

function addBestPriceConditions(builder: DataObjectFilterConditionBuilder, context: PricingContext) {
    addEligiblePriceConditions(builder, context)
        .addMinByCondition(AMOUNT_KEY);
}

function addEligiblePriceConditions(builder: DataObjectFilterConditionBuilder, context: PricingContext) {
    builder
        .addEqualsCondition('ScopeId', DataValueFactory.stringCollection(context.accessibleScopeIds))
        .addEqualsCondition('Source', DataValueFactory.stringCollection(PRICE_SOURCES))
        .addEqualsCondition('Currency', DataValueFactory.string(context.currency))
        .addLessThanCondition('DateFrom', context.nowUnixMs + 1)
        .addGreaterThanCondition('DateTo', context.nowUnixMs - 1);

    return builder;
}

function getPriceBound(value: string | string[] | undefined, index: number) {
    if (!Array.isArray(value)) {
        return undefined;
    }

    const bound = Number(value[index]);
    return Number.isFinite(bound) ? bound : undefined;
}
