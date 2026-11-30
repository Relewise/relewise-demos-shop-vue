import { createApp } from 'vue';
import App from './App.vue';
import router from './router';
import './styling/index.css';
import 'vue-sonner/style.css';
import formatting from './plugins/formatting';
import FloatingVue from 'floating-vue';
import notificationsStore from './stores/notifications.store';
import contextStore from './stores/context.store';
import { describeSessionTrackingRequest } from './helpers/sessionTracking';
import { getSessionTrackingGeneration, recordSessionTrackingSignal } from './stores/sessionCockpit';
import { defineCustomElement } from 'vue';
import ProductFavoriteButton from './components/ProductFavoriteButton.ce.vue';
import ImageWithFallback from './components/ImageWithFallback.vue';

const FavoriteVueElement = defineCustomElement(ProductFavoriteButton);
customElements.define('app-product-favorite-button', FavoriteVueElement);
// Use the recommendation template's styles for the same image renderer used by Vue cards.
customElements.define('app-image-with-fallback', defineCustomElement(ImageWithFallback, { shadowRoot: false }));

declare module 'vue' {
    interface ComponentCustomProperties {
        $format(value: string | number | null | undefined): string;
    }
}

addNetworkInterceptors();

const app = createApp(App);

app
    .use(router)
    .use(formatting)
    .use(FloatingVue);

app.mount('#app');


function addNetworkInterceptors() {
    const { fetch: originalFetch } = window;
    const datasets = contextStore.datasets;

    window.fetch = async(...args) => {
        const [resource, options] = args;
        // Both the storefront tracker and Relewise web components send tracking through fetch.
        const trackingSignal = describeSessionTrackingRequest(resource, options, datasets.value);
        const requestGeneration = getSessionTrackingGeneration();

        try {
            const response = await originalFetch(resource, options);

            if (response.ok && trackingSignal) {
                void recordSessionTrackingSignal(trackingSignal, requestGeneration);
            }

            if (response.status !== 200) {
                notificationsStore.push({
                    type: 'error',
                    title: `An error occurred (${response.status.toString()})`,
                    text: getRelewiseErrorMessage(response.status),
                });
            }

            return response;
        } catch (error) {
            if (!isAbortedRequest(error)) {
                notifyNetworkError(typeof resource === 'string' ? resource : resource instanceof URL ? resource.toString() : undefined);
            }
            throw error;
        }
    };
}

function getRelewiseErrorMessage(status: number) {
    if (status === 400) {
        return 'The app does not support the expected scenario. Contact Relewise for help.';
    }

    if (status === 401) {
        return 'The API Key is invalid or missing the required permissions.';
    }

    if (status === 404) {
        return 'The dataset could not be found. Check that the Dataset ID and Server URL are correct.';
    }

    if (status === 500) {
        return 'There was an unexpected error on your dataset. Contact Relewise for help.';
    }

    if (status === 504) {
        return 'The dataset may still be getting ready. Wait a few seconds, then refresh the page.';
    }

    return 'The request to Relewise failed. Try again, and contact Relewise if the problem continues.';
}

function notifyNetworkError(resource?: string) {
    const requestTarget = extractRequestTarget(resource);
    notificationsStore.push({
        type: 'error',
        title: 'Network error',
        text: requestTarget
            ? `A request to ${requestTarget} failed before the app received a response. This is often caused by CORS, DNS, or connectivity issues.`
            : 'A request failed before the app received a response. This is often caused by CORS, DNS, or connectivity issues.',
    });
}

function isAbortedRequest(error: unknown) {
    if (error instanceof DOMException && error.name === 'AbortError') {
        return true;
    }

    if (typeof error !== 'object' || error === null) {
        return false;
    }

    const abortLikeError = error as { name?: unknown; code?: unknown; message?: unknown };

    return abortLikeError.name === 'AbortError'
        || abortLikeError.code === 'ABORT_ERR'
        || (typeof abortLikeError.message === 'string' && abortLikeError.message.toLowerCase().includes('aborted'));
}

function extractRequestTarget(resource?: string) {
    if (!resource) {
        return null;
    }

    try {
        const url = new URL(resource, window.location.origin);
        return url.origin;
    } catch {
        return resource;
    }
}
