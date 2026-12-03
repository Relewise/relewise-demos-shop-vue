<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, ref, watch } from 'vue';
import {
    PencilSquareIcon,
    XMarkIcon,
} from '@heroicons/vue/24/outline';
import { PaperAirplaneIcon as PaperAirplaneSolidIcon } from '@heroicons/vue/24/solid';
import { DataValueFactory, ProductSearchBuilder, PurchasedWithProductBuilder, type ProductResult, type SelectedVariantPropertiesSettings } from '@relewise/client';
import { toast } from 'vue-sonner';
import contextStore from '@/stores/context.store';
import basketService from '@/services/basket.service';
import ConversationalSearchProductDetail from '@/components/ConversationalSearchProductDetail.vue';
import ConversationalSearchPurchasedWith from '@/components/ConversationalSearchPurchasedWith.vue';
import ConversationalSearchShoppingResults from '@/components/ConversationalSearchShoppingResults.vue';
import { contractAmount } from '@/helpers/contractPricing';
import { findImage } from '@/helpers/imageHelper';
import { globalProductRecommendationFilters } from '@/stores/globalProductFilters';
import {
    streamConversationalSearch,
    type AgUiEvent,
    type ConversationalSearchFilters,
    type ConversationalSearchMessage,
    type ConversationalSearchProduct,
    type ConversationalSearchProductDetailActivity,
    type ConversationalSearchShoppingAction,
    type ConversationalSearchShoppingActivity,
    type ConversationalSearchState,
} from '@/helpers/conversationalSearchApi';

type TextEntry = ConversationalSearchMessage & { role: 'user' | 'assistant' };
type ShoppingEntry = {
    id: string;
    role: 'activity';
    activityType: 'SHOPPING_RESULTS';
    content: ConversationalSearchShoppingActivity;
};
type ProductDetailEntry = {
    id: string;
    role: 'activity';
    activityType: 'PRODUCT_DETAIL';
    content: ConversationalSearchProductDetailActivity;
};
type PurchasedWithEntry = {
    id: string;
    role: 'activity';
    activityType: 'PURCHASED_WITH';
    content: {
        status: 'ready';
        products: ConversationalSearchProduct[];
        currency: string;
    };
};
type ChatEntry = TextEntry | ShoppingEntry | ProductDetailEntry | PurchasedWithEntry;

const emit = defineEmits<{
    openSearch: [query: string];
    closed: [];
    resumed: [];
}>();

const open = ref(false);
const suspendedForProduct = ref(false);
let savedConversationScroll = 0;
const input = ref('');
const entries = ref<ChatEntry[]>([]);
const state = ref<ConversationalSearchState>({ searchTerm: '', filters: {} });
const loading = ref(false);
const error = ref('');
const filtersVisible = ref<Record<string, boolean>>({});
const scrollContainer = ref<HTMLElement | null>(null);
const inputElement = ref<HTMLInputElement | null>(null);

let threadId = crypto.randomUUID();
let abortController = new AbortController();
let bodyScrollPosition = 0;
let bodyScrollLocked = false;
let pendingPurchasedWithProduct: ConversationalSearchProduct | undefined;
const handledBagOperations = new Set<string>();

const canUseConversationalSearch = computed(() => contextStore.isConfigured.value);

function openWithPrompt(prompt: string) {
    suspendedForProduct.value = false;
    open.value = true;
    error.value = '';
    input.value = prompt.trim();

    if (entries.value.length === 0) {
        entries.value.push(welcomeMessage());
    }

    focusInput();
}

defineExpose({ openWithPrompt, resetConversation });

function navigateToProduct() {
    savedConversationScroll = scrollContainer.value?.scrollTop ?? 0;
    suspendedForProduct.value = true;
    open.value = false;
    emit('closed');
}

async function resumeConversation() {
    suspendedForProduct.value = false;
    open.value = true;
    emit('resumed');
    await nextTick();
    scrollContainer.value?.scrollTo({ top: savedConversationScroll });
    focusInput();
}

