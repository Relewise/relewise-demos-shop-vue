import { WebComponentProductTemplate } from '@/components/WebComponentProductTemplate';
import { initializeRelewiseUI } from '@relewise/web-components';
import { DataValueFactory, Recommender, Searcher, Tracker, type SelectedProductPropertiesSettings, type User } from '@relewise/client';
import type { IDataset } from '@/stores/context.store';
import { globalProductRecommendationFilters } from '@/stores/globalProductFilters';

function assertDatasetCredentials(dataset?: IDataset): asserts dataset is IDataset {
    if (!dataset?.apiKey || !dataset.datasetId) {
        throw new Error('Missing apiKey or datasetId');
    }
}

export function createSearcherForDataset(dataset?: IDataset): Searcher {
    assertDatasetCredentials(dataset);
    return new Searcher(dataset.datasetId, dataset.apiKey, { serverUrl: dataset.serverUrl });
}

export function createRecommenderForDataset(dataset?: IDataset): Recommender {
    assertDatasetCredentials(dataset);
    return new Recommender(dataset.datasetId, dataset.apiKey, { serverUrl: dataset.serverUrl });
}

export function createTrackerForDataset(dataset?: IDataset): Tracker {
    assertDatasetCredentials(dataset);
    return new Tracker(dataset.datasetId, dataset.apiKey, { serverUrl: dataset.serverUrl });
}

export function initializeWebComponentsForDataset({
    dataset,
    language,
    currencyCode,
    user,
    selectedProductProperties,
}: {
    dataset: IDataset;
    language: string;
    currencyCode: string;
    user: User;
    selectedProductProperties: SelectedProductPropertiesSettings;
}) {
    initializeRelewiseUI(
        {
            contextSettings: {
                getUser: () => user,
                language,
                currency: currencyCode,
            },
            datasetId: dataset.datasetId,
            apiKey: dataset.apiKey,
            clientOptions: {
                serverUrl: dataset.serverUrl,
            },
            selectedPropertiesSettings: {
                product: selectedProductProperties,
                variant: { allData: true, pricing: true },
            },
            templates: {
                product: (product, extensions) => {
                    return WebComponentProductTemplate(product, extensions, dataset.productPlaceholderImageUrl);
                },
            },
            filters: {
                product(builder) {
                    globalProductRecommendationFilters(builder);
                },
            },
            targets: {
                recommendationTargets(builder) {
                    builder.add({
                        target: 'on-sale',
                        configuration: {
                            filters: filters => filters.addProductDataFilter('OnSale', c => c.addEqualsCondition(DataValueFactory.string('true'))),
                        },
                    });
                    builder.add({
                        target: 'cart-b2b',
                        configuration: {
                            filters: filters => filters.addProductCategoryIdFilter('ImmediateParent', ['3_5']),
                            relevanceModifiers(modifiers) {
                                if (user.company?.id) {
                                    modifiers.addProductRecentlyPurchasedByCompanyRelevanceModifier(86400, [user.company.id], 10);
                                }
                            },
                        },
                    });
                },
            },
            userEngagement: {
                product: {
                    favorite: true,
                },
                content: {
                    sentiment: true,
                },
            },
        }).useRecommendations();
}
