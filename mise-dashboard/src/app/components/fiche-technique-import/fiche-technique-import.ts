import { Component, computed, inject, signal } from '@angular/core';
import { HttpClient, HttpErrorResponse } from '@angular/common/http';
import { Router, RouterLink } from '@angular/router';
import { forkJoin, of } from 'rxjs';
import { switchMap } from 'rxjs/operators';

import { FicheTechniqueService } from '../../core/services/fiche-technique.service';
import { IngredientService } from '../../core/services/ingredient.service';
import { RecipeAiService } from '../../core/services/recipe-ai.service';
import { SimpleEntityService } from '../../core/services/simple-entity.service';
import { Category } from '../../core/models/category.model';
import { Station } from '../../core/models/station.model';
import { Ingredient, IngredientPayload } from '../../core/models/ingredient.model';
import { Difficulty, FicheTechnique, FicheTechniquePayload } from '../../core/models/fiche-technique.model';
import {
  ParsedFicheTechnique,
  ParsedFicheTechniqueBlock,
  ParsedIngredientLine,
  parseMultipleFicheTechniques,
} from '../../core/utils/fiche-technique-markdown';
import { slugify } from '../../core/utils/slugify';

const EXAMPLE = `# Crêpes sucrées
Station: Dessert
Catégorie: Brunch
Portions: 8
Difficulté: 2

## Description
Crêpes classiques pour le brunch du dimanche, à servir avec du sucre ou de la confiture.

## Matériel
- Fouet
- Poêle antiadhésive
- Saladier

## Ingrédients
### Pâte
- Farine de blé — 0.5 kg
- Oeufs — 4 pièce
- Lait entier — 0.75 L
### Divers
- Beurre — 0.05 kg

## Mise en place
Sortir le beurre à température ambiante, peser la farine et casser les oeufs avant de commencer.

## Étapes
1. Mélanger la farine et les oeufs dans un saladier.
2. Ajouter le lait progressivement en fouettant.
3. Laisser reposer la pâte au frais. (30 min)
4. Cuire chaque crêpe 1 à 2 minutes de chaque côté. (2 min)

## Dressage
Empiler 3 crêpes pliées en éventail, saupoudrer de sucre glace.

## Conseil du chef
Laisser reposer la pâte au moins 30 minutes pour des crêpes plus moelleuses.

## HACCP
Respecter la chaîne du froid pour le lait et les oeufs.

## Conservation
Se conserve 48h au réfrigérateur dans un contenant hermétique.

# Pain perdu
Station: Dessert
Catégorie: Brunch
Portions: 6
Difficulté: 1

## Ingrédients
- Pain rassis — 6 pièce
- Oeufs — 3 pièce
- Lait entier — 0.3 L

## Étapes
1. Tremper les tranches de pain dans le mélange oeufs-lait.
2. Cuire à la poêle jusqu'à coloration dorée. (4 min)
`;

/** Bornes imposées par l'API (FicheTechniqueController : `between:1,3`) — une valeur hors bornes
 * faisait échouer toute la création ; elle est maintenant signalée dans l'aperçu et ramenée dans
 * la plage à l'enregistrement. */
const DIFFICULTY_MIN = 1;
const DIFFICULTY_MAX = 3;

function clampDifficulty(value: number | null): Difficulty {
  return Math.min(Math.max(value ?? DIFFICULTY_MIN, DIFFICULTY_MIN), DIFFICULTY_MAX) as Difficulty;
}

/**
 * Ingrédients existants dont le nom est probablement le même produit qu'une ligne qui serait
 * sinon créée : l'un des slugs commence par l'autre (« curcuma-frais » / « curcuma »,
 * « jalapeno » / « jalapenos »). Volontairement strict pour ne pas noyer l'aperçu — « Huile »
 * ne propose pas toutes les huiles, seulement un ingrédient nommé exactement « Huile… » préfixe.
 */
export function similarIngredients(name: string, ingredients: Ingredient[], limit = 3): Ingredient[] {
  const key = slugify(name);
  if (key.length < 3) return [];
  return ingredients
    .filter((ingredient) => {
      const candidate = slugify(ingredient.name);
      return candidate !== key && (candidate.startsWith(key) || key.startsWith(candidate));
    })
    .slice(0, limit);
}