function close() {
    open.value = false;
    suspendedForProduct.value = false;
    clearConversation();
    emit('closed');
}

function switchToSearch() {
    suspendedForProduct.value = false;
    const query = input.value || state.value.searchTerm;
    open.value = false;
    unlockBodyScroll();
    emit('openSearch', query);
}

function resetConversation() {
    clearConversation();
    focusInput();
}

function clearConversation() {
    suspendedForProduct.value = false;
    abortController.abort();
    abortController = new AbortController();
    threadId = crypto.randomUUID();
    handledBagOperations.clear();
    pendingPurchasedWithProduct = undefined;
    input.value = '';
    error.value = '';
    loading.value = false;
    entries.value = [welcomeMessage()];
    state.value = { searchTerm: '', filters: {} };
    filtersVisible.value = {};
}

async function submit() {
    const content = input.value.trim();
    if (!content || loading.value || !canUseConversationalSearch.value) {
        return;
    }

    entries.value.push({ id: crypto.randomUUID(), role: 'user', content });
    input.value = '';
    await run();
}

async function refine(activity: ShoppingEntry, action: ConversationalSearchShoppingAction) {
    if (loading.value) {
        return;
    }

    await run({ ...action, groupId: activity.content.groupId ?? undefined }, activity.id);
}

async function run(shoppingAction?: ConversationalSearchShoppingAction, activityMessageId?: string) {
    error.value = '';
    loading.value = true;
    pendingPurchasedWithProduct = undefined;
    abortController.abort();
    const controller = new AbortController();
    abortController = controller;
    await scrollToBottom();

    try {
        await streamConversationalSearch(contextStore.context.value.datasetId, {
            threadId,
            runId: crypto.randomUUID(),
            messages: entries.value
                .filter((entry): entry is TextEntry => entry.role !== 'activity')
                .filter(entry => entry.content.trim().length > 0)
                .slice(-32)
                .map(({ role, content }) => ({ role, content })),
            state: state.value,
            forwardedProps: {
                apiKey: contextStore.context.value.apiKey,
                shopContext: {
                    language: contextStore.language.value,
                    currency: contextStore.currencyCode.value,
                    user: contextStore.user.value,
                },
                selectedProductProperties: contextStore.selectedProductProperties,
                selectedVariantProperties: {
                    displayName: true,
                    pricing: true,
                    allData: true,
                } as SelectedVariantPropertiesSettings,
                take: 8,
                supportsSearchGroups: true,
                shoppingAction,
                activityMessageId,
                productContext: productContext(activityMessageId),
                propertyDefinitions: contextStore.context.value.conversationalSearchProperties ?? [],
            },
        }, applyEvent, controller.signal);

        const purchasedProduct = pendingPurchasedWithProduct;
        pendingPurchasedWithProduct = undefined;
        if (purchasedProduct) {
            void addPurchasedWithRecommendations(purchasedProduct);
        }
    }
    catch (exception) {
        if (controller.signal.aborted) {
            settleActivities('cancelled');
            return;
        }

        settleActivities('error');
        error.value = exception instanceof Error ? exception.message : 'Conversational search failed.';
    }
    finally {
        if (!controller.signal.aborted) {
            loading.value = false;
            await scrollToBottom();
            focusInput();
        }
    }
}

// Assistant summaries contain only a display amount. Read eligible catalog rows before rendering or buying.
async function scopedProducts(ids: string[]) {
    const products = new Map<string, ProductResult>();
    const distinct = [...new Set(ids)];
    if (!distinct.length) return products;
    const signal = abortController.signal;
    const request = new ProductSearchBuilder(contextStore.defaultSettings)
        .setSelectedProductProperties(contextStore.selectedProductProperties)
        .filters(f => {
            f.addProductIdFilter(distinct);
            contextStore.productAvailabilityFilters(f);
        })
        .pagination(p => p.setPageSize(distinct.length))
        .build();
    const response = await contextStore.getSearcher().searchProducts(request, { abortSignal: signal });
    signal.throwIfAborted();
    if (response) contextStore.assertApiCall(response);
    for (const product of response?.results ?? []) {
        if (product.productId) products.set(product.productId, product);
    }
    return products;
}

