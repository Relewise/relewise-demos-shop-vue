// Print a TrackProductUpdateRequest for import into a demo dataset.
import { DataValueFactory as value } from '@relewise/client';

const name = text => ({ values: [{ language: { value: 'en' }, text }] });
const money = amount => ({ values: [{ currency: { value: 'DKK' }, amount }] });
function price(scope, amount, end = '2099-12-31T23:59:59Z', currency = 'DKK') {
    return {
        ScopeId: value.string(scope),
        Source: value.string('PriceList'),
        Amount: value.number(amount),
        Currency: value.string(currency),
        DateFrom: value.number(Date.parse('2020-01-01T00:00:00Z')),
        DateTo: value.number(Date.parse(end)),
    };
}

const product = {
    id: 'demo-contract-wrench',
    displayName: name('Contract Demo Wrench'),
    salesPrice: money(100),
    listPrice: money(100),
    categoryPaths: [{ breadcrumbPathStartingFromRoot: [{ id: 'demo-contract-tools', displayName: name('Contract Tools') }] }],
    data: {
        Prices: value.objectCollection([
            price('default', 100),
            price('company-a', 80),
            price('company-b', 90),
            price('company-a', 50, '2023-12-31T23:59:59Z'),
            price('company-a', 10, '2099-12-31T23:59:59Z', 'EUR'),
        ]),
    },
};

console.log(JSON.stringify({ productUpdate: { product, productUpdateKind: 'UpdateAndAppend', variantUpdateKind: 'None', replaceExistingVariants: false } }, null, 2));
