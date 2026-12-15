<script setup lang="ts">
import contextStore from '@/stores/context.store';
import { MagnifyingGlassIcon, XMarkIcon } from '@heroicons/vue/24/outline';
import { type ProductSearchResponse, SearchCollectionBuilder, ProductSearchBuilder, SearchTermPredictionBuilder, PersonalProductRecommendationBuilder, SearchTermBasedProductRecommendationBuilder, type ProductRecommendationResponse, type SearchTermPredictionResponse, ContentSearchBuilder, type ContentSearchResponse, type SearchTermPredictionResult, type RetailMediaResultPlacementResultEntityDisplayAd, type DisplayAdResult, type RetailMediaResultPlacementResultEntity } from '@relewise/client';
import { computed, nextTick, onBeforeUnmount, ref, watch } from 'vue';
import router from '@/router';
import type { ProductWithType } from '@/types';
import breakpointService from '@/services/breakpoint.service';
import trackingService from '@/services/tracking.service';
import { globalProductRecommendationFilters } from '@/stores/globalProductFilters';
import { addRelevanceModifiers } from '@/helpers/relevanceModifierHelper';
import { getFacets } from '@/helpers/facetHelper';
import { useRoute, type LocationQueryValue } from 'vue-router';
import ContentSearchOverlayResult from './ContentSearchOverlayResult.vue';
import ProductSearchOverlayResult from './ProductSearchOverlayResult.vue';
import { sortByBestPrice } from '@/helpers/bestPriceSearch';
import { applyVariantRequestSettings, selectedProductPropertiesForTermSearch } from '@/helpers/productSearchRequest';
import { routeConversationalSearch } from '@/helpers/conversationalSearchApi';

import ConversationalSearchOverlay from './ConversationalSearchOverlay.vue';

const assistant = ref<InstanceType<typeof ConversationalSearchOverlay>>();
const assistantActive = ref(false);
const searchInput = ref<HTMLInputElement>();

enum Tabs {
    Products,
    Content
}

const open = ref(false);
const searchTerm = ref<string>('');
// Preview chat edits in the header without searching on every chat keystroke.
const visibleQuery = computed({
    get: () => assistantActive.value ? assistant.value?.query ?? searchTerm.value : searchTerm.value,
    set: (value: string) => { searchTerm.value = value; },
});
const productSearchResult = ref<ProductSearchResponse | null>(null);
const contentRecommendationResult = ref<ContentSearchResponse | null>(null);
const contentSearchResult = ref<ContentSearchResponse | null>(null);
const products = ref<ProductWithType[] | null>(null);
const rightSide = ref<RetailMediaResultPlacementResultEntity[] | null>(null);
const noResultProductRecommendations = ref<ProductRecommendationResponse | null>(null);
const noResultProductRecommendationsTitle = ref('Recommended for you');
const trackedBrandId = ref<string | null>(null);
// page moved into filters below as filters.value.page (string)
const predictionsList = ref<SearchTermPredictionResult[]>([]);
const filters = ref<Record<string, string | string[]>>({ term: '', sort: '', page: '1' });
const route = useRoute();
let abortController = new AbortController();
let intentAbortController = new AbortController();
let intentTimer: number | undefined;
// An explicit return to search takes priority until this overlay closes.
let preferSearch = false;

const productPageSize = 40;
const contentPageSize = 10;

const activeTab = ref(Tabs.Products);

function close() {
    if (route.query.open === '1') {
        router.push({ path: route.path, query: {} });
    } else {
        showOrHide(false);
    }
}

function switchToAssistant() {
    if (assistantActive.value) return;
    assistant.value?.openWithPrompt(searchTerm.value);
    assistantActive.value = true;
}

function returnToSearch() {
    preferSearch = true;
    searchTerm.value = visibleQuery.value;
    assistantActive.value = false;
    if (route.query.open !== '1' && !searchTerm.value) {
        showOrHide(false);
    } else {
        typeAHeadSearch();
    }
    nextTick(() => searchInput.value?.focus({ preventScroll: true }));
}