async function applyEvent(event: AgUiEvent) {
    if (event.type === 'STATE_SNAPSHOT' && event.snapshot) {
        state.value = event.snapshot;
    }
    else if (event.type === 'TEXT_MESSAGE_START' && event.messageId && !findEntry(event.messageId)) {
        entries.value.push({ id: event.messageId, role: 'assistant', content: '' });
    }
    else if (event.type === 'TEXT_MESSAGE_CONTENT' && event.messageId && event.delta) {
        const entry = findEntry(event.messageId);
        if (entry && entry.role !== 'activity') {
            entry.content += event.delta;
        }
    }
    else if (event.type === 'ACTIVITY_SNAPSHOT' && event.messageId && event.activityType === 'SHOPPING_RESULTS') {
        const content = event.content as ConversationalSearchShoppingActivity;
        const pricing = contextStore.pricingContext;
        if (pricing && content.result) {
            const result = content.result;
            const products = result.products ?? [];
            const recommendations = result.recommendations ?? [];
            const rows = await scopedProducts([...products, ...recommendations].map(p => p.id));
            const resolve = (items: ConversationalSearchProduct[]) => items.flatMap(item => {
                const row = rows.get(item.id);
                const price = row && contractAmount(row, pricing);
                if (price == null || price < (content.filters.minPrice ?? -Infinity)
                    || price > (content.filters.maxPrice ?? Infinity)) return [];
                return [{ ...item, price }];
            });
            content.result = { ...result, products: resolve(products), recommendations: resolve(recommendations) };
        }
        upsertActivity({
            id: event.messageId,
            role: 'activity',
            activityType: 'SHOPPING_RESULTS',
            content,
        }, event.replace);
    }
    else if (event.type === 'ACTIVITY_SNAPSHOT' && event.messageId && event.activityType === 'PRODUCT_DETAIL') {
        const content = event.content as ConversationalSearchProductDetailActivity;
        const pricing = contextStore.pricingContext;
        if (pricing) {
            const row = (await scopedProducts([content.product.id])).get(content.product.id);
            const price = row && contractAmount(row, pricing);
            if (price == null) return;
            content.product = { ...content.product, price };
        }
        upsertActivity({
            id: event.messageId,
            role: 'activity',
            activityType: 'PRODUCT_DETAIL',
            content,
        }, event.replace);
    }
    else if (event.type === 'CUSTOM' && event.name === 'shopping.ui') {
        const value = event.value as { activityMessageId?: string; filtersVisible?: boolean };
        if (value.activityMessageId && value.filtersVisible !== undefined) {
            filtersVisible.value[value.activityMessageId] = value.filtersVisible;
        }
    }
    else if (event.type === 'CUSTOM' && event.name === 'shopping.bag.add') {
        const value = event.value as {
            operationId?: string;
            product?: ConversationalSearchProduct;
            quantity?: number;
        };
        if (value.product && (!value.operationId || !handledBagOperations.has(value.operationId))) {
            if (value.operationId) {
                handledBagOperations.add(value.operationId);
            }

            if (await addProductToBasket(value.product, Math.max(1, value.quantity ?? 1))) {
                pendingPurchasedWithProduct = value.product;
            }
        }
    }
    else if (event.type === 'RUN_ERROR') {
        settleActivities('error');
        error.value = event.message || 'Conversational search failed.';
    }

    void scrollToBottom();
}

function upsertActivity(entry: ShoppingEntry | ProductDetailEntry, replace = true) {
    const index = entries.value.findIndex(candidate => candidate.id === entry.id);
    if (index < 0) {
        entries.value.push(entry);
        return;
    }

    if (replace !== false && entries.value[index]?.role === 'activity') {
        entries.value.splice(index, 1, entry);
    }
}

function findEntry(id: string) {
    return entries.value.find(entry => entry.id === id);
}