interface IngredientMatch {
  line: ParsedIngredientLine;
  existing: Ingredient | null;
  /** Ligne rattachée à un ingrédient existant mais avec une autre unité (ex. « pièce » au lieu de
   * « gousse ») : la quantité est enregistrée telle quelle et serait lue dans l'unité de la base,
   * ce qui fausse le coût matière et la liste de marchandise. */
  unitMismatch: boolean;
  /** Candidats existants proches, seulement pour une ligne qui serait créée. */
  suggestions: Ingredient[];
}

export type ImportMode = 'markdown' | 'recipe';

/** Une ligne "× recette" résolue contre le catalogue de fiches techniques plutôt que celui des
 * ingrédients — pas d'auto-création possible ici (contrairement à un ingrédient manquant), une
 * fiche introuvable est juste ignorée à l'enregistrement (voir buildPayload). */
interface ComponentMatch {
  line: ParsedIngredientLine;
  existing: FicheTechnique | null;
}

interface ResolvedBlock {
  block: ParsedFicheTechniqueBlock;
  matchedStation: Station | null;
  matchedCategory: Category | null;
  ingredientMatches: IngredientMatch[];
  componentMatches: ComponentMatch[];
  difficultyOutOfRange: boolean;
}

@Component({
  selector: 'app-fiche-technique-import',
  imports: [RouterLink],
  templateUrl: './fiche-technique-import.html',
  styleUrl: './fiche-technique-import.css',
})
export class FicheTechniqueImport {
  private readonly http = inject(HttpClient);
  private readonly ficheTechniqueService = inject(FicheTechniqueService);
  private readonly ingredientService = inject(IngredientService);
  private readonly categoryService = new SimpleEntityService<Category>(this.http, 'categories');
  private readonly stationService = new SimpleEntityService<Station>(this.http, 'stations');
  private readonly router = inject(Router);
  private readonly recipeAiService = inject(RecipeAiService);

  readonly difficultyMax = DIFFICULTY_MAX;

  mode = signal<ImportMode>('markdown');
  markdownText = signal(EXAMPLE);
  categories = signal<Category[]>([]);
  stations = signal<Station[]>([]);
  ingredients = signal<Ingredient[]>([]);
  fiches = signal<FicheTechnique[]>([]);
  saving = signal(false);
  errorMessage = signal<string | null>(null);
  /** Résultat du dernier chargement de fichiers (noms chargés, fichiers illisibles). */
  fileMessage = signal<string | null>(null);

  /** Onglet « Copier une recette » : texte brut collé depuis un site, converti par Claude côté API. */
  recipeText = signal('');
  recipeServings = signal(10);
  converting = signal(false);
  convertError = signal<string | null>(null);
  /** null tant que le statut n'est pas chargé ; chargé seulement à l'ouverture de l'onglet. */
  aiConfigured = signal<boolean | null>(null);

  constructor() {
    this.categoryService.list().subscribe((items) => this.categories.set(items));
    this.stationService.list().subscribe((items) => this.stations.set(items));
    this.ingredientService.list().subscribe((items) => this.ingredients.set(items));
    this.ficheTechniqueService.list().subscribe((items) => this.fiches.set(items));
  }

  setMode(mode: ImportMode): void {
    this.mode.set(mode);
    if (mode === 'recipe' && this.aiConfigured() === null) {
      this.recipeAiService.status().subscribe({
        next: (status) => this.aiConfigured.set(status.configured),
        error: () => this.aiConfigured.set(false),
      });
    }
  }

  onRecipeInput(event: Event): void {
    this.recipeText.set((event.target as HTMLTextAreaElement).value);
  }

  onServingsInput(event: Event): void {
    const value = Number((event.target as HTMLInputElement).value);
    this.recipeServings.set(Number.isFinite(value) && value > 0 ? Math.round(value) : 10);
  }

  /** Envoie la recette collée à l'API, puis bascule sur l'onglet markdown avec le résultat :
   * la fiche générée passe par le même aperçu (et la même relecture) qu'un fichier importé. */
  convert(): void {
    const text = this.recipeText().trim();
    if (!text || this.converting()) return;

    this.converting.set(true);
    this.convertError.set(null);

    this.recipeAiService.convert(text, this.recipeServings()).subscribe({
      next: ({ markdown }) => {
        this.converting.set(false);
        const current = this.markdownText().trim();
        const keepCurrent = current !== '' && current !== EXAMPLE.trim();
        this.markdownText.set([...(keepCurrent ? [current] : []), markdown.trim()].join('\n\n') + '\n');
        this.recipeText.set('');
        this.fileMessage.set('Recette convertie par Claude : relisez la fiche dans l’aperçu avant de la créer.');
        this.mode.set('markdown');
      },
      error: (error: HttpErrorResponse) => {
        this.converting.set(false);
        this.convertError.set(
          typeof error.error?.message === 'string' ? error.error.message : 'La conversion a échoué. Réessayez.',
        );
      },
    });
  }