function resumeAssistant() {
    showOrHide(true);
    assistantActive.value = true;
}

watch(() => ({ ...route }), (value, oldValue) => {
    if (route.query.open === '1') {
        scrollTo({ top: 0 });

        const searchParams = new URLSearchParams(window.location.search);

        // Build a new filters object from the current URL params so
        // any previous/old filters are removed when the URL doesn't include them.
        const newFilters: Record<string, string | string[]> = { term: '', sort: '', page: '1' };
        searchParams.forEach((value, key) => {
            if (key === 'term') {
                if (oldValue?.query.open !== '1') {
                    searchTerm.value = value;
                }

                newFilters.term = value;
                return;
            }
            if (key === 'sort') {
                newFilters.sort = value;
                return;
            }
            if (key === 'page') {
                newFilters.page = value;
                return;
            }

            // Price bounds are positional, including an exact range with two equal endpoints.
            if (key === 'price') {
                newFilters.price = searchParams.getAll('price');
                return;
            }
            const existing = newFilters[key];
            if (!existing) {
                newFilters[key] = [value];
            } else if (Array.isArray(existing) && !existing.includes(value)) {
                (existing as string[]).push(value);
            } else if (!Array.isArray(existing) && existing !== value) {
                newFilters[key] = [existing as string, value];
            }
        });

        newFilters['open'] = '1';
        filters.value = newFilters;

        search();
        return;
    } else if (oldValue?.query.open === '1' || (assistantActive.value && value.path !== oldValue?.path)) {
        showOrHide(false);
    }
}, { immediate: true });

watch([breakpointService.active, contextStore.activeContextRevision], () => {
    if (route.query.open === '1')
        search();
});

function showOrHide(show: boolean) {
    if (!show) {
        window.clearTimeout(intentTimer);
        intentAbortController.abort();
        abortController.abort();
        searchTerm.value = '';
        productSearchResult.value = null;
        contentSearchResult.value = null;
        noResultProductRecommendations.value = null;
        noResultProductRecommendationsTitle.value = 'Recommended for you';
        predictionsList.value = [];
        filters.value = { term: '', sort: '' };
        trackedBrandId.value = null;
        preferSearch = false;
        assistantActive.value = false;
        assistant.value?.endSearch();
    }

    open.value = show;
    if (show) {
        window.document.documentElement.classList.add('overflow-hidden');
        window.document.body.classList.add('overflow-hidden');
        window.document.body.classList.add('xl:pr-[17px]');
    } else {
        window.document.documentElement.classList.remove('overflow-hidden');
        window.document.body.classList.remove('overflow-hidden');
        window.document.body.classList.remove('xl:pr-[17px]');
    }
}

function typeAHeadSearch() {
    if (filters.value.term !== searchTerm.value) {
        // reset page to 1 when doing a type-ahead search
        filters.value = { term: searchTerm.value, sort: '', open: '1', page: '1' };
        persistInUrl();
    }
}

function handleSearchInput(event: Event) {
    typeAHeadSearch();
    checkIntent((event as InputEvent).isComposing, false);
}

function checkIntent(composing: boolean, immediate: boolean) {
    window.clearTimeout(intentTimer);
    intentAbortController.abort();
    const query = searchTerm.value.trim();
    if (composing || preferSearch || assistantActive.value || !contextStore.context.value.conversationalSearchEnabled || !query.includes(' ')) {
        return;
    }

    if (immediate) void routeSearchIntent(query);
    else intentTimer = window.setTimeout(() => void routeSearchIntent(query), 350);
}

async function routeSearchIntent(query: string) {
    const controller = new AbortController();
    intentAbortController = controller;
    try {
        const intent = await routeConversationalSearch(
            contextStore.context.value.datasetId,
            contextStore.context.value.apiKey,
            query,
            controller.signal,
        );
        // Never steal focus after the shopper has moved on to the results.
        if (intent.mode === 'conversation' && !controller.signal.aborted && !preferSearch
            && open.value && document.activeElement === searchInput.value && query === searchTerm.value.trim()) {
            switchToAssistant();
        }
    } catch {
        // Product search remains available when the optional intent service fails.
    }
}

