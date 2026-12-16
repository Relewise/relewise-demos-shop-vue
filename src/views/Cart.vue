<template>
  <div
    id="cart-page"
    class="container mx-auto p-2 xl:p-0 min-h-[60vh]"
  >
    <Breadcrumb :items="[{ name: 'Cart', route: { name: 'cart' } }]" />
    <h1 class="text-xl lg:text-4xl font-semibold my-6 underline--yellow inline-block">
      Cart
    </h1>
    <div
      v-if="isEmpty"
      class="rounded-3xl border border-slate-200 bg-white px-6 py-10 shadow-xs lg:px-10"
    >
      <div class="mx-auto flex max-w-2xl flex-col items-center text-center">
        <div class="flex h-16 w-16 items-center justify-center rounded-full bg-slate-100 text-slate-700">
          <ShoppingBagIcon class="h-8 w-8" />
        </div>
        <h2 class="mt-6 text-2xl text-slate-900 lg:text-3xl">
          Your cart is empty
        </h2>
        <p class="mt-3 max-w-xl text-sm text-slate-600 lg:text-base">
          Looks like you haven’t added anything yet. Explore the shop and add something you like.
        </p>
        <div class="mt-8 flex flex-col items-center gap-3 sm:flex-row">
          <RouterLink
            to="/"
            class="inline-flex items-center justify-center rounded-md bg-slate-900 px-6 py-2.5 text-sm font-semibold text-white shadow-xs transition hover:bg-slate-700"
          >
            Start shopping
          </RouterLink>
          <RouterLink
            to="/favorites"
            class="inline-flex items-center justify-center rounded-md border border-slate-300 bg-white px-6 py-2.5 text-sm font-semibold text-slate-700 shadow-xs transition hover:bg-slate-50"
          >
            View favorites
          </RouterLink>
        </div>
      </div>
    </div>
    <div
      v-else
      class="gap-6 lg:grid lg:grid-cols-[minmax(0,1fr),22rem] xl:gap-8 xl:px-0"
    >
      <div>
        <div
          v-for="item in model.lineItems"
          :key="lineItemKey(item)"
          class="mb-4 rounded-3xl border border-slate-200 bg-white p-4 shadow-xs sm:p-5"
        >
          <div class="flex flex-col gap-4 sm:grid sm:grid-cols-[auto,minmax(0,1fr),8.5rem,9rem,4rem] sm:items-center sm:gap-5">
            <RouterLink
              :to="productRoute(item)"
              class="mx-auto flex h-24 w-24 shrink-0 items-center justify-center overflow-hidden rounded-2xl bg-slate-50 transition hover:bg-slate-100 sm:mx-0 xl:h-28 xl:w-28"
            >
              <Image
                :entity="item.product"
                class="h-24 w-24 rounded-2xl xl:h-28 xl:w-28"
              />
            </RouterLink>

            <div class="min-w-0 flex-1">
              <p
                v-if="item.product.brand"
                class="text-sm font-medium uppercase tracking-[0.18em] text-slate-500"
              >
                {{ item.product.brand?.displayName }}
              </p>
              <RouterLink
                :to="productRoute(item)"
                class="mt-2 block text-lg font-semibold leading-snug text-slate-900 transition hover:text-brand-link sm:text-xl"
              >
                {{ item.product.displayName }}
              </RouterLink>
              <p
                v-if="productMeta(item)"
                class="mt-2 text-sm text-slate-500"
              >
                {{ productMeta(item) }}
              </p>
            </div>

            <div class="border-t border-slate-200 pt-4 sm:self-center sm:justify-self-center sm:border-t-0 sm:pt-0">
              <div class="inline-flex items-center overflow-hidden rounded-full border border-slate-200 bg-slate-50 shadow-xs">
                <button
                  type="button"
                  class="bg-slate-50 px-3 py-2 text-base font-semibold text-slate-700 transition hover:bg-slate-100 disabled:cursor-not-allowed disabled:bg-slate-100 disabled:text-slate-400"
                  aria-label="Decrease quantity"
                  :disabled="isPlacingOrder"
                  @click="updateLineItem(item, -1)"
                >
                  -
                </button>
                <input
                  :value="item.quantity"
                  class="!block !h-10 !w-10 !min-w-0 !rounded-none !border-x !border-y-0 !border-slate-200 !bg-white !px-0 !py-0 text-center !text-sm !font-semibold tabular-nums !text-slate-900 !shadow-none !ring-0 outline-hidden focus:!border-slate-200 focus:!ring-0"
                  type="text"
                  inputmode="numeric"
                  maxlength="3"
                  :disabled="isPlacingOrder"
                  @change="setLineItemQuantity(item, $event)"
                  @blur="setLineItemQuantity(item, $event)"
                >
                <button
                  type="button"
                  class="bg-slate-50 px-3 py-2 text-base font-semibold text-slate-700 transition hover:bg-slate-100 disabled:cursor-not-allowed disabled:bg-slate-100 disabled:text-slate-400"
                  aria-label="Increase quantity"
                  :disabled="isPlacingOrder"
                  @click="updateLineItem(item, 1)"
                >
                  +
                </button>
              </div>
            </div>

            <div class="border-t border-slate-200 pt-4 text-left sm:self-center sm:justify-self-end sm:border-t-0 sm:pt-0 sm:text-right">
              <p class="text-2xl font-semibold leading-none text-slate-900">
                {{ $format(lineTotal(item)) }}
              </p>
              <div class="mt-2 text-sm text-slate-500">
                <p v-if="hasDisplayPrice(item.product.salesPrice)">
                  Each: {{ $format(item.product.salesPrice) }}
                </p>
                <p
                  v-if="item.product.salesPrice !== item.product.listPrice && hasDisplayPrice(item.product.listPrice)"
                  class="line-through"
                >
                  Was {{ $format(item.product.listPrice) }}
                </p>
              </div>
            </div>

            <div class="border-t border-slate-200 pt-4 sm:self-center sm:justify-self-center sm:border-t-0 sm:pt-0">
              <button
                type="button"
                class="inline-flex h-10 w-10 items-center justify-center rounded-full border border-slate-200 bg-white text-slate-500 transition hover:border-red-200 hover:bg-red-50 hover:text-red-600 disabled:cursor-not-allowed disabled:border-slate-200 disabled:bg-slate-100 disabled:text-slate-400"
                title="Remove from cart"
                aria-label="Remove from cart"
                :disabled="isPlacingOrder"
                @click="remove(item)"
              >
                <TrashIcon
                  class="shrink-0"
                  style="width: 1.25rem; height: 1.25rem;"
                />
              </button>
            </div>
          </div>
        </div>
      </div>
      <div
        class="h-fit rounded-3xl border border-slate-200 bg-white p-6 shadow-xs lg:sticky lg:top-28"
      >
        <div class="flex items-start justify-between gap-4 border-b border-slate-200 pb-5">
          <div>
            <p class="text-xs font-semibold uppercase tracking-[0.2em] text-slate-500">
              Order summary
            </p>
            <h4 class="mt-2 text-2xl font-semibold text-slate-900">
              Total
            </h4>
          </div>
          <div class="text-right">
            <h4 class="text-3xl font-semibold text-slate-900">
              {{ $format(cartTotal) }}
            </h4>
            <p
              v-if="hasDisplayPrice(cartTotal)"
              class="mt-1 text-sm text-slate-500"
            >
              including VAT
            </p>
          </div>
        </div>
        <dl class="space-y-3 py-5 text-sm text-slate-600">
          <div class="flex items-center justify-between gap-4">
            <dt>Items</dt>
            <dd class="font-medium text-slate-900">
              {{ itemCount }}
            </dd>
          </div>
        </dl>
        <div class="space-y-3">
          <button
            class="brand-action w-full text-lg disabled:cursor-not-allowed disabled:bg-slate-300 disabled:text-slate-500 disabled:shadow-none"
            :disabled="!canPlaceOrder || isPlacingOrder"
            :title="!canPlaceOrder ? placeOrderDisabledMessage : undefined"
            @click="checkout"
          >
            <span
              v-if="isPlacingOrder"
              class="inline-flex items-center justify-center gap-2"
            >
              <span class="h-4 w-4 animate-spin rounded-full border-2 border-white/40 border-t-white" />
              Placing order...
            </span>
            <span v-else>Place order</span>
          </button>
          <p
            v-if="!canPlaceOrder"
            class="text-sm text-amber-700"
          >
            {{ placeOrderDisabledMessage }}
          </p>
          <RouterLink
            to="/"
            class="inline-flex w-full items-center justify-center rounded-md border border-slate-300 bg-white px-4 py-3 text-sm font-semibold text-slate-700 shadow-xs transition hover:bg-slate-50"
            :class="isPlacingOrder ? 'pointer-events-none opacity-50' : ''"
            :aria-disabled="isPlacingOrder"
            :tabindex="isPlacingOrder ? -1 : undefined"
          >
            Continue shopping
          </RouterLink>
        </div>
      </div>
    </div>

    <component
      :is="recommendationTag"
      :key="JSON.stringify(cartProductIds)"
      :target="isB2B ? 'cart-b2b' : undefined"
      slider
      slider-controls
      slider-markers
      :number-of-recommendations="contextStore.numberOfProductsToRecommend"
      :displayed-at-location="contextStore.defaultSettings.displayedAtLocation"
    >
      <!-- eslint-disable vue/no-deprecated-slot-attribute -- All cart modes render native Relewise elements. -->
      <h2
        slot="before-results"
        class="mt-8 text-2xl font-semibold"
      >
        {{ isEmpty && !isB2B ? 'Recommended for you' : 'People also buy' }}
      </h2>
      <!-- eslint-enable vue/no-deprecated-slot-attribute -->
      <product-and-variant-id
        v-for="id in cartProductIds"
        :key="id"
        :product-id="id"
      />
    </component>
  </div>
