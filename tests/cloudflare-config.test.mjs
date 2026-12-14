import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';

test('Cloudflare self-reference matches the deployed Fultrail Worker',()=>{
 const config=JSON.parse(readFileSync(new URL('../wrangler.jsonc',import.meta.url),'utf8'));
 const pkg=JSON.parse(readFileSync(new URL('../package.json',import.meta.url),'utf8'));
 assert.equal(config.name,'fultrail');
 assert.equal(pkg.name,config.name);
 assert.equal(config.services.find(s=>s.binding==='WORKER_SELF_REFERENCE')?.service,config.name);
 assert.equal(config.main,'worker.mjs');
 const worker=readFileSync(new URL('../worker.mjs',import.meta.url),'utf8');
 assert.match(worker,/import handler from '\.\/\.open-next\/worker\.js'/);
 assert.match(worker,/fetch:\s*handler\.fetch/);
 assert.match(worker,/async scheduled\(/);
 assert.deepEqual(config.triggers.crons,['0 9 * * *']);
 assert.equal(config.assets.directory,'.open-next/assets');
 assert.ok(config.compatibility_flags.includes('nodejs_compat'));
 assert.equal(pkg.scripts.build,'npm test && next build');
 assert.equal(pkg.scripts['cf:build'],'opennextjs-cloudflare build');
 assert.equal(pkg.scripts['cf:deploy'],'opennextjs-cloudflare deploy');
 assert.equal(pkg.scripts['cf:upload'],'opennextjs-cloudflare upload');
});
