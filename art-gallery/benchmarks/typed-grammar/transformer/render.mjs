import {readFileSync} from 'node:fs';
import {renderPixels} from '../image-dag-review/dist/engine.js';
import {renderHybrid} from '../image-dag-review/dist/hybrid-renderer.js';
const g=JSON.parse(readFileSync(process.argv[2]));
process.stdout.write(Buffer.from((g.version===3?renderHybrid:renderPixels)(g,192)));
