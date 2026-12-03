<template>
  <div
    id="product-page"
    class="container entity-page mx-auto px-2 lg:p-0"
  >
    <div
      v-if="loadFailed"
      class="my-4 flex flex-wrap items-center gap-3"
    >
      <p
        class="text-sm text-red-700"
        role="status"
      >
        {{ variantId ? 'This variant could not be loaded.' : 'Product unavailable.' }}
      </p>
      <button
        type="button"
        class="outline"
        @click="retryAttempt++"
      >
        Retry
      </button>
    </div>
    <div
      v-if="product || variants.length"
      class="mb-16"
    >
      <Breadcrumb
        v-if="product && breadcrumb"
        :breadcrumb="breadcrumb"
        :product="product"
      />

      <div class="flex flex-wrap xl:flex-nowrap gap-8 xl:gap-20 mt-3">
        <div
          v-if="product"
          class="relative flex overflow-hidden w-full xl:w-1/2 justify-center items-center"
        >
          <Image
            :entity="product"
            class="!h-[300px] xl:!h-[600px] !w-auto"
          />
        </div>

        <div class="bg-white w-full xl:ml-auto xl:w-1/2 relative">
          <div v-if="product">
            <div
              class="flex items-center gap-2 mb-1"
              :class="product.brand ? 'justify-between' : 'items-end'"
            >
              <RouterLink
                v-if="product.brand"
                :to="{ path: '/', query: { term: '', sort: '', brand: product.brand.id, open: '1', brandName: product.brand.displayName, }, }"
                class="text-slate-600 text-lg inline-block hover:underline"
              >
                {{ product.brand.displayName }}
              </RouterLink>

              <app-product-favorite-button :product="product" />
            </div>

            <h1 class="text-4xl mb-4 font-semibold">
              {{ product.displayName }}
            </h1>
            <p
              v-if="hasVariantDimensions && variantId && product.variant?.variantId === variantId && product.variant?.displayName !== product.displayName"
              class="mb-3 text-slate-600"
            >
              {{ product.variant?.displayName }}
            </p>

            <div
              v-if="product.data && ((product.data.description && product.data.description.value) || (product.data.Description && product.data.Description.value))"
            >
              <p class="text-slate-600 line-clamp-3">
                {{ product.data.description?.value ?? product.data.Description?.value }}
              </p>
            </div>
          </div>
          <ProductVariants
            v-if="variants.length"
            :product-id="productId"
            :selection="variantSelection"
            :show-variant-names="hasVariantDimensions"
            :selected-variant-id="variantId ?? undefined"
          />
          <div
            v-if="product"
            class="mt-6"
          >
            <div class="mb-2 flex gap-2">
              <span
                v-if="product.salesPrice !== product.listPrice"
                class="rounded-full bg-red-200 px-2 text-center text-sm font-medium text-red-900"
              >ON
                SALE</span>

              <span
                v-if="product.data && product.data.SoldOut && product.data.SoldOut.value === 'true'"
                class="rounded-full bg-black px-2 text-center text-sm font-medium text-white"
              >
                SOLD OUT
              </span>
            </div>

            <div>
              <h3 class="text-2xl font-semibold text-slate-900 leading-none inline-block">
                {{ $format(product.salesPrice) }}
              </h3>
              <span
                v-if="product.salesPrice !== product.listPrice"
                class="text-slate-900 line-through ml-4"
              >
                {{ $format(product.listPrice) }}
              </span>
            </div>
          </div>

          <div
            v-if="product"
            class="text-left mt-5"
          >
            <button
              class="shop-cart-action w-full text-lg transition-transform duration-300 disabled:cursor-not-allowed disabled:opacity-50"
              :class="buttonClass"
              :disabled="!canAddToBasket"
              @click="addToBasket"
            >
              Add to cart
            </button>
          </div>

          <section
            v-if="availability"
            aria-labelledby="store-availability-heading"
            class="mt-5 rounded-lg border border-slate-200 p-4"
          >
            <h2
              id="store-availability-heading"
              class="text-lg font-semibold"
            >
              {{ availability.kind === 'stores' || (availability.kind === 'unavailable' && availability.byStore) ? 'Store availability' : 'Stock availability' }}
            </h2>
            <dl
              v-if="availability.kind === 'stores'"
              class="mt-1 divide-y divide-slate-100 text-sm"
            >
              <div
                v-for="store in availability.stores"
                :key="store.id"
                class="flex items-baseline justify-between gap-4 py-2"
              >
                <dt>{{ store.name }}</dt>
                <dd
                  class="text-right"
                  :class="(store.quantity ?? 0) > 0 ? 'font-medium text-emerald-700' : 'text-slate-600'"
                >
                  <template v-if="store.quantity === undefined">
                    Stock unknown
                  </template>
                  <template v-else-if="store.quantity <= 0">
                    Out of stock
                  </template>
                  <template v-else>
                    {{ store.quantity }} in stock
                  </template>
                </dd>
              </div>
            </dl>
            <p
              v-else-if="availability.kind === 'summary'"
              class="mt-2 flex items-center gap-2 text-sm font-medium"
              :class="availability.inStock ? 'text-emerald-700' : 'text-slate-600'"
            >
              <CheckCircleIcon
                v-if="availability.inStock"
                class="size-5"
                aria-hidden="true"
              />
              <XCircleIcon
                v-else
                class="size-5"
                aria-hidden="true"
              />
              {{ availability.inStock ? (availability.quantity === undefined ? 'In stock' : `${availability.quantity} in stock`) : 'Out of stock' }}
            </p>
            <p
              v-else
              class="mt-2 text-sm text-slate-600"
            >
              {{ availability.byStore ? 'Store stock information is unavailable.' : 'Stock information is unavailable.' }}
            </p>
          </section>

          <div
            v-if="product"
            class="mt-5"
          >
            <h3 class="text-xl inline-block">
              Highlighted details
            </h3>
            <DataValueList :entries="highlightedDetails">
              <template
                v-if="product.brand"
                #Brand
              >
                <RouterLink
                  :to="{ path: '/', query: { term: '', sort: '', brand: product.brand.id, open: '1', brandName: product.brand.displayName } }"
                  class="text-brand-link hover:underline"
                >
                  {{ product.brand.displayName }}
                </RouterLink>
              </template>
            </DataValueList>
          </div>
        </div>
      </div>
    </div>
    <div
      v-if="product?.data
        && product.data.SoldOut
        && product.data.SoldOut.value === 'true'
        && contextStore.context.value.similarProductsOnPdp"
    >
      <SimilarProductsRecommendation :product="product" />
    </div>
    <relewise-product-recommendation-batcher v-else-if="product">
      <div class="mb-16 scrollbar">
        <h2 class="text-2xl mb-2 font-semibold">
          Purchased with the product
        </h2>
        <div class="w-full overflow-x-scroll">
          <relewise-purchased-with-product
            :key="productId"
            class="flex flex-row gap-3"
            :number-of-recommendations="contextStore.numberOfProductsToRecommend"
            :displayed-at-location="defaultSettings.displayedAtLocation"
            :product-id="productId"
            :variant-id="variantId"
          />
        </div>
      </div>
      <div class="scrollbar">
        <h2 class="text-2xl mb-2 font-semibold">
          Products viewed after viewing the product
        </h2>
        <div class="w-full overflow-x-scroll">
          <relewise-products-viewed-after-viewing-product
            :key="productId"
            class="flex flex-row gap-3"
            :number-of-recommendations="contextStore.numberOfProductsToRecommend"
            :displayed-at-location="defaultSettings.displayedAtLocation"
            :product-id="productId"
            :variant-id="variantId"
          />
        </div>
      </div>
    </relewise-product-recommendation-batcher>


    <div
      v-if="product?.variant && product.variant.variantId === variantId"
      class="mt-10"
    >
      <h3 class="text-xl inline-block">
        Variant Data
      </h3>
      <DataValueList :entries="variantData" />
    </div>

    <div
      v-if="product"
      class="mt-10"
    >
      <h3 class="text-xl inline-block">
        Product Data
      </h3>
      <DataValueList :entries="productData">
        <template
          v-if="product.brand"
          #Brand
        >
          <RouterLink
            :to="{ path: '/', query: { term: '', sort: '', brand: product.brand.id, open: '1', brandName: product.brand.displayName } }"
            class="text-brand-link hover:underline"
          >
            {{ product.brand.displayName }}
          </RouterLink>
        </template>
      </DataValueList>
    </div>
  </div>
