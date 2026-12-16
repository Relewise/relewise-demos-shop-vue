<script setup lang="ts">
import { BuildingOffice2Icon, ChevronDownIcon, HeartIcon, MagnifyingGlassIcon, ShoppingBagIcon, UserCircleIcon } from '@heroicons/vue/24/outline';
import { computed, ref, type PropType } from 'vue';
import SearchOverlay from '../components/SearchOverlay.vue';
import type { NavigationItem } from '@/App.vue';
import SideMenu from '@/components/SideMenu.vue';
import Popover from '@/components/Popover.vue';
import ContextSwitcher from '@/components/ContextSwitcher.vue';
import SessionCockpit from '@/components/SessionCockpit.vue';
import StorefrontLogo from '@/components/StorefrontLogo.vue';
import contextStore from '@/stores/context.store';
import { formatCompanyDetails, formatUserDetails, getSelectedUser, getSelectedUserLabel } from '@/helpers/contextSummary';
import { useResizeObserver } from '@vueuse/core';

defineProps({
    logoUrl: String,
    lineItemsCount: { type: Number, required: true },
    mainCategories: { type: Object as PropType<NavigationItem[]>, required: true },
});

const headerElement = ref<HTMLElement | null>(null);
// Search and chat are teleported outside the header.
useResizeObserver(headerElement, ([entry]) => {
    document.documentElement.style.setProperty('--header-height', `${Math.ceil(entry.target.getBoundingClientRect().height)}px`);
});
const hasActiveDataset = computed(() => contextStore.hasActiveDataset.value);
const currentUsers = computed(() => contextStore.context.value?.users ?? []);
const activeUserLabel = computed(() => {
    return getSelectedUserLabel(currentUsers.value, contextStore.selectedUserIndex.value);
});
const activeUser = computed(() => {
    return getSelectedUser(currentUsers.value, contextStore.selectedUserIndex.value);
});
const activeUserDetails = computed(() => formatUserDetails(activeUser.value));
const hasSelectedCompany = computed(() => !!contextStore.selectedCompany.value);
const activeCompanyLabel = computed(() => contextStore.selectedCompany.value?.id ?? '');
const activeCompanyDetails = computed(() => formatCompanyDetails(contextStore.selectedCompany.value));
</script>

<template>
  <header
    ref="headerElement"
    class="border-b border-slate-200 bg-white text-slate-900"
  >
    <div class="bg-slate-800 text-xs text-slate-200">
      <div class="container mx-auto flex justify-end px-2 xl:px-0">
        <Popover
          v-if="hasActiveDataset"
          placement="bottom-end"
          popper-class="context-switcher-popover"
        >
          <button
            type="button"
            class="flex h-8 max-w-[calc(100vw-2rem)] items-center gap-2 bg-transparent p-0 font-normal text-xs text-inherit shadow-none hover:text-white focus-visible:outline-white sm:gap-4"
          >
            <span
              class="max-w-64 truncate font-medium text-white"
              :title="contextStore.context.value.displayName ?? undefined"
            >{{ contextStore.context.value.displayName }}</span>
            <span class="shrink-0 border-l border-white/20 pl-2 uppercase sm:pl-4">{{ contextStore.language.value }} / {{ contextStore.currencyCode.value }}</span>
            <span class="hidden shrink-0 items-center gap-1.5 sm:flex">
              <span
                class="size-1.5 rounded-full"
                :class="contextStore.tracking.value.enabled ? 'bg-emerald-400' : 'bg-slate-400'"
              />
              {{ contextStore.tracking.value.enabled ? 'Tracking on' : 'Tracking off' }}
            </span>
            <span
              class="hidden min-w-0 items-center gap-1.5 border-l border-white/20 pl-4 md:flex"
              :title="activeUserDetails"
            >
              <UserCircleIcon class="size-4 shrink-0" />
              <span class="max-w-40 truncate">User: {{ activeUserLabel }}</span>
            </span>
            <span
              v-if="hasSelectedCompany"
              class="hidden min-w-0 items-center gap-1.5 md:flex"
              :title="activeCompanyDetails"
            >
              <BuildingOffice2Icon class="size-4 shrink-0" />
              <span class="max-w-40 truncate">Company: {{ activeCompanyLabel }}</span>
            </span>
            <ChevronDownIcon class="size-3.5 shrink-0" />
          </button>
          <template #content>
            <div class="max-h-[80dvh] w-96 max-w-[90vw] overflow-y-auto">
              <ContextSwitcher />
            </div>
          </template>
        </Popover>
        <RouterLink
          v-else
          to="/settings"
          class="flex h-8 items-center gap-2 text-inherit hover:text-white"
        >
          No dataset configured <span class="underline underline-offset-2">Configure in Settings</span>
        </RouterLink>
      </div>
    </div>
    <div class="container mx-auto grid grid-cols-[1fr_auto] items-center gap-x-3 gap-y-2 px-2 py-3 md:grid-cols-[auto_1fr_auto] md:gap-x-6 md:py-4 lg:grid-cols-[1fr_minmax(0,40rem)_1fr] xl:px-0">
      <div class="flex min-w-0 items-center gap-2 sm:gap-5 md:min-w-max">
        <SideMenu :main-categories="mainCategories" />
        <RouterLink
          to="/"
          class="min-w-0 hover:opacity-75"
        >
          <StorefrontLogo
            :logo-url="logoUrl"
            image-class="h-[30px] w-auto max-w-full object-contain object-left sm:max-w-44"
          />
        </RouterLink>
      </div>
      <div class="order-last col-span-2 min-w-0 md:order-none md:col-span-1">
        <SearchOverlay v-if="hasActiveDataset" />
        <div
          v-else
          class="relative"
        >
          <input
            type="text"
            placeholder="Search..."
            disabled
            class="h-10 rounded-lg py-0 pr-10 text-sm shadow-none"
          >
          <MagnifyingGlassIcon class="absolute right-3 top-3 size-4 text-slate-400" />
        </div>
      </div>
      <div class="flex items-center justify-self-end gap-1 text-xs sm:gap-5 xl:gap-8">
        <SessionCockpit v-if="hasActiveDataset" />
        <component
          :is="hasActiveDataset ? 'RouterLink' : 'div'"
          :to="hasActiveDataset ? '/favorites' : undefined"
          class="flex size-10 flex-col items-center justify-center sm:w-14"
          :class="hasActiveDataset ? 'text-slate-900 hover:text-brand-link' : 'text-slate-400 cursor-not-allowed'"
        >
          <HeartIcon class="size-6 stroke-[1.25]" />
          <span class="sr-only sm:not-sr-only">Favorites</span>
        </component>
        <component
          :is="hasActiveDataset ? 'RouterLink' : 'div'"
          :to="hasActiveDataset ? '/cart' : undefined"
          class="relative flex size-10 flex-col items-center justify-center sm:w-14"
          :class="hasActiveDataset ? 'text-slate-900 hover:text-brand-link' : 'text-slate-400 cursor-not-allowed'"
        >
          <ShoppingBagIcon class="size-6 stroke-[1.25]" />
          <span class="sr-only sm:not-sr-only">Cart</span>
          <span
            v-if="hasActiveDataset && lineItemsCount > 0"
            class="absolute -top-1 left-1/2 ml-1 rounded-full bg-brand-700 px-1 text-[11px] leading-4 text-white"
          >
            {{ lineItemsCount }}
          </span>
        </component>
      </div>
    </div>
  </header>
</template>