function settleActivities(status: 'error' | 'cancelled') {
    for (const entry of entries.value) {
        if (entry.role === 'activity' && entry.content.status === 'searching') {
            entry.content.status = status;
        }
    }
}

function productContext(activityId?: string) {
    const relevantEntries = entries.value.filter((entry): entry is ShoppingEntry =>
        entry.role === 'activity'
        && entry.activityType === 'SHOPPING_RESULTS'
        && (!activityId || entry.id === activityId));
    const latest = relevantEntries[relevantEntries.length - 1];
    const groupIds = new Set(state.value.searches?.map(group => group.id) ?? []);
    const selectedEntries = latest?.content.groupId && !activityId
        ? [...new Map(relevantEntries
            .filter(entry => entry.content.groupId && groupIds.has(entry.content.groupId))
            .map(entry => [entry.content.groupId, entry])).values()]
        : latest ? [latest] : [];

    return {
        productIds: [...new Set(selectedEntries.flatMap(entry =>
            entry.content.result?.products.map(product => product.id) ?? []))].slice(0, 60),
    };
}

async function addProductToBasket(
    product: ConversationalSearchProduct,
    quantity = 1,
) {
    const pricing = contextStore.pricingContext;
    try {
        const row = pricing ? (await scopedProducts([product.id])).get(product.id) : toBasketProduct(product);
        if (!row || !await basketService.addProduct({ product: row, quantityDelta: quantity, pricing })) {
            toast.error('This product has no active price for this customer.');
            return false;
        }
        toast.success(`${product.name} added to the cart`);
        return true;
    } catch {
        if (!abortController.signal.aborted) toast.error('Could not add this product to the cart.');
        return false;
    }
}

async function addPurchasedWithRecommendations(product: ConversationalSearchProduct) {
    const recommendationThreadId = threadId;
    const signal = abortController.signal;
    const request = new PurchasedWithProductBuilder(contextStore.defaultSettings)
        .product({ productId: product.id })
        .setSelectedProductProperties(contextStore.selectedProductProperties)
        .setSelectedVariantProperties({ allData: true })
        .setNumberOfRecommendations(4)
        .allowProductsCurrentlyInCart(false)
        .filters(builder => globalProductRecommendationFilters(builder))
        .build();

    try {
        const response = await contextStore.getRecommender()
            .recommendPurchasedWithProduct(request, { abortSignal: signal });
        contextStore.assertApiCall(response);

        if (signal.aborted || recommendationThreadId !== threadId) {
            return;
        }

        const products = (response?.recommendations ?? [])
            .map(toConversationalProduct)
            .filter((recommendation): recommendation is ConversationalSearchProduct => recommendation !== null);
        if (products.length === 0) {
            return;
        }

        entries.value.push({
            id: crypto.randomUUID(),
            role: 'activity',
            activityType: 'PURCHASED_WITH',
            content: {
                status: 'ready',
                products,
                currency: contextStore.currencyCode.value,
            },
        });
        await scrollToBottom();
    }
    catch (exception) {
        if (!signal.aborted) {
            console.warn('Unable to load purchased-with recommendations.', exception);
        }
    }
}

function toConversationalProduct(product: ProductResult): ConversationalSearchProduct | null {
    if (!product.productId) {
        return null;
    }

    const pricing = contextStore.pricingContext;
    const price = pricing ? contractAmount(product, pricing) : product.salesPrice;
    if (pricing && price == null) return null;
    return {
        id: product.productId,
        name: product.displayName ?? product.productId,
        brand: product.brand?.displayName ?? '',
        brandId: product.brand?.id ?? undefined,
        category: '',
        price: price ?? null,
        image: findImage(product),
        description: '',
    };
}

function toBasketProduct(product: ConversationalSearchProduct) {
    return {
        productId: product.id,
        displayName: product.name,
        salesPrice: product.price,
        listPrice: product.price,
        brand: product.brand
            ? {
                id: product.brandId ?? product.brand,
                displayName: product.brand,
            }
            : null,
        data: product.image
            ? { Image: DataValueFactory.string(product.image) }
            : {},
    } as ProductResult;
}

