import type { IDataset } from '@/stores/context.store';
import { getCompanyDataDraft, getUserMetadataDraft } from '@/helpers/keyValueMetadata';
import { sanitizeUsers } from '@/helpers/userContext';
import { normalizeCompanyAssortmentIds, type DemoCompany } from '@/helpers/companyAssortments';
import { defaultVariantRequestSorting } from '@/helpers/productSearchRequest';
import { normalizeDatasetBranding, validateDatasetBranding } from '@/helpers/datasetBranding';

type DatasetNormalizationInput = Partial<IDataset> & {
    language?: string;
    currencyCode?: string;
};

export function uniqueNormalizedStrings(
    values: Array<string | undefined | null>,
    { uppercase = false }: { uppercase?: boolean } = {},
) {
    const normalized: string[] = [];

    for (const value of values) {
        const trimmedValue = uppercase ? value?.trim().toUpperCase() ?? '' : value?.trim() ?? '';
        if (!trimmedValue || normalized.some((existingValue) => existingValue.toLowerCase() === trimmedValue.toLowerCase())) {
            continue;
        }

        normalized.push(trimmedValue);
    }

    return normalized;
}

export function sanitizeCompanies(companies?: DemoCompany[]) {
    return (companies ?? []).map((company) => ({
        ...company,
        id: company.id?.trim() ?? '',
        parent: company.parent?.id?.trim() ? { id: company.parent.id.trim() } : undefined,
        data: company.data ? { ...company.data } : undefined,
        assortmentIds: normalizeCompanyAssortmentIds(company.assortmentIds),
    }));
}

/** Cleans saved or imported data keys while preserving their order in the picker. */
export function normalizeVariantDimensionKeys(value: unknown): string[] {
    if (!Array.isArray(value)) return [];

    // Relewise Data Keys are case-sensitive, including specification keys in older settings.
    return [...new Set(value.flatMap(key => typeof key === 'string' && key.trim() ? [key.trim()] : []))];
}

export function normalizeDatasetConfiguration(dataset: DatasetNormalizationInput): IDataset {
    const variantBasedSearchOverlay = dataset.variantBasedSearchOverlay ?? false;

    return {
        datasetId: dataset.datasetId?.trim() ?? '',
        apiKey: dataset.apiKey?.trim() ?? '',
        displayName: dataset.displayName?.trim() ?? '',
        allLanguages: uniqueNormalizedStrings([...(dataset.allLanguages ?? []), dataset.language]),
        allCurrencies: uniqueNormalizedStrings([...(dataset.allCurrencies ?? []), dataset.currencyCode], { uppercase: true }),
        serverUrl: dataset.serverUrl?.trim() ?? '',
        productPlaceholderImageUrl: dataset.productPlaceholderImageUrl?.trim() || undefined,
        categoryPlaceholderImageUrl: dataset.categoryPlaceholderImageUrl?.trim() || undefined,
        branding: normalizeDatasetBranding(dataset.branding),
        users: sanitizeUsers(dataset.users),
        companies: sanitizeCompanies(dataset.companies),
        trackingEnabled: dataset.trackingEnabled ?? false,
        allowThirdLevelCategories: dataset.allowThirdLevelCategories ?? false,
        hideSoldOutProducts: dataset.hideSoldOutProducts ?? false,
        userClassificationFilters: dataset.userClassificationFilters ?? false,
        recommendationsMinutesAgo: dataset.recommendationsMinutesAgo ?? 20160,
        showProductRelevanceScore: dataset.showProductRelevanceScore ?? false,
        b2bPricing: dataset.b2bPricing ?? false,
        B2bRecommendations: dataset.B2bRecommendations ?? false,
        showVariantsBadge: dataset.showVariantsBadge ?? false,
        similarProductsOnPdp: dataset.similarProductsOnPdp ?? false,
        storeQuantityDataKey: normalizeStoreDataKey(dataset.storeQuantityDataKey),
        storeNameDataKey: normalizeStoreDataKey(dataset.storeNameDataKey),
        variantBasedSearchOverlay,
        variantResolutionImages: dataset.variantResolutionImages ?? false,
        maxVariantsPerProduct: normalizeMaxVariantsPerProduct(dataset.maxVariantsPerProduct),
        variantRequestSorting: dataset.variantRequestSorting === 'ByRelevance' ? 'ByRelevance' : defaultVariantRequestSorting,
        variantDimensionKeys: normalizeVariantDimensionKeys(dataset.variantDimensionKeys),
        contentSearch: dataset.contentSearch ?? false,
        searchHighlight: dataset.searchHighlight ?? false,
        conversationalSearchEnabled: dataset.conversationalSearchEnabled ?? false,
        conversationalSearchProperties: (dataset.conversationalSearchProperties ?? [])
            .filter(property => property.key.trim() && property.dataKey.trim())
            .map(property => ({
                key: property.key.trim(),
                dataKey: property.dataKey.trim(),
                displayName: property.displayName?.trim() || undefined,
            })),
        shoppertainmentEnabled: dataset.shoppertainmentEnabled ?? false,
    };
}

function normalizeStoreDataKey(value: unknown) {
    return typeof value === 'string' ? value.trim() || undefined : undefined;
}

function normalizeMaxVariantsPerProduct(value: number | undefined) {
    if (typeof value !== 'number' || !Number.isFinite(value)) {
        return undefined;
    }

    return Math.max(1, Math.floor(value));
}

export function cloneDatasetConfiguration(dataset: IDataset): IDataset {
    return JSON.parse(JSON.stringify(dataset)) as IDataset;
}

export function createDatasetSnapshot(dataset: IDataset, trackingEnabled = dataset.trackingEnabled ?? false) {
    return JSON.stringify({
        tracking: trackingEnabled,
        dataset: normalizeDatasetConfiguration(dataset),
        drafts: {
            // Include invalid draft values so Save still runs validation when only branding changes.
            brandingErrors: validateDatasetBranding(dataset.branding),
            users: (dataset.users ?? []).map((user) => getUserMetadataDraft(user) ?? null),
            companies: (dataset.companies ?? []).map((company) => getCompanyDataDraft(company) ?? null),
        },
    });
}