  /** Remplace, dans le texte markdown, le nom d'une ligne d'ingrédient par celui d'un ingrédient
   * existant — l'aperçu se recalcule tout seul, la ligne passe en « Existant ». */
  useExistingIngredient(lineName: string, ingredient: Ingredient): void {
    const escaped = lineName.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    const pattern = new RegExp(`^(\\s*-\\s*)${escaped}(\\s*(?:—|$))`, 'gm');
    this.markdownText.update((text) => text.replace(pattern, `$1${ingredient.name}$2`));
  }

  blocks = computed(() => parseMultipleFicheTechniques(this.markdownText()));

  resolved = computed<ResolvedBlock[]>(() => {
    const stations = this.stations();
    const categories = this.categories();
    const ingredients = this.ingredients();
    const fiches = this.fiches();

    return this.blocks().map((block) => {
      if (!block.value) {
        return {
          block,
          matchedStation: null,
          matchedCategory: null,
          ingredientMatches: [],
          componentMatches: [],
          difficultyOutOfRange: false,
        };
      }

      const fiche = block.value;

      return {
        block,
        matchedStation: fiche.station
          ? (stations.find((station) => slugify(station.name) === slugify(fiche.station!)) ?? null)
          : null,
        matchedCategory: fiche.category
          ? (categories.find((category) => slugify(category.name) === slugify(fiche.category!)) ?? null)
          : null,
        ingredientMatches: fiche.ingredients
          .filter((line) => !line.isComponent)
          .map((line) => {
            const existing = ingredients.find((ingredient) => slugify(ingredient.name) === slugify(line.name)) ?? null;
            return {
              line,
              existing,
              unitMismatch: !!existing && !!line.unit && slugify(line.unit) !== slugify(existing.unit),
              suggestions: existing ? [] : similarIngredients(line.name, ingredients),
            };
          }),
        componentMatches: fiche.ingredients
          .filter((line) => line.isComponent)
          .map((line) => ({
            line,
            existing: fiches.find((candidate) => slugify(candidate.name) === slugify(line.name)) ?? null,
          })),
        difficultyOutOfRange:
          fiche.difficulty !== null && (fiche.difficulty < DIFFICULTY_MIN || fiche.difficulty > DIFFICULTY_MAX),
      };
    });
  });

  validCount = computed(() => this.resolved().filter((r) => r.block.value !== null).length);
  errorCount = computed(() => this.resolved().filter((r) => r.block.value === null).length);

  /** Deduplicated across all fiches in the paste, so a shared new ingredient is only created once. */
  newIngredients = computed(() => {
    const byKey = new Map<string, ParsedIngredientLine>();
    for (const r of this.resolved()) {
      for (const match of r.ingredientMatches) {
        const key = slugify(match.line.name);
        if (!match.existing && !byKey.has(key)) {
          byKey.set(key, match.line);
        }
      }
    }
    return [...byKey.values()];
  });

  /** Références "× recette" qui ne correspondent à aucune fiche technique existante — contrairement
   * à un ingrédient, on ne peut pas en créer une automatiquement ; la ligne sera juste ignorée. */
  missingComponentsCount = computed(() =>
    this.resolved().reduce((sum, r) => sum + r.componentMatches.filter((m) => !m.existing).length, 0),
  );

  onTextInput(event: Event): void {
    this.markdownText.set((event.target as HTMLTextAreaElement).value);
  }

  /** Remet la zone de texte à zéro (l'exemple compris) pour coller ou charger d'autres fiches. */
  clear(): void {
    this.markdownText.set('');
    this.fileMessage.set(null);
    this.errorMessage.set(null);
  }

