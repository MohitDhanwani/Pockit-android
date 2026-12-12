// Test-only module hooks so pure src/lib code can run under `node --test` with
// TypeScript transpiled on the fly:
//  - resolves extensionless relative imports to `.ts` / `.tsx` / `/index.ts`
//  - stubs React Native-only packages (icons) that pure code transitively imports
// Usage: node --import ./src/lib/__tests__/setup.mjs --test 'src/lib/__tests__/*.test.ts'
import { existsSync, readFileSync } from 'node:fs';
import { createRequire, registerHooks } from 'node:module';
import { fileURLToPath } from 'node:url';

// Use the project's TypeScript to transpile (elides type-only imports that Node's
// built-in type stripping would otherwise keep as runtime imports).
const ts = createRequire(import.meta.url)('typescript');

const STUBBED = new Set(['lucide-react-native', 'react-native', '@expo/vector-icons']);
const STUB_URL = 'stub:rn';

registerHooks({
  resolve(specifier, context, nextResolve) {
    if (STUBBED.has(specifier)) {
      const parent = context.parentURL ?? '';
      return {
        url: `${STUB_URL}?pkg=${encodeURIComponent(specifier)}&parent=${encodeURIComponent(parent)}`,
        shortCircuit: true,
        format: 'module',
      };
    }
    if ((specifier.startsWith('./') || specifier.startsWith('../')) && context.parentURL) {
      const base = new URL(specifier, context.parentURL);
      const path = fileURLToPath(base);
      if (!existsSync(path) || !/\.[cm]?[jt]sx?$/.test(path)) {
        for (const suffix of ['.ts', '.tsx', '/index.ts']) {
          if (existsSync(path + suffix)) {
            return { url: base.href + suffix, shortCircuit: true };
          }
        }
      }
    }
    return nextResolve(specifier, context);
  },
  load(url, context, nextLoad) {
    if (url.startsWith(STUB_URL)) {
      // Export every named binding the importer asks for from this package as a no-op.
      const params = new URL(url).searchParams;
      const pkg = params.get('pkg');
      const parent = params.get('parent');
      const names = new Set(['Platform']);
      if (parent && parent.startsWith('file:')) {
        const src = readFileSync(fileURLToPath(parent), 'utf8');
        const re = /import\s*(?:type\s*)?\{([^}]*)\}\s*from\s*['"]([^'"]+)['"]/g;
        for (const m of src.matchAll(re)) {
          if (m[2] !== pkg) continue;
          for (const part of m[1].split(',')) {
            const name = part.trim().replace(/^type\s+/, '').split(/\s+as\s+/)[0].trim();
            if (name && !part.trim().startsWith('type ')) names.add(name);
          }
        }
      }
      return {
        format: 'module',
        shortCircuit: true,
        source:
          'const noop = () => null; export default new Proxy({}, { get: () => noop });' +
          [...names].map((n) => `export const ${n} = noop;`).join(''),
      };
    }
    if (url.startsWith('file:') && /\.tsx?$/.test(url) && !url.includes('/node_modules/')) {
      const path = fileURLToPath(url);
      const out = ts.transpileModule(readFileSync(path, 'utf8'), {
        fileName: path,
        compilerOptions: {
          module: ts.ModuleKind.ESNext,
          target: ts.ScriptTarget.ES2022,
          jsx: ts.JsxEmit.ReactJSX,
          sourceMap: false,
        },
      });
      return { format: 'module', shortCircuit: true, source: out.outputText };
    }
    return nextLoad(url, context);
  },
});
