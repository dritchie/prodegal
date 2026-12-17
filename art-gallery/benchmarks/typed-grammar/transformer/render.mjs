import {readFileSync} from 'node:fs';
import {renderPixels} from '../type-only-v1/dist/engine.js';
import {renderHybrid} from '../type-only-v1/dist/hybrid-renderer.js';
const g=JSON.parse(readFileSync(process.argv[2]));
process.stdout.write(Buffer.from((g.version===3?renderHybrid:renderPixels)(g,192)));