</template>

<script lang="ts" setup>
import basketService from '@/services/basket.service';
import trackingService from '@/services/tracking.service';
import contextStore from '@/stores/context.store';
import { CheckCircleIcon, XCircleIcon } from '@heroicons/vue/24/outline';
import { withContractPricing } from '@/helpers/contractPricing';
import { withVariantPricing } from '@/helpers/productPricing';
import { getVariantSelection } from '@/helpers/variantSelection';
import { DataValueFactory, FilterBuilder, ProductSearchBuilder, type ProductResult, type VariantResult } from '@relewise/client';
import { computed, ref, shallowRef, watch } from 'vue';
import { useRoute } from 'vue-router';
import Image from '../components/Image.vue';
import Breadcrumb from '../components/Breadcrumb.vue';
import ProductVariants from '../components/ProductVariants.vue';
import SimilarProductsRecommendation from '../components/SimilarProductsRecommendation.vue';
import DataValueList, { type DataValueEntry } from '../components/DataValueList.vue';
import { applyVariantRequestSettings } from '@/helpers/productSearchRequest';
import { getStockAvailability } from '@/helpers/storeAvailability';

const route = useRoute();
const productId = computed(() => typeof route.params.id === 'string' ? route.params.id : '');
const variantId = computed(() => typeof route.params.variant === 'string' ? route.params.variant : null);
const product = ref<ProductResult>();
const variants = shallowRef<VariantResult[]>([]);
const buttonClass = ref('');
const isLoading = ref(false);
const loadFailed = ref(false);
// Retry reruns the existing loader and its stale-response guard without changing the URL.
const retryAttempt = ref(0);
const language = contextStore.language;
const defaultSettings = contextStore.defaultSettings;
const dataDimensionKeys = computed(() => contextStore.context.value.variantDimensionKeys ?? []);
const variantSelection = computed(() => getVariantSelection(variants.value, dataDimensionKeys.value, variantId.value ?? undefined, language.value));
const hasVariantDimensions = computed(() => variantSelection.value.groups.length > 0 || dataDimensionKeys.value.length > 0);
const breadcrumb = computed(() => product.value?.categoryPaths?.[0]?.pathFromRoot ?? undefined);
const canAddToBasket = computed(() => {
  if (isLoading.value || loadFailed.value || product.value?.productId !== productId.value) return false;
  if (variantId.value) return product.value?.variant?.variantId === variantId.value;
  // Require an explicit variant on the product route when the dimension picker has variants.
  return !hasVariantDimensions.value || variants.value.length === 0;
});
// Variant options stay visible during navigation, so the stock panel follows the loaded product.
const availability = computed(() => product.value ? getStockAvailability(product.value, contextStore.context.value) : undefined);