function searchFor(term: string) {
    searchTerm.value = term;
    typeAHeadSearch();
}

async function persistInUrl(page?: number) {
    // Persist pagination and facet changes together so the route watcher searches once.
    if (page !== undefined) {
        filters.value.page = String(page);
    }

    const query = { ...filters.value };
    await router.push({ path: route.path, query: query, replace: true });
}

async function search() {
    abortController.abort();

    window.document.getElementById('search-result-overlay')?.scrollTo({ top: 0 });

    const show = searchTerm.value.length > 0 || Object.keys(filters.value).length > 0;

    if (!show) return; else showOrHide(show);

    filters.value.term = searchTerm.value;
    rightSide.value = null;
    noResultProductRecommendations.value = null;
    noResultProductRecommendationsTitle.value = 'Recommended for you';

    const variationName = breakpointService.active.value.toUpperCase();

    const selectedCategoryFilterIds = filters.value['category'];
    const categoryFilterThreshold = contextStore.context.value.allowThirdLevelCategories ? 3 : 2;

    const brandIdRaw = route.query.brand;
    const brandNameRaw = route.query.brandName;
    const brandId = Array.isArray(brandIdRaw) ? brandIdRaw[0] : brandIdRaw;
    const brandName = Array.isArray(brandNameRaw) ? brandNameRaw[0] : brandNameRaw;

    const contentTerm = filters.value.term.length > 0
        ? filters.value.term
        : (typeof brandName === 'string' ? brandName : null);
    const productTerm = filters.value.term.length > 0 ? filters.value.term : null;
    const useVariantResolutionImages = !!productTerm && (contextStore.context.value.variantResolutionImages ?? false);

    const pricing = contextStore.pricingContext;
    const request = new SearchCollectionBuilder()
        .addRequest(applyVariantRequestSettings(new ProductSearchBuilder(contextStore.defaultSettings)
            .setSelectedProductProperties(selectedProductPropertiesForTermSearch(contextStore.selectedProductProperties, useVariantResolutionImages))
            .setSelectedVariantProperties({
                displayName: true,
                pricing: true,
                allData: true,
            })
            .setTerm(productTerm)
            .filters(f => {
                if (Array.isArray(selectedCategoryFilterIds)) {
                    selectedCategoryFilterIds.slice(0, categoryFilterThreshold).forEach(id => {
                        f.addProductCategoryIdFilter('Ancestor', id);
                    });
                }

                if (brandId && typeof brandId === 'string') {
                    f.addBrandIdFilter(brandId);
                }

                contextStore.productAvailabilityFilters(f, pricing);
            })
            .facets(f => getFacets(brandName ? 'Brand' : 'SearchOverlay', f, filters.value, pricing))
            .relevanceModifiers(r => addRelevanceModifiers(r))
            .sorting(s => {
                if (filters.value.sort === 'Popular') {
                    s.sortByProductPopularity();
                }
                else if (filters.value.sort === 'SalesPriceDesc') {
                    sortByBestPrice(s, 'Descending', pricing);
                }
                else if (filters.value.sort === 'SalesPriceAsc') {
                    sortByBestPrice(s, 'Ascending', pricing);
                }
            })
            .pagination(p => p.setPageSize(productPageSize).setPage(Number(filters.value.page)))
            .setRetailMedia(rm => rm
                .setLocation({
                    key: 'SEARCH_RESULTS_PAGE',
                    placements: [{ key: 'RIGHT' }, { key: 'TOP' }],
                    variation: { key: variationName },
                })
                .setSelectedDisplayAdProperties({
                    allData: true,
                }))
            .highlighting(h =>
                h.enabled(contextStore.context.value.searchHighlight ?? false)
                    .setHighlightable({
                        displayName: true,
                    })
                    .setShape({
                        snippets: {
                            include: false,
                            useEllipses: true,
                            includeMatchedWords: true,
                        },
                        offsets: {
                            include: true,
                        },
                    }),
            )
            , contextStore.context.value).build())
        .addRequest(new SearchTermPredictionBuilder(contextStore.defaultSettings)
            .addEntityType('Product', 'Content')
            .setTerm(searchTerm.value)
            .take(5)
            .filters(f => globalProductRecommendationFilters(f))
            .build())
        .addRequest(new ContentSearchBuilder(contextStore.defaultSettings)
            .setContentProperties(contextStore.selectedContentProperties)
            .setTerm(contentTerm)
            .pagination(p => p.setPageSize(contentPageSize).setPage(Number(filters.value.page)))
            .facets(f => {
                getFacets('ContentSearch', f, filters.value);
            })
            .highlighting(h =>
                h.enabled(contextStore.context.value.searchHighlight ?? false)
                    .setHighlightable({
                        displayName: true,
                        dataKeys: ['Summary'],
                    })
                    .setLimit({
                        maxEntryLimit: 10,
                        maxSnippetsPerEntry: 4,
                        maxSnippetsPerField: 1,
                        maxWordsBeforeMatch: 100,
                        maxWordsAfterMatch: 100,
                        maxSentencesToIncludeBeforeMatch: 10,
                        maxSentencesToIncludeAfterMatch: 10,
                    })
                    .setShape({
                        snippets: {
                            include: true,
                            useEllipses: true,
                            includeMatchedWords: true,
                        },
                        offsets: {
                            include: true,
                        },
                    }),
            )
            .sorting(s => {
                if (filters.value.sort === 'Popular') {
                    s.sortByContentPopularity();
                }
            })
            .build())
        .build();

    abortController = new AbortController();
    const abortSignal = abortController.signal;
    const searcher = contextStore.getSearcher();
    const response = await searcher.batch(request, { abortSignal });
    if (abortSignal.aborted) return;
    contextStore.assertApiCall(response);

    if (response && response.responses) {
        trackBrandView(brandId, brandName);

        contentRecommendationResult.value = response.responses[2] as ContentSearchResponse;
        productSearchResult.value = response.responses[0] as ProductSearchResponse;
        products.value = productSearchResult.value.results?.map(x => ({ isPromotion: false, product: x })) ?? [];

        if (response.responses.length === 3) {
            contentSearchResult.value = response.responses[2] as ContentSearchResponse;
        }

        predictionsList.value = (response.responses[1] as SearchTermPredictionResponse)?.predictions ?? [];
        if (productSearchResult.value.hits === 0) {
            await recommendNoResultProducts(abortSignal).catch(error => {
                if (!abortSignal.aborted) {
                    throw error;
                }
            });
            return;
        }

        const placement = productSearchResult.value.retailMedia?.placements?.TOP;
        if (placement) {

            if (placement?.results) {
                products.value = placement.results
                    .map(x => ({
                        isPromotion: true,
                        product: x.promotedProduct?.result,
                        displayAd: x.promotedDisplayAd,
                    }) as ProductWithType)
                    .concat(products.value ?? []);
            }
        }

        const rightPlacement = productSearchResult.value.retailMedia?.placements?.RIGHT;
        if (rightPlacement) {

            if (rightPlacement?.results) {
                rightSide.value = rightPlacement.results;
            }
        }
    }
}

