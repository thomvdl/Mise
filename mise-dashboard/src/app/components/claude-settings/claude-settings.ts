import { Component, inject, signal } from '@angular/core';
import { HttpErrorResponse } from '@angular/common/http';
import { RouterLink } from '@angular/router';

import { RecipeAiService, RecipeAiStatus } from '../../core/services/recipe-ai.service';

/**
 * Clé API Claude utilisée par l'onglet « Copier une recette » de l'import. Elle est chiffrée
 * côté API et ne revient jamais au navigateur : on n'affiche que ses 4 derniers caractères.
 */
@Component({
  selector: 'app-claude-settings',
  imports: [RouterLink],
  templateUrl: './claude-settings.html',
  styleUrl: './claude-settings.css',
})
export class ClaudeSettings {
  private readonly recipeAiService = inject(RecipeAiService);

  status = signal<RecipeAiStatus | null>(null);
  keyInput = signal('');
  saving = signal(false);
  message = signal<string | null>(null);
  errorMessage = signal<string | null>(null);

  constructor() {
    this.recipeAiService.status().subscribe({
      next: (status) => this.status.set(status),
      error: () => this.errorMessage.set('Impossible de lire la configuration.'),
    });
  }

  onKeyInput(event: Event): void {
    this.keyInput.set((event.target as HTMLInputElement).value);
  }

  save(): void {
    const key = this.keyInput().trim();
    if (!key) return;
    this.submit(key, 'Clé enregistrée.');
  }

  remove(): void {
    this.submit(null, 'Clé supprimée.');
  }

  private submit(key: string | null, success: string): void {
    this.saving.set(true);
    this.message.set(null);
    this.errorMessage.set(null);

    this.recipeAiService.saveKey(key).subscribe({
      next: (status) => {
        this.saving.set(false);
        this.status.set(status);
        this.keyInput.set('');
        this.message.set(success);
      },
      error: (error: HttpErrorResponse) => {
        this.saving.set(false);
        this.errorMessage.set(
          typeof error.error?.message === 'string' ? error.error.message : "L'enregistrement a échoué.",
        );
      },
    });
  }
}
