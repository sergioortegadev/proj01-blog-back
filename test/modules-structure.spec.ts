/**
 * backend/test/modules-structure.spec.ts
 * US-08-02-AC-01 (FR-24-AC-01): los 7 módulos LIT-19 (CV-11) existen y no hay
 * dependencias circulares entre ellos (CV-19b).
 */
import * as fs from 'fs';
import * as path from 'path';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const SRC = path.join(__dirname, '..', 'src');

const LIT19_MODULES = [
  'auth',
  'users',
  'articles',
  'taxonomies',
  'comments',
  'notifications',
  'storage',
] as const;

type ModuleName = (typeof LIT19_MODULES)[number];

function moduleFile(name: ModuleName): string {
  return path.join(SRC, name, `${name}.module.ts`);
}

function readModuleSource(name: ModuleName): string {
  return fs.readFileSync(moduleFile(name), 'utf8');
}

/** Extrae los imports de otros módulos de negocio desde el código fuente. */
function businessImports(source: string): string[] {
  const found: string[] = [];
  for (const name of LIT19_MODULES) {
    const re = new RegExp(`from ['"].*/${name}/${name}\\.module['"]`);
    if (re.test(source)) found.push(name);
  }
  return found;
}

describe('estructura de módulos LIT-19 (US-08-02-AC-01, CV-11, CV-19b)', () => {
  it('existen los 7 módulos LIT-19 con @Module() registrable', () => {
    for (const name of LIT19_MODULES) {
      const file = moduleFile(name);
      expect(fs.existsSync(file)).toBe(true);
      const source = fs.readFileSync(file, 'utf8');
      expect(source).toMatch(/@Module\(/);
      expect(source).toMatch(new RegExp(`export class \\w*Module`));
    }
  });

  it('AppModule importa los 7 módulos LIT-19 (CV-11)', () => {
    const appModule = fs.readFileSync(path.join(SRC, 'app.module.ts'), 'utf8');
    for (const name of LIT19_MODULES) {
      expect(appModule).toMatch(new RegExp(`import.*${name}/${name}\\.module`));
    }
  });

  it('sin dependencias circulares entre los 7 módulos (CV-19b)', () => {
    const graph = new Map<ModuleName, string[]>();
    for (const name of LIT19_MODULES) {
      graph.set(name, businessImports(readModuleSource(name)));
    }
    // Detección de ciclos: DFS con colores
    const WHITE = 0, GRAY = 1, BLACK = 2;
    const color = new Map<ModuleName, number>(LIT19_MODULES.map((m) => [m, WHITE]));
    let cycleFound = false;

    const visit = (node: ModuleName): void => {
      if (cycleFound) return;
      color.set(node, GRAY);
      for (const dep of graph.get(node) ?? []) {
        const depName = dep as ModuleName;
        const depColor = color.get(depName) ?? WHITE;
        if (depName === node || depColor === GRAY) {
          cycleFound = true;
          return;
        }
        if (depColor === WHITE) visit(depName);
      }
      color.set(node, BLACK);
    };

    for (const m of LIT19_MODULES) {
      if (color.get(m) === WHITE) visit(m);
    }
    expect(cycleFound).toBe(false);
  });

  it('cada módulo es registrable de forma independiente (sin imports cruzados de negocio)', () => {
    // Excepción OHS sancionada por el plan (CV-P16, ADR-012, BD-04,
    // OQ-6292f98a): UsersModule importa StorageModule para validar el
    // avatarUrl del perfil contra la colección images. Unidireccional
    // (users → storage), sin ciclo (verificado en el test anterior).
    const OHS_ALLOWED: Record<ModuleName, string[]> = {
      auth: [],
      users: ['storage'],
      articles: [],
      taxonomies: [],
      comments: [],
      notifications: [],
      storage: [],
    };
    for (const name of LIT19_MODULES) {
      const imports = businessImports(readModuleSource(name));
      expect(imports).toEqual(OHS_ALLOWED[name]);
    }
  });
});