function hasRecommendations(response: ProductRecommendationResponse | undefined) {
    return (response?.recommendations?.length ?? 0) > 0;
}

async function recommendNoResultProducts(abortSignal: AbortSignal) {
    const term = Array.isArray(filters.value.term) ? filters.value.term.join(' ') : filters.value.term;

    if (term.trim().length > 0) {
        const searchTermBasedProductsResponse = await recommendNoResultSearchTermBasedProducts(term, abortSignal);

        if (abortSignal.aborted) {
            return;
        }

        contextStore.assertApiCall(searchTermBasedProductsResponse);

        if (hasRecommendations(searchTermBasedProductsResponse)) {
            noResultProductRecommendations.value = searchTermBasedProductsResponse ?? null;
            noResultProductRecommendationsTitle.value = `Recommended based on "${term}"`;
            return;
        }
    }

    const personalProductsResponse = await recommendNoResultPersonalProducts(abortSignal);

    if (abortSignal.aborted) {
        return;
    }

    contextStore.assertApiCall(personalProductsResponse);

    noResultProductRecommendations.value = personalProductsResponse ?? null;
    noResultProductRecommendationsTitle.value = 'Recommended for you';
}

async function recommendNoResultSearchTermBasedProducts(term: string, abortSignal: AbortSignal) {
    const recommender = contextStore.getRecommender();

    const searchTermBasedProductsRequest = new SearchTermBasedProductRecommendationBuilder(contextStore.defaultSettings)
        .setTerm(term)
        .setSelectedProductProperties(contextStore.selectedProductProperties)
        .setSelectedVariantProperties({ allData: true })
        .setNumberOfRecommendations(contextStore.numberOfProductsToRecommend)
        .filters(builder => globalProductRecommendationFilters(builder))
        .build();

    return await recommender.recommendSearchTermBasedProducts(searchTermBasedProductsRequest, { abortSignal });
}