</template>

<script lang="ts" setup>
import Breadcrumb from '@/components/Breadcrumb.vue';
import { computed, ref } from 'vue';
import contextStore from '@/stores/context.store';
import basketService, { type ILineItem, lineTotal } from '@/services/basket.service';
import { hasDisplayPrice } from '@/plugins/formatting';
import trackingService from '@/services/tracking.service';
import Image from '@/components/Image.vue';
import router from '@/router';
import { ShoppingBagIcon, TrashIcon } from '@heroicons/vue/24/outline';

const model = ref(basketService.model);
const isEmpty = computed(() => !basketService.hasItems.value);
const canPlaceOrder = computed(() => contextStore.tracking.value.enabled);
const isPlacingOrder = ref(false);
const cartTotal = basketService.subtotal;
const itemCount = basketService.itemsCount;
const placeOrderDisabledMessage = 'To place a demo order, enable tracking in the demo shop context.';
const isB2B = computed(() => contextStore.user.value.classifications?.channel === 'B2B'
    && contextStore.context.value.B2bRecommendations);
const recommendationTag = computed(() => {
    if (isB2B.value) return 'relewise-popular-products';
    return isEmpty.value ? 'relewise-personal-products' : 'relewise-purchased-with-multiple-products';
});

// The component reads its product IDs on connection. Only remount when the set changes.
const cartProductIds = computed(() => isB2B.value ? [] : getCartProductIds());

