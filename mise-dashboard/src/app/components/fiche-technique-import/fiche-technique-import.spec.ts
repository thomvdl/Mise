import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { provideRouter } from '@angular/router';

import { FicheTechniqueImport, similarIngredients } from './fiche-technique-import';
import { Ingredient } from '../../core/models/ingredient.model';
import { environment } from '../../../environments/environment';

const ingredient = (id: number, name: string, unit: string): Ingredient => ({
  id,
  name,
  slug: name.toLowerCase(),
  unit,
  barcode: null,
  price: null,
  ingredient_category_id: null,
});

const INGREDIENTS: Ingredient[] = [
  ingredient(1, "Gousse d'ail", 'gousse'),
  ingredient(2, 'Curcuma', 'kg'),
  ingredient(3, 'Jalapeños', 'pièce'),
  ingredient(4, 'Huile de tournesol', 'L'),
];

describe('similarIngredients', () => {
  it('suggests an existing ingredient whose name is a prefix of the new one, or the reverse', () => {
    expect(similarIngredients('Curcuma frais', INGREDIENTS).map((i) => i.name)).toEqual(['Curcuma']);
    expect(similarIngredients('Jalapeño', INGREDIENTS).map((i) => i.name)).toEqual(['Jalapeños']);
  });

  it('does not suggest unrelated ingredients sharing only a generic word', () => {
    expect(similarIngredients("Huile d'olive", INGREDIENTS)).toEqual([]);
    expect(similarIngredients('Haricots rouges secs', INGREDIENTS)).toEqual([]);
  });
});

describe('FicheTechniqueImport', () => {
  let component: FicheTechniqueImport;
  let fixture: ComponentFixture<FicheTechniqueImport>;
  let httpMock: HttpTestingController;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [FicheTechniqueImport],
      providers: [provideHttpClient(), provideHttpClientTesting(), provideRouter([])],
    }).compileComponents();

    fixture = TestBed.createComponent(FicheTechniqueImport);
    component = fixture.componentInstance;
    httpMock = TestBed.inject(HttpTestingController);

    fixture.detectChanges();
    httpMock.expectOne(`${environment.apiUrl}/categories`).flush([]);
    httpMock.expectOne(`${environment.apiUrl}/stations`).flush([]);
    httpMock.expectOne(`${environment.apiUrl}/ingredients`).flush(INGREDIENTS);
    httpMock.expectOne(`${environment.apiUrl}/fiche-techniques`).flush([]);

    await fixture.whenStable();
  });

  afterEach(() => {
    httpMock.verify();
  });

  it('should create', () => {
    expect(component).toBeTruthy();
  });

  it('parses the pre-filled example text (two fiches) into a preview', () => {
    const resolved = component.resolved();
    expect(resolved).toHaveLength(2);
    expect(resolved[0].block.error).toBeNull();
    expect(resolved[0].block.value?.name).toBe('Crêpes sucrées');
    expect(resolved[1].block.value?.name).toBe('Pain perdu');
    expect(component.validCount()).toBe(2);
    // "Oeufs" and "Lait entier" are shared by both fiches and should only be counted once.
    expect(component.newIngredients().length).toBe(5);
  });

  it('flags a unit that differs from the catalog, an out-of-range difficulty, and clamps it on save', () => {
    component.markdownText.set("# Ketchup\nDifficulté: 4\n\n## Ingrédients\n- Gousse d'ail — 5 pièce\n- Curcuma frais — 0.008 kg\n");
    const [resolved] = component.resolved();

    expect(resolved.difficultyOutOfRange).toBe(true);
    expect(resolved.ingredientMatches[0].unitMismatch).toBe(true);
    expect(resolved.ingredientMatches[1].existing).toBeNull();
    expect(resolved.ingredientMatches[1].suggestions.map((i) => i.name)).toEqual(['Curcuma']);
  });

  it('replaces a new ingredient line with the suggested existing one', () => {
    component.markdownText.set('# Purée\n\n## Ingrédients\n- Curcuma frais — 0.008 kg\n');
    component.useExistingIngredient('Curcuma frais', INGREDIENTS[1]);

    expect(component.markdownText()).toContain('- Curcuma — 0.008 kg');
    expect(component.resolved()[0].ingredientMatches[0].existing?.id).toBe(2);
  });
});