function welcomeMessage(): TextEntry {
    return {
        id: crypto.randomUUID(),
        role: 'assistant',
        content: 'What can I help you find today?',
    };
}

async function scrollToBottom() {
    await nextTick();
    scrollContainer.value?.scrollTo({ top: scrollContainer.value.scrollHeight, behavior: 'smooth' });
}

function focusInput() {
    if (open.value) {
        nextTick(() => inputElement.value?.focus());
    }
}

function lockBodyScroll() {
    bodyScrollPosition = window.scrollY;
    bodyScrollLocked = true;
    window.document.documentElement.classList.add('overflow-hidden');
    window.document.body.classList.add('overflow-hidden');
    window.document.body.classList.add('xl:pr-[17px]');
    window.document.body.style.position = 'fixed';
    window.document.body.style.top = `-${bodyScrollPosition}px`;
    window.document.body.style.width = '100%';
}

function unlockBodyScroll() {
    if (!bodyScrollLocked) {
        return;
    }

    bodyScrollLocked = false;
    window.document.documentElement.classList.remove('overflow-hidden');
    window.document.body.classList.remove('overflow-hidden');
    window.document.body.classList.remove('xl:pr-[17px]');
    window.document.body.style.removeProperty('position');
    window.document.body.style.removeProperty('top');
    window.document.body.style.removeProperty('width');
    window.scrollTo(0, bodyScrollPosition);
}

// A suspended conversation can contain prices from the previously selected company.
watch(contextStore.activeContextRevision, close);

watch(open, value => {
    if (value) {
        lockBodyScroll();
        focusInput();
    }
    else {
        unlockBodyScroll();
    }
});

onBeforeUnmount(() => {
    abortController.abort();
    unlockBodyScroll();
});
</script>

