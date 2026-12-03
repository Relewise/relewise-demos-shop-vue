import type { Company, DataValue, ProductResult, User } from '@relewise/client';

// Shared data model and eligibility rules from Demo Shop PR #160.
const defaultPriceScope = 'default';
export const priceScopeKeys = ['PriceListIds', 'AgreedOrderScopeIds'];

export interface PricingContext {
    accessibleScopeIds: string[];
    currency: string;
    nowUnixMs: number;
}

export function priceScopeIds(user: User | undefined, selected: Company | undefined, companies: Company[]) {
    const ids = new Map<string, string>([[defaultPriceScope, defaultPriceScope]]);
    function include(data?: Record<string, DataValue> | null) {
        for (const key of priceScopeKeys) {
            for (const id of readStringList(data?.[key])) ids.set(id.toLowerCase(), id);
        }
    }

    include(user?.data);
    // A user may buy for several companies. Only the active company and its ancestors grant prices.
    const visited = new Set<string>();
    let company = selected;
    while (company && !visited.has(company.id.toLowerCase())) {
        visited.add(company.id.toLowerCase());
        include(company.data);
        const parentId = company.parent?.id?.toLowerCase();
        company = parentId ? companies.find(candidate => candidate.id.toLowerCase() === parentId) : undefined;
    }
    return [...ids.values()];
}

export function contractAmount(product: ProductResult, context: PricingContext): number | null {
    const scopes = new Set(context.accessibleScopeIds.map(id => id.toLowerCase()));
    let best: number | null = null;
    for (const row of readObjectList(product.data?.Prices)) {
        const price = parsePrice(row);
        if (price && scopes.has(price.scopeId.toLowerCase())
            && price.currency.toLowerCase() === context.currency.toLowerCase()
            && price.dateFromUnixMs <= context.nowUnixMs && context.nowUnixMs <= price.dateToUnixMs
            && (best === null || price.amount < best)) {
            best = price.amount;
        }
    }
    return best;
}

export function withContractPricing(product: ProductResult, context?: PricingContext): ProductResult {
    if (!context) return product;
    const amount = contractAmount(product, context);
    return { ...product, salesPrice: amount, listPrice: amount };
}

function parsePrice(value: unknown) {
    if (!value || typeof value !== 'object') {
        return null;
    }

    const data = (value as { data?: Record<string, DataValue> }).data;
    if (!data) {
        return null;
    }

    const scopeId = readString(data.ScopeId);
    const source = readPriceSource(data.Source);
    const amount = readNumber(data.Amount);
    const currency = readString(data.Currency);
    const dateFromUnixMs = readNumber(data.DateFrom);
    const dateToUnixMs = readNumber(data.DateTo);

    if (!scopeId || !source || amount === null || !currency || dateFromUnixMs === null || dateToUnixMs === null) {
        return null;
    }

    return {
        amount,
        currency,
        scopeId,
        dateFromUnixMs,
        dateToUnixMs,
        source,
    };
}

function readPriceSource(dataValue: DataValue | undefined) {
    const source = readString(dataValue);
    return source === 'PriceList' || source === 'AgreedOrder' ? source : null;
}

function readString(dataValue: DataValue | undefined) {
    return dataValue?.type === 'String' && typeof dataValue.value === 'string'
        ? dataValue.value.trim()
        : '';
}

function readNumber(dataValue: DataValue | undefined) {
    return dataValue?.type === 'Double' && typeof dataValue.value === 'number' && Number.isFinite(dataValue.value)
        ? dataValue.value
        : null;
}

export function readStringList(dataValue: DataValue | undefined) {
    if (!dataValue || (dataValue.type !== 'String' && dataValue.type !== 'StringList')) {
        return [];
    }

    const values = dataValue.type === 'StringList'
        ? getWrappedCollection(dataValue.value)
        : parseStringArray(dataValue.value);

    return (values ?? [])
        .filter((value): value is string => typeof value === 'string')
        .map((value) => value.trim())
        .filter(Boolean);
}

function parseStringArray(value: unknown): unknown[] | null {
    if (Array.isArray(value)) {
        return value;
    }

    if (typeof value !== 'string') {
        return null;
    }

    try {
        const parsedValue = JSON.parse(value) as unknown;
        return Array.isArray(parsedValue) ? parsedValue : null;
    } catch {
        return null;
    }
}

function readObjectList(dataValue: DataValue | undefined) {
    return dataValue?.type === 'ObjectList' ? getWrappedCollection(dataValue.value) ?? [] : [];
}

function getWrappedCollection(value: unknown): unknown[] | null {
    if (!value || typeof value !== 'object') {
        return null;
    }

    if (Array.isArray(value)) return value;
    const values = (value as { $values?: unknown }).$values;
    return Array.isArray(values) ? values : null;
}