  /** Charge un ou plusieurs fichiers .md : leur contenu remplace l'exemple, ou s'ajoute à la suite
   * du texte déjà saisi. Chaque fiche commençant par son « # Titre », la simple concaténation suffit. */
  async onFilesSelected(event: Event): Promise<void> {
    const input = event.target as HTMLInputElement;
    const files = [...(input.files ?? [])];
    // Vidé tout de suite pour pouvoir recharger le même fichier après l'avoir modifié.
    input.value = '';
    if (files.length === 0) return;

    const results = await Promise.allSettled(files.map((file) => file.text()));
    const loaded: string[] = [];
    const texts: string[] = [];
    const failed: string[] = [];
    results.forEach((result, index) => {
      if (result.status === 'fulfilled' && result.value.trim()) {
        loaded.push(files[index].name);
        texts.push(result.value.trim());
      } else {
        failed.push(files[index].name);
      }
    });

    if (texts.length > 0) {
      const current = this.markdownText().trim();
      const keepCurrent = current !== '' && current !== EXAMPLE.trim();
      this.markdownText.set([...(keepCurrent ? [current] : []), ...texts].join('\n\n') + '\n');
    }

    const parts: string[] = [];
    if (loaded.length) parts.push(`${loaded.length} fichier(s) chargé(s) : ${loaded.join(', ')}.`);
    if (failed.length) parts.push(`Fichier(s) vide(s) ou illisible(s) : ${failed.join(', ')}.`);
    this.fileMessage.set(parts.join(' '));
  }

  save(): void {
    const validBlocks = this.resolved().filter((r) => r.block.value !== null);
    if (validBlocks.length === 0) return;

    this.saving.set(true);
    this.errorMessage.set(null);

    const creations = this.newIngredients().map((line) => {
      const payload: IngredientPayload = {
        name: line.name,
        slug: slugify(line.name),
        unit: line.unit || 'unité',
        barcode: null,
        price: null,
        ingredient_category_id: null,
        allergen_ids: [],
        pictures: [],
      };
      return this.ingredientService.create(payload);
    });

    const createMissing$ = creations.length > 0 ? forkJoin(creations) : of([] as Ingredient[]);

    createMissing$
      .pipe(
        switchMap((createdIngredients) => {
          const idByName = new Map<string, number>();
          for (const ingredient of this.ingredients()) idByName.set(slugify(ingredient.name), ingredient.id);
          for (const ingredient of createdIngredients) idByName.set(slugify(ingredient.name), ingredient.id);

          const payloads = validBlocks.map((r) => this.buildPayload(r.block.value!, r, idByName));
          return forkJoin(payloads.map((payload) => this.ficheTechniqueService.create(payload)));
        }),
      )
      .subscribe({
        next: () => this.router.navigate(['/fiche-techniques']),
        error: () => {
          this.saving.set(false);
          this.errorMessage.set(
            "Une erreur est survenue lors de la création (vérifiez que les slugs générés ne sont pas déjà utilisés).",
          );
        },
      });
  }

  private buildPayload(
    fiche: ParsedFicheTechnique,
    resolvedBlock: ResolvedBlock,
    idByName: Map<string, number>,
  ): FicheTechniquePayload {
    return {
      name: fiche.name,
      slug: slugify(fiche.name),
      category_id: resolvedBlock.matchedCategory?.id ?? null,
      station_id: resolvedBlock.matchedStation?.id ?? null,
      servings: fiche.servings ?? 10,
      difficulty: clampDifficulty(fiche.difficulty),
      description: fiche.description,
      equipment: fiche.equipment,
      mise_en_place: fiche.miseEnPlace,
      plating: fiche.plating,
      plating_schema: null,
      chef_tip: fiche.chefTip,
      haccp: fiche.haccp,
      conservation: fiche.conservation,
      // Les lignes "× recette" partent dans `components` plus bas — sans ce filtre, elles
      // arrivaient aussi ici avec un ingredient_id undefined, et l'API rejetait toute la fiche.
      ingredients: fiche.ingredients.filter((line) => !line.isComponent).map((line) => ({
        ingredient_id: idByName.get(slugify(line.name))!,
        quantity: line.quantity ?? 0,
        group_label: line.group,
      })),
      steps: fiche.steps.map((step) => ({ instruction: step.instruction, timer_minutes: step.timerMinutes })),
      // Une référence "× recette" introuvable est silencieusement omise (pas d'auto-création
      // possible pour une fiche technique comme pour un ingrédient) — signalé dans l'aperçu via
      // missingComponentsCount avant l'enregistrement.
      components: resolvedBlock.componentMatches
        .filter((match) => match.existing)
        .map((match) => ({
          component_fiche_technique_id: match.existing!.id,
          quantity: match.line.quantity ?? 0,
          group_label: match.line.group,
        })),
    };
  }
}