<template>
    <Teleport to="#modal">
        <button
            v-if="suspendedForProduct && !open"
            type="button"
            class="fixed bottom-5 right-5 z-[1002] rounded-full bg-brand-600 px-5 py-3 text-sm font-semibold text-white shadow-lg hover:bg-brand-700"
            @click="resumeConversation">
            Back to Shopping Assistant
        </button>
        <div v-if="open" class="modal">
            <section class="flex h-full w-full flex-col bg-white">
                <nav class="sticky top-0 z-10 border-b border-slate-200 bg-white px-2" aria-label="Discovery mode">
                    <div class="container mx-auto flex items-center gap-2 xl:px-0">
                        <div class="flex min-w-0" role="tablist">
                            <button type="button" role="tab" aria-selected="false"
                                class="flex-1 rounded-none border-b-2 border-transparent bg-transparent px-4 py-3 text-sm font-semibold text-slate-600 shadow-none hover:border-slate-300 hover:text-slate-900"
                                @click="switchToSearch">
                                Search
                            </button>
                            <button type="button" role="tab" aria-selected="true"
                                class="flex-1 whitespace-nowrap rounded-none border-b-2 border-brand-500 bg-transparent px-4 py-3 text-sm font-semibold text-brand-700 shadow-none">
                                <span class="sm:hidden">Assistant</span>
                                <span class="hidden sm:inline">Shopping Assistant</span>
                            </button>
                        </div>
                        <div class="grow"></div>
                        <button type="button"
                            class="inline-flex shrink-0 items-center gap-2 rounded-full bg-transparent px-2 py-2 text-slate-500 shadow-none hover:bg-slate-100 hover:text-slate-800 sm:px-3"
                            title="New conversation" aria-label="Start a new conversation" @click="resetConversation">
                            <PencilSquareIcon class="h-5 w-5" />
                            <span class="hidden text-sm font-semibold sm:inline">New conversation</span>
                        </button>
                        <button type="button"
                            class="shrink-0 rounded-full bg-transparent p-2 text-slate-500 shadow-none hover:bg-slate-100 hover:text-slate-800"
                            title="Close" aria-label="Close shopping assistant" @click="close">
                            <XMarkIcon class="h-6 w-6" />
                        </button>
                    </div>
                </nav>

                <div ref="scrollContainer" class="flex-1 overflow-y-auto">
                    <div class="container mx-auto flex flex-col gap-5 px-2 py-6 xl:px-0">
                        <template v-for="entry in entries" :key="entry.id">
                            <article v-if="entry.role !== 'activity'" class="flex"
                                :class="entry.role === 'user' ? 'justify-end' : 'justify-start'">
                                <p v-if="entry.content"
                                    class="max-w-[min(38rem,90%)] whitespace-pre-wrap rounded-2xl px-4 py-3 text-sm leading-6 shadow-sm"
                                    :class="entry.role === 'user' ? 'rounded-br-sm bg-brand-600 text-white' : 'rounded-bl-sm bg-white text-slate-700'">
                                    {{ entry.content }}
                                </p>
                            </article>

                            <ConversationalSearchShoppingResults v-else-if="entry.activityType === 'SHOPPING_RESULTS'"
                                :activity="entry.content" :currency="contextStore.currencyCode.value"
                                :language="contextStore.language.value" :loading="loading || !!(entry.content.groupId && !state.searches?.some(group => group.id === entry.content.groupId))"
                                :filters-visible="filtersVisible[entry.id] ?? false"
                                @update:filters-visible="filtersVisible[entry.id] = $event"
                                @refine="refine(entry, $event)" @add="addProductToBasket" @navigate="navigateToProduct" />

                            <ConversationalSearchProductDetail v-else-if="entry.activityType === 'PRODUCT_DETAIL'"
                                :activity="entry.content" :language="contextStore.language.value"
                                @add="addProductToBasket" @navigate="navigateToProduct" />

                            <ConversationalSearchPurchasedWith v-else-if="entry.activityType === 'PURCHASED_WITH'"
                                :products="entry.content.products" :currency="entry.content.currency"
                                :language="contextStore.language.value" @add="addProductToBasket" @navigate="navigateToProduct" />
                        </template>

                        <div v-if="loading && !entries.some(entry => entry.role === 'assistant' && !entry.content)"
                            class="flex w-fit items-center gap-2 rounded-2xl bg-white px-4 py-3 text-sm text-slate-500 shadow-sm">
                            <span class="h-2 w-2 animate-pulse rounded-full bg-brand-500" /> Thinking…
                        </div>
                    </div>
                </div>

                <form class="border-t border-slate-200 bg-white px-2 py-4" @submit.prevent="submit">
                    <div class="container mx-auto xl:px-0">
                        <p v-if="error"
                            class="mb-3 rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700">
                            {{ error }}
                        </p>
                        <div
                            class="flex items-center gap-2 rounded-full border border-slate-200 bg-white p-1.5 pl-4 shadow-sm focus-within:border-brand-400 focus-within:ring-2 focus-within:ring-brand-100">
                            <input ref="inputElement" v-model="input" type="text"
                                class="min-w-0 flex-1 !border-0 !bg-transparent !p-0 !shadow-none focus:!ring-0"
                                placeholder="Describe what you are looking for…" :disabled="loading">
                            <button type="submit"
                                class="inline-flex shrink-0 items-center justify-center rounded-full bg-brand-600 text-white hover:bg-brand-700 disabled:bg-slate-300"
                                :disabled="loading || !input.trim()" title="Send" aria-label="Send message">
                                <PaperAirplaneSolidIcon class="h-5 w-5"
                                    :class="loading || !input.trim() ? 'text-slate-600' : 'text-white'" />
                            </button>
                        </div>
                    </div>
                </form>
            </section>
        </div>
    </Teleport>
</template>

<style scoped>
.modal {
    background-color: #fff;
    height: calc(100% - var(--header-height, 132px) + 1px);
    isolation: isolate;
    left: 0;
    overflow: hidden;
    position: fixed;
    scrollbar-gutter: stable;
    top: calc(var(--header-height, 132px) - 1px);
    width: 100%;
    z-index: 1001;
}
</style>
