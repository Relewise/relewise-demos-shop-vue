<template>
  <div
    id="content-page"
    class="container entity-page mx-auto px-2 lg:p-0"
  >
    <div
      v-if="content"
      class="mb-16"
    >
      <Breadcrumb
        v-if="breadcrumb"
        :breadcrumb="breadcrumb"
        :product="content"
      />
      <div class="flex flex-wrap xl:flex-nowrap gap-8 xl:gap-20 mt-3">
        <div class="relative flex overflow-hidden w-full xl:w-1/2 justify-center">
          <div>
            <Image
              v-if="findImage(content)"
              :entity="content"
            />
          </div>
        </div>

        <div class="bg-white xl:w-1/2">
          <div>
            <ContentSentimentButtons :content="content" />
            <h1 class="text-4xl mb-4 font-semibold">
              {{ content.displayName }}
            </h1>

            <div v-if="content.data?.Body?.value">
              <div
                class="content-body"
                v-html="content.data?.Body?.value"
              />
            </div>
          </div>
        </div>
      </div>
      <relewise-products-viewed-after-viewing-content
        :key="content.contentId"
        :content-id="content.contentId"
        slider
        slider-controls
        slider-markers
        :displayed-at-location="contextStore.defaultSettings.displayedAtLocation"
        :number-of-recommendations="contextStore.numberOfProductsToRecommend"
      >
        <h2
          slot="before-results"
          class="mt-16 text-2xl font-semibold"
        >
          Products viewed after viewing content
        </h2>
      </relewise-products-viewed-after-viewing-content>
    </div>
  </div>
</template>

<script lang="ts" setup>
import contextStore from '@/stores/context.store';
import { ContentSearchBuilder, type CategoryNameAndIdResult, type ContentResult } from '@relewise/client';
import { ref, watch } from 'vue';
import { useRoute } from 'vue-router';
import Breadcrumb from '../components/Breadcrumb.vue';
import Image from '../components/Image.vue';
import trackingService from '@/services/tracking.service';
import { findImage } from '@/helpers/imageHelper';
import ContentSentimentButtons from '@/components/ContentSentimentButtons.vue';

const content = ref<ContentResult | null | undefined>(null);
const route = useRoute();
const breadcrumb = ref<CategoryNameAndIdResult[] | undefined>();
async function init() {
    const id = route.params.id;
    if (id && !Array.isArray(id)) {
        trackingService.trackContentView(id);

        const request = new ContentSearchBuilder(contextStore.defaultSettings)
            .setContentProperties(contextStore.selectedContentProperties)
            .filters(f => f.addContentIdFilter([id]))
            .pagination(p => p.setPageSize(1))
            .build();

        const searcher = contextStore.getSearcher();
        content.value = (await searcher.searchContents(request))?.results![0];
        if (content.value?.categoryPaths) {
            // Taking the first path on the product to render the breadcrumb
            breadcrumb.value = content.value?.categoryPaths[0]?.pathFromRoot ?? [];
        }
    }
}

init();

watch(route, () => {
    init();
});

</script>