async function recommendNoResultPersonalProducts(abortSignal: AbortSignal) {
    const recommender = contextStore.getRecommender();

    const personalProductsRequest = new PersonalProductRecommendationBuilder(contextStore.defaultSettings)
        .setSelectedProductProperties(contextStore.selectedProductProperties)
        .setSelectedVariantProperties({ allData: true })
        .setNumberOfRecommendations(contextStore.numberOfProductsToRecommend)
        .filters(builder => globalProductRecommendationFilters(builder))
        .build();

    return await recommender.recommendPersonalProducts(personalProductsRequest, { abortSignal });
}

watch(activeTab, () => {
    // reset page when switching tabs
    filters.value = { term: searchTerm.value, sort: '', open: '1', page: '1' };
});

watch(assistantActive, active => {
    if (!active) {
        return;
    }

    window.clearTimeout(intentTimer);
    intentAbortController.abort();
});

function trackBrandView(
    brand: LocationQueryValue | LocationQueryValue[] | undefined,
    brandName: LocationQueryValue | LocationQueryValue[] | undefined,
) {
    if (!brandName || typeof brandName !== 'string') return;
    if (!brand || typeof brand !== 'string') return;
    if (trackedBrandId.value === brand) return;

    trackingService.trackBrandView(brand);
    trackedBrandId.value = brand;
}

onBeforeUnmount(() => {
    window.clearTimeout(intentTimer);
    intentAbortController.abort();
    abortController.abort();
    if (open.value) showOrHide(false);
});

</script>

