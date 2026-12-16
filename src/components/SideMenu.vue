<script setup lang="ts">
import type { NavigationItem } from '@/App.vue';
import contextStore from '@/stores/context.store';
import { ArrowLeftIcon, ChevronRightIcon, Cog6ToothIcon, XMarkIcon } from '@heroicons/vue/24/outline';
import { computed, nextTick, ref } from 'vue';

const props = defineProps<{ mainCategories: NavigationItem[] }>();

const drawer = ref<HTMLDialogElement>();
const selectedId = ref<string>();
const selected = computed(() => props.mainCategories.find(category => category.id === selectedId.value));
const backButton = ref<HTMLButtonElement>();
let lastTrigger: HTMLButtonElement | null = null;

async function showCategory(id: string, event: MouseEvent) {
    lastTrigger = event.currentTarget as HTMLButtonElement;
    selectedId.value = id;
    await nextTick();
    backButton.value?.focus();
}

async function goBack() {
    selectedId.value = undefined;
    await nextTick();
    lastTrigger?.focus();
}

function closeMenu() {
    drawer.value?.close();
}
</script>

<template>
  <button
    type="button"
    aria-haspopup="dialog"
    aria-label="Menu"
    class="flex h-10 shrink-0 items-center gap-2 rounded-full bg-slate-100 px-3 py-0 font-medium text-slate-900 shadow-none hover:bg-slate-200 sm:px-5"
    @click="drawer?.showModal()"
  >
    <svg
      aria-hidden="true"
      class="size-5"
      viewBox="0 0 20 20"
      stroke="currentColor"
      stroke-width="1.7"
      stroke-linecap="round"
    >
      <path d="M2 4h16M2 10h16M2 16h16" />
    </svg>
    <span class="hidden sm:inline">Menu</span>
  </button>
  <Teleport to="#navigationmodal">
    <dialog
      ref="drawer"
      aria-label="Menu"
      class="fixed inset-0 m-0 h-dvh max-h-none w-full max-w-none bg-transparent p-0 text-slate-900 backdrop:bg-slate-950/40"
      @click.self="closeMenu"
      @close="selectedId = undefined"
    >
      <nav
        aria-label="Store navigation"
        class="flex h-full w-[30rem] max-w-[90vw] flex-col bg-slate-50 px-4 shadow-xl"
      >
        <div class="grid grid-cols-[2.5rem_1fr_2.5rem] items-center gap-2 py-6">
          <button
            v-if="selected"
            ref="backButton"
            type="button"
            aria-label="Back to categories"
            class="rounded-full bg-transparent p-2 text-slate-900 shadow-none hover:bg-slate-200"
            @click="goBack"
          >
            <ArrowLeftIcon class="size-6" />
          </button>
          <span class="col-start-2 text-center text-xl font-medium">
            {{ selected ? selected.category.displayName ?? selected.id : 'Menu' }}
          </span>
          <button
            type="button"
            aria-label="Close menu"
            class="rounded-full bg-transparent p-2 text-slate-900 shadow-none hover:bg-slate-200"
            @click="closeMenu"
          >
            <XMarkIcon class="size-6" />
          </button>
        </div>
        <div
          v-if="selected"
          class="overflow-y-auto overscroll-contain pb-6"
        >
          <ul class="divide-y divide-slate-100 overflow-hidden rounded-xl bg-white">
            <li>
              <RouterLink
                :to="{ name: 'category', params: { id: selected.id } }"
                class="menu-row"
                @click="closeMenu"
              >
                View all
              </RouterLink>
            </li>
            <li
              v-for="child in selected.children"
              :key="child.category.categoryId ?? ''"
            >
              <RouterLink
                :to="{ name: 'sub-category', params: { parent: selected.id, id: child.category.categoryId } }"
                class="menu-row"
                @click="closeMenu"
              >
                {{ child.category.displayName ?? child.category.categoryId }}
              </RouterLink>
            </li>
          </ul>
        </div>
        <div
          v-show="!selected"
          class="overflow-y-auto overscroll-contain pb-6"
        >
          <ul class="divide-y divide-slate-100 overflow-hidden rounded-xl bg-white">
            <li
              v-for="category in mainCategories"
              :key="category.id"
            >
              <button
                v-if="category.children.length"
                type="button"
                class="menu-row"
                @click="showCategory(category.id, $event)"
              >
                {{ category.category.displayName ?? category.id }}
                <ChevronRightIcon class="size-4 shrink-0" />
              </button>
              <RouterLink
                v-else
                :to="{ name: 'category', params: { id: category.id } }"
                class="menu-row"
                @click="closeMenu"
              >
                {{ category.category.displayName ?? category.id }}
              </RouterLink>
            </li>
            <li v-if="contextStore.hasActiveDataset.value && contextStore.context.value.shoppertainmentEnabled">
              <RouterLink
                to="/feed"
                class="menu-row"
                @click="closeMenu"
              >
                Shoppertainment
              </RouterLink>
            </li>
          </ul>
          <RouterLink
            to="/settings"
            class="flex items-center gap-2 px-4 py-4 text-sm text-slate-600 hover:text-brand-link"
            @click="closeMenu"
          >
            <Cog6ToothIcon class="size-5" /> Configure Demo
          </RouterLink>
        </div>
      </nav>
    </dialog>
  </Teleport>
</template>

<style scoped>
@reference "../styling/index.css";

.menu-row {
    @apply flex w-full items-center justify-between gap-3 rounded-none bg-white p-4 text-left text-base font-normal text-slate-900 shadow-none hover:bg-slate-100 focus-visible:-outline-offset-2;
}

@media (prefers-reduced-motion: no-preference) {
    dialog[open] nav {
        transition: transform 200ms ease-out;

        @starting-style {
            transform: translateX(-100%);
        }
    }
}

:global(html:has(#navigationmodal dialog[open])) {
    overflow: hidden;
}
</style>
