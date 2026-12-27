// Run with Node 24, from frontend/ (same source files, no Vitest CLI or jsdom).
import { registerHooks } from "node:module";
import { pathToFileURL } from "node:url";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
registerHooks({
  resolve(spec, context, next) {
    if (spec.startsWith('./') && context.parentURL?.endsWith('.test.ts') && !spec.endsWith('.ts')) spec += '.ts';
    return next(spec,context);
  },
  load(url, context, next) {
    if (url.endsWith('.test.ts')) {
      const code = readFileSync(new URL(url),'utf8').replace("import { describe, it, expect } from 'vitest';","import { describe, it } from 'node:test'; import { expect } from 'vitest';");
      return {format:'module-typescript', shortCircuit:true, source:code};
    }
    return next(url,context);
  }
});
for (const name of ['api/transformers','utils/format','utils/permissions']) {
  await import(pathToFileURL(resolve('src',name+'.test.ts')));
}