const details = computed(() => {
  if (!product.value) return [];

  const productDetails = Object.entries(product.value.data ?? {})
    .filter((x) =>
      x[1].type.indexOf('Object') === -1 &&
      ['Margin', 'ImportedAt', 'Serie', 'FeedIntegrationVersion', 'InStock', 'OnSale', 'AvailableInChannels', 'AvailableInMarkets', `${contextStore.language.value}_StockLevel`].includes(x[0]));

  const variantColor = product.value.variant?.data?.Color;
  if (variantColor) {
    productDetails.push(['Color', variantColor]);
  }

  const variantMaterial = product.value.variant?.data?.Material;
  if (variantMaterial) {
    productDetails.push(['Material', variantMaterial]);
  }

  return productDetails;
});

const highlightedDetails = computed<DataValueEntry[]>(() => {
  if (!product.value) return [];

  return [
    ['Product Id', DataValueFactory.string(product.value.productId ?? '')],
    ...(product.value.brand ? [['Brand', DataValueFactory.string(product.value.brand.displayName ?? '')] as DataValueEntry] : []),
    ...details.value,
  ];
});

const variantData = computed<DataValueEntry[]>(() => {
  if (!product.value?.variant) return [];

  return [
    ['Variant Id', DataValueFactory.string(product.value.variant.variantId ?? '')],
    ...Object.entries(product.value.variant.data ?? {}),
  ];
});