function lineItemKey(item: ILineItem) {
    const { productId, variant } = item.product;
    // The same product can appear on separate cart rows for different variants, so the key includes both IDs.
    // JSON preserves their boundaries when IDs contain hyphens. A hyphen separator would give
    // both ["a-b", "c"] and ["a", "b-c"] the same key, "a-b-c".
    return JSON.stringify([productId, variant?.variantId]);
}

function productRoute(item: ILineItem) {
    return {
        name: item.product.variant ? 'variant' : 'product',
        params: {
            id: item.product.productId,
            variant: item.product.variant?.variantId,
        },
    };
}

function productMeta(item: ILineItem) {
    const variantName = item.product.variant?.displayName?.trim();
    const label = variantName && variantName !== item.product.displayName ? variantName : item.product.variant?.variantId;
    return label ? `Variant: ${label}` : '';
}

function getCartProductIds() {
    const productIds = new Set<string>();

    for (const item of basketService.model.value.lineItems) {
        if (item.product.productId) {
            productIds.add(item.product.productId);
        }
    }

    return [...productIds].sort();
}

function setLineItemQuantity(item: ILineItem, event: Event) {
    const input = event.target as HTMLInputElement | null;
    if (!input)
        return;

    const rawValue = input.value.trim();
    if (!/^\d{1,3}$/.test(rawValue)) {
        input.value = String(item.quantity);
        return;
    }

    const nextQuantity = Number.parseInt(rawValue, 10);
    if (!Number.isFinite(nextQuantity) || nextQuantity <= 0 || nextQuantity > 999) {
        input.value = String(item.quantity);
        return;
    }

    const quantityDelta = nextQuantity - item.quantity;
    if (quantityDelta === 0) {
        input.value = String(item.quantity);
        return;
    }

    applyCartQuantityChange(item, quantityDelta);
}

function updateLineItem(item: ILineItem, quantityDelta: number) {
    applyCartQuantityChange(item, quantityDelta);
}

function remove(item: ILineItem) {
    basketService.remove(item);
    refreshCartState();
}

function applyCartQuantityChange(item: ILineItem, quantityDelta: number) {
    basketService.addProduct({ product: item.product, quantityDelta });
    refreshCartState();
}

function refreshCartState() {
    trackingService.trackCart(basketService.model.value.lineItems);
}

async function checkout() {
    if (!canPlaceOrder.value || isEmpty.value || isPlacingOrder.value) {
        return;
    }

    isPlacingOrder.value = true;

    try {
        await Promise.all([
            trackingService.trackOrder(basketService.model.value.lineItems),
            wait(900),
        ]);

        basketService.clear();
        await router.push({
            name: 'receipt',
        });
    } finally {
        isPlacingOrder.value = false;
    }
}

function wait(durationMs: number) {
    return new Promise((resolve) => window.setTimeout(resolve, durationMs));
}
</script>
