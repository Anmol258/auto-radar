import { scrapeAutoScout24 } from './autoscout24.js';
import { scrapeKleinanzeigen } from './kleinanzeigen.js';
import { scrapeMobileDe } from './mobilede.js';
import type { SearchProfile } from './types.js';

const sampleProfile: SearchProfile = {
  id: 'sample-frankfurt',
  name: 'Sample Frankfurt (PLZ 60311, 50km, max 10k €, max 120k km)',
  enabled: true,
  plz: '60311',
  radiusKm: 50,
  maxPrice: 10000,
  minPrice: 1500,
  maxMileage: 120000,
  minMileage: null,
  make: '',
  model: '',
  minYear: null,
  fuel: '',
};

async function runTests(): Promise<void> {
  console.log('Testing scrapers with:', sampleProfile.name);
  console.log('------------------------------------------------------------');

  const tests = [
    { name: 'Kleinanzeigen', fn: () => scrapeKleinanzeigen(sampleProfile) },
    { name: 'AutoScout24', fn: () => scrapeAutoScout24(sampleProfile) },
    { name: 'mobile.de', fn: () => scrapeMobileDe(sampleProfile) },
  ];

  for (const test of tests) {
    const start = Date.now();
    const res = await test.fn();
    const ms = Date.now() - start;

    console.log(`\n[${test.name}] status=${res.status.toUpperCase()} http=${res.httpStatus ?? 'n/a'} count=${res.listings.length} (${ms}ms)`);
    console.log(`  URL: ${res.requestUrl}`);
    if (res.error) {
      console.log(`  Note/Error: ${res.error}`);
    }

    for (const sample of res.listings.slice(0, 3)) {
      console.log(
        `  * ${sample.title} | ${sample.priceEur != null ? `${sample.priceEur} €` : 'VB'} | ${sample.mileageKm != null ? `${sample.mileageKm} km` : '? km'} | ${sample.location}`
      );
      console.log(`    ${sample.url}`);
    }
  }
}

runTests().catch((err) => {
  console.error(err);
  process.exit(1);
});
