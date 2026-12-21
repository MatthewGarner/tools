// Keep the focused entry point. New nested suites run without a second registration.
import {volvelleTests,ROOT} from './test-plan.mjs';
import {pathToFileURL} from 'node:url';
import {join} from 'node:path';
for(const file of volvelleTests)await import(pathToFileURL(join(ROOT,file)));