const productData = computed<DataValueEntry[]>(() => {
  if (!product.value) return [];

  return [
    ['Product Id', DataValueFactory.string(product.value.productId ?? '')],
    ...(product.value.brand ? [['Brand', DataValueFactory.string(product.value.brand.displayName ?? '')] as DataValueEntry] : []),
    ...Object.entries(product.value.data ?? {}),
  ];
});

watch([productId, variantId, retryAttempt], async([id, selectedId], previousRoute, onCleanup) => {
  let active = true;
  onCleanup(() => { active = false; });
  const contextRevision = contextStore.activeContextRevision;
  const requestRevision = contextRevision.value;
  // Route cleanup and context revisions both invalidate results before they can reach tracking or the cart.
  const isCurrentRequest = () => active && requestRevision === contextRevision.value;
  // Keep the same product's options usable during navigation without showing the previous variant's details.
  product.value = undefined;
  if (previousRoute?.[0] !== id) variants.value = [];
  if (!id) return;

  isLoading.value = true;
  loadFailed.value = false;
  try {
    // Apply contextual filters to the option list independently of the variant selected in the URL.
    const variantFilters = new FilterBuilder();
    contextStore.productAvailabilityFilters(variantFilters);
    const request = applyVariantRequestSettings(new ProductSearchBuilder(contextStore.defaultSettings)
      .setSelectedProductProperties({
        ...contextStore.selectedProductProperties,
        allVariants: false,
        filteredVariants: { filters: variantFilters.build(), inheritFiltersFromRequest: false },
      })
      .setSelectedVariantProperties({ allData: true, displayName: true, allSpecifications: true, pricing: true })
      .filters(f => {
        f.addProductIdFilter([id]);
        if (selectedId) f.addVariantIdFilter(selectedId);
        contextStore.productAvailabilityFilters(f);
      })
      .pagination(p => p.setPageSize(1)), contextStore.context.value)
      .build();

    const response = await contextStore.getSearcher().searchProducts(request);
    if (!isCurrentRequest()) return;
    if (response) contextStore.assertApiCall(response);
    const result = response?.results?.[0];
    if (result?.productId !== id || (selectedId && result.variant?.variantId !== selectedId)) {
      loadFailed.value = true;
      return;
    }
    variants.value = result.filteredVariants ?? [];
    const pricing = contextStore.pricingContext;
    product.value = pricing ? withContractPricing(result, pricing) : withVariantPricing(result);
    if (pricing && product.value.salesPrice == null) {
      product.value = undefined;
      loadFailed.value = true;
      return;
    }
    // The cockpit uses the loaded display name because the tracking request carries only IDs.
    void trackingService.trackProductView(id, selectedId ?? undefined, result.displayName);
  }
  catch (error) {
    if (isCurrentRequest()) {
      loadFailed.value = true;
      console.error('Could not load product details.', error);
    }
  }
  finally {
    if (isCurrentRequest()) isLoading.value = false;
  }
}, { immediate: true });

async function addToBasket() {
  if (!canAddToBasket.value || !product.value) return;

  const added = await basketService.addProduct({
    product: product.value,
    quantityDelta: 1,
    pricing: contextStore.pricingContext,
  });

  if (added === false) {
    retryAttempt.value++;
    return;
  }
  trackingService.trackCart(basketService.model.value.lineItems);

  buttonClass.value = 'animate-bounce'; // Add Tailwind's bounce class
  setTimeout(() => {
    buttonClass.value = ''; // Remove the animation class
  }, 2000); // Match the animation duration (500ms for `animate-bounce`)
}

</script>