<template>
  <div class="relative">
    <input
      ref="searchInput"
      v-model="visibleQuery"
      type="text"
      placeholder="Search or describe what you need..."
      class="h-10 rounded-lg border-slate-400 py-0 pr-10 text-sm shadow-none"
      @focus="assistantActive && returnToSearch()"
      @input="handleSearchInput"
      @keydown.enter="checkIntent($event.isComposing, true)"
    >
    <MagnifyingGlassIcon class="pointer-events-none absolute right-3 top-3 size-4" />
  </div>

  <Teleport to="#modal">
    <div
      v-show="open"
      class="modal grid grid-cols-1 grid-rows-[auto_minmax(0,1fr)]"
      @keydown.esc="assistantActive && returnToSearch()"
    >
      <nav
        class="shrink-0 border-b border-slate-200 bg-white"
        aria-label="Discovery mode"
      >
        <div class="container mx-auto flex items-center gap-1 px-2 xl:px-0">
          <div
            class="flex min-w-0"
            role="tablist"
          >
            <button
              type="button"
              role="tab"
              :aria-selected="!assistantActive"
              class="mode-tab"
              @click="returnToSearch"
            >
              Search
            </button>
            <button
              v-if="contextStore.context.value.conversationalSearchEnabled"
              type="button"
              role="tab"
              :aria-selected="assistantActive"
              class="mode-tab"
              @click="switchToAssistant"
            >
              <span class="sm:hidden">Assistant</span>
              <span class="hidden sm:inline">Shopping Assistant</span>
            </button>
          </div>
          <div class="grow" />
          <button
            type="button"
            class="shrink-0 rounded-full bg-transparent p-2 text-slate-500 shadow-none hover:bg-slate-100 hover:text-slate-800"
            title="Close"
            :aria-label="assistantActive ? 'Close shopping assistant' : 'Close search'"
            @click="close"
          >
            <XMarkIcon class="size-6" />
          </button>
        </div>
      </nav>
      <ConversationalSearchOverlay
        v-if="contextStore.context.value.conversationalSearchEnabled"
        ref="assistant"
        :active="assistantActive"
        @resume="resumeAssistant"
        @back="returnToSearch"
      />
      <div
        v-if="open"
        id="search-result-overlay"
        :inert="assistantActive || undefined"
        class="col-start-1 row-start-2 min-h-0 overflow-y-auto"
      >
        <div
          v-if="productSearchResult || contentSearchResult"
          class="container mx-auto pb-10 px-2 xl:px-0"
        >
          <div
            v-if="contextStore.context.value.contentSearch && !route.query.brandName"
            class="mb-6 flex border-b border-slate-200"
          >
            <div
              :class="(activeTab == Tabs.Products ? 'border-b-2 border-solid border-brand-500' : '') + ' text-black rounded-t cursor-pointer w-36 h-10 flex items-center justify-center text-center'"
              @click="() => activeTab = Tabs.Products"
            >
              Products ({{ productSearchResult?.hits }})
            </div>
            <div
              :class="(activeTab == Tabs.Content ? 'border-b-2 border-solid border-brand-500' : '') + ' text-black rounded-t cursor-pointer w-36 h-10 flex items-center justify-center text-center'"
              @click="() => activeTab = Tabs.Content"
            >
              Content ({{ contentSearchResult?.hits }})
            </div>
          </div>

          <ProductSearchOverlayResult
            v-if="activeTab === Tabs.Products
              && productSearchResult"
            v-model:sort="filters.sort!"
            :page-size="productPageSize"
            :term="filters.term ?? ''"
            :product-search-result="productSearchResult"
            :content-recommendation-result="contentRecommendationResult"
            :no-result-product-recommendations="noResultProductRecommendations"
            :no-result-product-recommendations-title="noResultProductRecommendationsTitle"
            :products="products"
            :predictions-list="predictionsList"
            :filters="filters"
            :right-side="rightSide"
            @search-for="searchFor"
            @search="persistInUrl"
          />
          <ContentSearchOverlayResult
            v-else-if="activeTab === Tabs.Content
              && contextStore.context.value.contentSearch
              && contentSearchResult"
            v-model:sort="filters.sort!"
            :content-search-result="contentSearchResult"
            :page-size="contentPageSize"
            :term="filters.term ?? ''"
            :predictions-list="predictionsList"
            :filters="filters"
            @search-for="searchFor"
            @search="persistInUrl"
          />
        </div>
      </div>
    </div>
  </Teleport>
</template>

<style scoped>
@reference "../styling/index.css";

.mode-tab {
    @apply flex items-center gap-2 whitespace-nowrap rounded-none border-b-2 border-transparent bg-transparent px-2 py-3 font-medium text-slate-600 shadow-none transition-colors hover:text-slate-900 aria-selected:border-brand-500 aria-selected:text-brand-link sm:px-4;
}

.modal {
    background-color: #fff;
    height: calc(100% - var(--header-height, 132px) + 1px);
    isolation: isolate;
    left: 0;
    overflow: hidden;
    position: fixed;
    top: calc(var(--header-height, 132px) - 1px);
    width: 100%;
    z-index: 1001;
}
</style>
