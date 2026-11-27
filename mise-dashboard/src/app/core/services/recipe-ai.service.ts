import { Injectable, inject } from '@angular/core';
import { HttpClient } from '@angular/common/http';

import { environment } from '../../../environments/environment';

/** La clé elle-même ne revient jamais du serveur — seulement si elle est configurée, et ses
 * 4 derniers caractères pour que l'admin reconnaisse laquelle est enregistrée. */
export interface RecipeAiStatus {
  configured: boolean;
  key_hint: string | null;
}

@Injectable({ providedIn: 'root' })
export class RecipeAiService {
  private readonly http = inject(HttpClient);
  private readonly baseUrl = `${environment.apiUrl}/recipe-ai`;

  status() {
    return this.http.get<RecipeAiStatus>(`${this.baseUrl}/status`);
  }

  /** `null` efface la clé enregistrée. */
  saveKey(apiKey: string | null) {
    return this.http.put<RecipeAiStatus>(`${this.baseUrl}/key`, { api_key: apiKey });
  }

  /** Convertit le texte brut d'une recette (copié d'un site) en fiche(s) au format d'import markdown. */
  convert(text: string, servings: number) {
    return this.http.post<{ markdown: string }>(`${this.baseUrl}/convert`, { text, servings });
  }
}
